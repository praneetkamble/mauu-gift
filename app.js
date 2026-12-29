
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

  function show(id, announcement = '') {
    const next = $(id);
    const previous = current;
    screens.forEach(s => {
      if (s !== next) s.classList.remove('active', 'leaving');
    });
    if (previous && previous !== next && !reduced) {
      previous.classList.add('leaving');
      setTimeout(() => previous.classList.remove('leaving'), 460);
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

  const ambient = $('ambient');
  for (let i = 0; i < 14; i++) {
    const s = document.createElement('span');
    s.textContent = i % 4 === 0 ? '✧' : (i % 2 ? '♡' : '♥');
    s.style.left = ((i * 37 + 7) % 100) + '%';
    s.style.fontSize = (12 + (i * 7) % 19) + 'px';
    s.style.setProperty('--duration', (13 + (i * 3) % 12) + 's');
    s.style.setProperty('--delay', (-i * 1.7) + 's');
    ambient.appendChild(s);
  }
  const colors = ['#8a3550','#cf8196','#e7a8b5','#cba76e','#b7a0c6'];
  for (let i = 0; i < 24; i++) {
    const s = document.createElement('span');
    const angle = (i / 24) * Math.PI * 2;
    const distance = 100 + (i % 5) * 28;
    s.textContent = i % 3 === 0 ? '✧' : (i % 2 ? '♥' : '♡');
    s.style.setProperty('--x', Math.cos(angle) * distance + 'px');
    s.style.setProperty('--y', Math.sin(angle) * distance - 40 + 'px');
    s.style.setProperty('--r', ((i % 7) - 3) * 18 + 'deg');
    s.style.setProperty('--s', (13 + (i % 4) * 6) + 'px');
    s.style.setProperty('--c', colors[i % colors.length]);
    $('burst').appendChild(s);
  }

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
    if (video.error) video.load();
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

  let unwrapping = false;
  function unwrap() {
    if (current !== $('message')) return;
    clearTimers();
    show('unwrapping');
    // Restart CSS animations on replay.
    const gift = $('unwrapping').querySelector('.gift');
    gift.style.animation = 'none';
    void gift.offsetWidth;
    gift.style.animation = '';
    later(() => {
      show('reveal', "Your gift is Mauu's World. Download the app below.");
    }, reduced ? 1200 : 2650);
  }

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
