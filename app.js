
(() => {
  const $ = id => document.getElementById(id);
  const video = $('recap');
  const screens = [...document.querySelectorAll('.screen')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let current = $('opening');
  let timers = [];
  let finished = false;
  let wakeLock = null;

  function later(fn, ms) { const id = setTimeout(fn, ms); timers.push(id); return id; }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  function show(id, announcement = '', turn = false) {
    const next = $(id);
    const previous = current;
    screens.forEach(s => {
      if (s !== next) s.classList.remove('active', 'turning');
    });
    if (previous && previous !== next && !reduced && turn) {
      previous.classList.add('turning');
      setTimeout(() => previous.classList.remove('turning'), 1100);
    }
    next.classList.remove('active');
    void next.offsetWidth;
    next.classList.add('active');
    current = next;
    screens.forEach(s => { s.inert = s !== next; });
    window.scrollTo(0, 0);
    if (announcement) $('announcer').textContent = announcement;
    if (id !== 'opening') {
      next.setAttribute('tabindex', '-1');
      next.focus({preventScroll:true});
    }
  }
  screens.forEach(s => { s.inert = s !== current; });
  screens.forEach(s => s.style.outline = 'none');

  async function keepAwake() {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible') {
        wakeLock = await navigator.wakeLock.request('screen');
        if (current !== $('film')) releaseAwake();
      }
    } catch (_) {}
  }
  function releaseAwake() {
    if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  }

  function playVideo() {
    video.muted = false;
    video.volume = 1;
    let promise;
    try { promise = video.play(); }
    catch (_) { showPlaybackPause(); return; }
    if (promise && promise.catch) {
      promise.catch(err => {
        if (current !== $('film') || finished) return;
        if (err && err.name === 'AbortError') return;
        $('loading').hidden = true;
        showPlaybackPause();
      });
    }
  }

  function showPlaybackPause() {
    if (current === $('film') && !finished) $('paused').hidden = false;
  }

  function begin() {
    clearTimers();
    finished = false;
    $('skip').hidden = true;
    $('paused').hidden = true;
    $('video-error').hidden = true;
    $('loading').hidden = true;
    $('progress-bar').style.width = '0';
    if (video.error || video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) video.load();
    try { video.currentTime = 0; } catch (_) {}
    show('film', 'Playing our memories.');
    // Start playback directly inside the tap handler to allow sound on mobile.
    playVideo();
    keepAwake();
    if (video.readyState < 3) {
      later(() => {
        if (current === $('film') && !finished && video.readyState < 3) $('loading').hidden = false;
      }, 700);
    }
    later(() => {
      if (current === $('film') && !finished) $('skip').hidden = false;
    }, 5000);
  }

  function finishVideo() {
    if (finished || current !== $('film')) return;
    finished = true;
    clearTimers();
    video.pause();
    releaseAwake();
    $('loading').hidden = true;
    $('paused').hidden = true;
    $('skip').hidden = true;
    show('message', "Keep noting your moments like this, Mauu. Here is a small gift from my side.");
    later(unwrap, 7500);
  }

  function unwrap() {
    if (current !== $('message')) return;
    clearTimers();
    show('reveal', "Your gift is Mauu's World. Download the app below.", true);
  }

  const gallery = $('app-gallery');
  const shots = [...gallery.querySelectorAll('img')];
  let shot = 0;
  function updateGallery() {
    if (!gallery.clientWidth) return;
    shot = Math.max(0, Math.min(shots.length - 1, Math.round(gallery.scrollLeft / gallery.clientWidth)));
    $('shot-count').textContent = (shot + 1) + ' / ' + shots.length;
    $('prev-shot').disabled = shot === 0;
    $('next-shot').disabled = shot === shots.length - 1;
  }
  function goShot(i) {
    i = Math.max(0, Math.min(shots.length - 1, i));
    gallery.scrollTo({left:i * gallery.clientWidth, behavior:reduced ? 'auto' : 'smooth'});
  }
  gallery.addEventListener('scroll', updateGallery, {passive:true});
  $('prev-shot').addEventListener('click', () => goShot(shot - 1));
  $('next-shot').addEventListener('click', () => goShot(shot + 1));
  gallery.addEventListener('keydown', e => {
    if (e.key === 'ArrowRight') { e.preventDefault(); goShot(shot + 1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); goShot(shot - 1); }
  });

  $('begin').addEventListener('click', begin);
  $('skip').addEventListener('click', finishVideo);
  $('continue').addEventListener('click', unwrap);
  $('replay').addEventListener('click', begin);
  $('error-continue').addEventListener('click', finishVideo);
  $('retry').addEventListener('click', () => {
    $('video-error').hidden = true;
    video.load();
    playVideo();
  });

  video.addEventListener('ended', finishVideo);
  video.addEventListener('timeupdate', () => {
    if (video.duration) $('progress-bar').style.width = (100 * video.currentTime / video.duration) + '%';
    if (current === $('film') && !finished && video.currentTime >= 5) $('skip').hidden = false;
  });
  video.addEventListener('playing', () => {
    $('loading').hidden = true;
    $('paused').hidden = true;
    $('video-error').hidden = true;
  });
  video.addEventListener('waiting', () => {
    if (current === $('film') && !finished) $('loading').hidden = false;
  });
  video.addEventListener('canplay', () => { $('loading').hidden = true; });

  function onError() {
    if (current !== $('film') || finished) return;
    $('loading').hidden = true;
    $('paused').hidden = true;
    $('video-error').hidden = false;
  }
  video.addEventListener('error', onError);
  video.querySelector('source').addEventListener('error', onError);

  $('pause-layer').addEventListener('click', () => {
    if (current !== $('film') || finished) return;
    if (video.paused) playVideo();
    else {
      video.pause();
      showPlaybackPause();
    }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && current === $('film') && !video.paused) {
      video.pause();
      showPlaybackPause();
    } else if (document.visibilityState === 'visible' && current === $('film') && !video.paused) {
      keepAwake();
    }
  });
})();
