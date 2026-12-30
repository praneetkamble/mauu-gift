
(() => {
  const $ = id => document.getElementById(id);
  const video = $('recap');
  const screens = [...document.querySelectorAll('.screen')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let current = $('opening');
  let timers = [];
  let finished = false;
  let wakeLock = null;
  let track = () => {};
  let messageAuto = false;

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
      if (previous === $('message')) previous.scrollTop = window.scrollY;
      setTimeout(() => previous.classList.remove('turning'), 1100);
    }
    next.classList.remove('active');
    void next.offsetWidth;
    next.classList.add('active');
    current = next;
    track('screen', {id});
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
    track('video-start', {replay:current === $('reveal')});
    show('film', 'Playing our memories.');
    track('video-reset');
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

  function finishVideo(event) {
    if (finished || current !== $('film')) return;
    const target = event && event.target;
    const reason = (event && event.type === 'ended') ? 'ended' :
      (target === $('error-continue') ? 'error' : 'skipped');
    track('video-end', {reason});
    finished = true;
    clearTimers();
    video.pause();
    releaseAwake();
    $('loading').hidden = true;
    $('paused').hidden = true;
    $('skip').hidden = true;
    show('message', "Mauu, Thank you for tolerating me. My nonsense, my childish behaviour, my random moods… you've seen every version of me this year, and you still stayed. Thank you for forgiving me every single time, even when I was the one who messed up, and for still being so nice to me after all of it. I don't always say it, but I notice it. Every single time. Keep noting your moments like this, Mauu. Here is a small gift from my side.");
    startWriting();
  }

  function unwrap() {
    if (current !== $('message')) return;
    if (writing) return;
    clearTimers();
    show('reveal', "Scratch the card to see your gift.", true);
    hasScratched = false;
    scratchCard.dataset.cleared = '0';
    resetScratch();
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


  // Handwritten note
  const note = document.querySelector('.note');
  const ink = [];
  const accessibleNote = document.createElement('span');
  accessibleNote.className = 'sr-only';
  accessibleNote.textContent = "Mauu, Thank you for tolerating me. My nonsense, my childish behaviour, my random moods… you've seen every version of me this year, and you still stayed. Thank you for forgiving me every single time, even when I was the one who messed up, and for still being so nice to me after all of it. I don't always say it, but I notice it. Every single time. Keep noting your moments like this, Mauu. Here is a small gift from my side. Praneet";
  note.prepend(accessibleNote);
  [...note.querySelectorAll(':scope > p')].forEach(p => {
    p.setAttribute('aria-hidden', 'true');
    if (p.classList.contains('signature')) return;
    [...p.childNodes].forEach(node => {
      if (node.nodeType !== Node.TEXT_NODE) return;
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach(part => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(part));
          ink.push({el:null, ch:' '});
          return;
        }
        const word = document.createElement('span');
        word.className = 'word';
        [...part].forEach(ch => {
          const letter = document.createElement('span');
          letter.className = 'ink';
          letter.textContent = ch;
          word.appendChild(letter);
          ink.push({el:letter, ch});
        });
        frag.appendChild(word);
      });
      p.replaceChild(frag, node);
    });
  });

  let writeTimers = [];
  let writing = false;
  function laterWrite(fn, ms) { writeTimers.push(setTimeout(fn, ms)); }
  function stopWriting() {
    writeTimers.forEach(clearTimeout);
    writeTimers = [];
  }
  function completeWriting(instant = false) {
    stopWriting();
    writing = false;
    ink.forEach(({el}) => { if (el) el.className = 'ink'; });
    $('message').className = $('message').className.replace(/\b(writing|signing|drawing-heart|written|instant)\b/g, '').trim();
    $('message').classList.add('written');
    if (instant) $('message').classList.add('instant');
    $('continue').disabled = false;
    if (current === $('message')) {
      if (!instant) {
        // Show the photos and the way to continue once the note is finished.
        const end = $('continue').getBoundingClientRect();
        if (end.bottom > window.innerHeight) scrollNoteTo(document.documentElement.scrollHeight);
      }
      // Give her time to read the longer note before moving on automatically.
      later(() => {
        messageAuto = true;
        try { unwrap(); } finally { messageAuto = false; }
      }, 45000);
    }
  }
  function startWriting() {
    stopWriting();
    manualScrollUntil = 0;
    const m = $('message');
    m.classList.remove('signing', 'drawing-heart', 'written', 'instant');
    m.classList.add('writing');
    ink.forEach(({el}) => { if (el) el.className = 'ink unwritten'; });
    $('continue').disabled = true;
    writing = true;
    if (reduced) { completeWriting(true); return; }

    let t = 450;
    let previousTop = null;
    let previousParagraph = null;
    const schedule = [];
    ink.forEach(item => {
      if (!item.el) {
        t += 35;
        return;
      }
      const paragraph = item.el.closest('p');
      const long = paragraph.textContent.length > 90;
      const top = Math.round(item.el.parentElement.offsetTop);
      const newLine = previousTop !== null && Math.abs(top - previousTop) > 8;
      if (newLine) t += long ? 65 + Math.random() * 35 : 140 + Math.random() * 60;
      if (previousParagraph && paragraph !== previousParagraph) t += 180;
      previousTop = top;
      previousParagraph = paragraph;
      const wide = /[mw]/i.test(item.ch);
      const narrow = /[ilt.,']/i.test(item.ch);
      const duration = (wide ? 105 : narrow ? 65 : 85) + Math.random() * 25;
      schedule.push({item, at:t, duration:long ? 70 : duration, newLine});
      t += (long ? 27 : 43) * (.8 + Math.random() * .4);
      if (item.ch === ',') t += long ? 75 : 130;
      if (item.ch === '.' || item.ch === '…') t += long ? 160 : 250;
    });

    // Keep the longer note between 15 and 20 seconds, including the signature.
    const scale = 15000 / t;
    schedule.forEach(({item, at, duration, newLine}) => {
      laterWrite(() => {
        item.el.style.setProperty('--ink-time', Math.round(duration) + 'ms');
        item.el.className = 'ink written-ink';
        if (newLine) followNote(item.el);
      }, 300 + (at - 450) * scale);
    });
    t = 15000;
    laterWrite(() => {
      m.classList.add('signing');
      followNote(m.querySelector('.signature'));
    }, t + 300);
    laterWrite(() => m.classList.add('drawing-heart'), t + 1550);
    laterWrite(() => completeWriting(false), t + 2350);
  }

  let manualScrollUntil = 0;
  ['touchmove','wheel'].forEach(type => {
    $('message').addEventListener(type, () => { manualScrollUntil = Date.now() + 2500; }, {passive:true});
  });
  function scrollNoteTo(top) {
    if (current !== $('message') || Date.now() < manualScrollUntil) return;
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    top = Math.min(max, Math.max(0, top));
    if (top > window.scrollY + 2) window.scrollTo({top, behavior:reduced ? 'auto' : 'smooth'});
  }
  function followNote(el) {
    if (!el || current !== $('message')) return;
    const r = el.getBoundingClientRect();
    const vh = window.innerHeight;
    if (r.bottom > vh * .72) scrollNoteTo(window.scrollY + r.bottom - vh * .52);
  }

  $('message').addEventListener('click', () => {
    if (writing && current === $('message')) completeWriting(true);
  });
  $('message').addEventListener('keydown', e => {
    if (writing && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      completeWriting(true);
    }
  });

  // Scratch card
  const reveal = $('reveal');
  const scratchCard = $('scratch-card');
  const canvas = $('scratch');
  let ctx = null;
  try { ctx = canvas.getContext('2d', {willReadFrequently:true}); } catch (_) {}
  let scratched = false;
  let activePointer = null;
  let lastPoint = null;
  let fadeTimer = null;
  let lastHaptic = 0;
  let lastCheck = 0;
  let cardW = 0, cardH = 0;
  const tracker = document.createElement('canvas');
  const tctx = tracker.getContext('2d', {willReadFrequently:true});

  function setRevealLocked(locked) {
    [...reveal.children].forEach(el => {
      if (el !== scratchCard) el.inert = locked;
    });
  }
  function releaseScratch() {
    if (activePointer !== null) {
      try { if (canvas.hasPointerCapture(activePointer)) canvas.releasePointerCapture(activePointer); } catch (_) {}
    }
    activePointer = null;
    lastPoint = null;
    document.documentElement.classList.remove('is-scratching');
  }

  function paintScratchCard() {
    cardW = Math.max(1, scratchCard.clientWidth);
    cardH = Math.max(1, scratchCard.clientHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(cardW * dpr);
    canvas.height = Math.round(cardH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#c5c2b7';
    ctx.fillRect(0, 0, cardW, cardH);

    // Overlapping pencil hatching, like a page shaded in by hand.
    for (let layer = 0; layer < 2; layer++) {
      const count = Math.ceil(cardW * cardH / 90);
      for (let i = 0; i < count; i++) {
        const x = Math.random() * (cardW + 100) - 50;
        const y = Math.random() * (cardH + 100) - 50;
        const len = 18 + Math.random() * 65;
        const slope = layer === 0 ? -.62 : .48;
        const dark = Math.random() > .35;
        ctx.strokeStyle = dark ? 'rgba(82,80,73,' + (.035 + Math.random() * .09) + ')' : 'rgba(255,253,245,' + (.08 + Math.random() * .2) + ')';
        ctx.lineWidth = .4 + Math.random() * 1.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + len * .5, y + len * slope * .5 + (Math.random() - .5) * 2);
        ctx.lineTo(x + len, y + len * slope);
        ctx.stroke();
      }
    }
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = image.data;
    for (let i = 0; i < data.length; i += 4) {
      const n = (Math.random() - .5) * 23;
      data[i] += n; data[i+1] += n; data[i+2] += n;
      data[i+3] = 255;
    }
    ctx.putImageData(image, 0, 0);

    let size = Math.min(47, cardW * .133);
    ctx.font = size + 'px Hand, "Segoe Print", cursive';
    const label = 'scratch here';
    let textW = ctx.measureText(label).width;
    let heartW = size * .62;
    const maxW = cardW - 54;
    if (textW + heartW + 12 > maxW) {
      size *= maxW / (textW + heartW + 12);
      ctx.font = size + 'px Hand, "Segoe Print", cursive';
      textW = ctx.measureText(label).width;
      heartW = size * .62;
    }
    const total = textW + 12 + heartW;
    ctx.save();
    ctx.translate(cardW / 2, cardH * .46);
    ctx.rotate(-.035);
    ctx.fillStyle = '#263f69';
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = 'left';
    ctx.fillText(label, -total / 2, size * .3);
    ctx.save();
    ctx.translate(-total / 2 + textW + 12, -size * .27);
    ctx.scale(heartW / 40, heartW / 40);
    ctx.strokeStyle = '#263f69';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(new Path2D('M20 31C15 26 4 19 5 11 5.6 4.5 14 3 19.5 11.5 24 3.5 34.5 3 35 11c.6 8.5-9 15-16.5 21.5'));
    ctx.restore();

    // A quick underline under the handwritten instruction.
    ctx.strokeStyle = 'rgba(38,63,105,.8)';
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-total / 2 + 3, size * .65);
    ctx.bezierCurveTo(-total * .15, size * .58, total * .15, size * .7, total / 2 - 2, size * .53);
    ctx.stroke();
    ctx.restore();

    tracker.width = Math.ceil(cardW / 6);
    tracker.height = Math.ceil(cardH / 6);
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    tctx.globalCompositeOperation = 'source-over';
    tctx.fillStyle = '#000';
    tctx.fillRect(0, 0, tracker.width, tracker.height);
  }

  function resetScratch() {
    clearTimeout(fadeTimer);
    releaseScratch();
    scratched = false;
    reveal.classList.remove('uncovered');
    scratchCard.classList.remove('cleared');
    scratchCard.hidden = false;
    setRevealLocked(true);
    if (!ctx || !tctx) { uncover(true); return; }
    paintScratchCard();
    if (document.fonts && !document.fonts.check('40px Hand')) {
      document.fonts.load('40px Hand').then(() => {
        if (!scratched && current === reveal && !hasScratched) paintScratchCard();
      }).catch(() => {});
    }
  }

  let hasScratched = false;
  function uncover(instant = false) {
    if (scratched) return;
    scratched = true;
    releaseScratch();
    reveal.classList.add('uncovered');
    track('scratch');
    setRevealLocked(false);
    $('announcer').textContent = "Your gift is Mauu's World. Download the app below.";
    if (instant || reduced) {
      scratchCard.hidden = true;
      return;
    }
    scratchCard.classList.add('cleared');
    fadeTimer = setTimeout(() => { scratchCard.hidden = true; }, 650);
  }

  function position(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * cardW / r.width,
      y: (e.clientY - r.top) * cardH / r.height
    };
  }

  function erase(from, to) {
    const width = Math.max(48, Math.min(64, cardW * .16));
    ctx.globalCompositeOperation = 'destination-out';
    ctx.strokeStyle = '#000';
    ctx.fillStyle = '#000';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x + .01, to.y);
    ctx.stroke();

    // Slightly ragged edges left by the scratch.
    ctx.lineWidth = 2.2;
    for (let side = -1; side <= 1; side += 2) {
      const dx = to.x - from.x, dy = to.y - from.y;
      const len = Math.hypot(dx, dy);
      if (!len) continue;
      const off = width * (.49 + Math.random() * .08) * side;
      const nx = -dy / len * off, ny = dx / len * off;
      ctx.beginPath();
      ctx.moveTo(from.x + nx, from.y + ny);
      ctx.lineTo(to.x + nx, to.y + ny);
      ctx.stroke();
    }

    const sx = tracker.width / cardW, sy = tracker.height / cardH;
    tctx.globalCompositeOperation = 'destination-out';
    tctx.lineCap = 'round';
    tctx.lineJoin = 'round';
    tctx.lineWidth = width;
    tctx.setTransform(sx, 0, 0, sy, 0, 0);
    tctx.beginPath();
    tctx.moveTo(from.x, from.y);
    tctx.lineTo(to.x + .01, to.y);
    tctx.stroke();
    tctx.setTransform(1, 0, 0, 1, 0, 0);
    hasScratched = true;
  }

  function checkCleared(force = false) {
    if (scratched || !hasScratched) return;
    const now = performance.now();
    if (!force && now - lastCheck < 100) return;
    lastCheck = now;
    const data = tctx.getImageData(0, 0, tracker.width, tracker.height).data;
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 128) clear++;
    const fraction = clear / (tracker.width * tracker.height);
    scratchCard.dataset.cleared = fraction.toFixed(3);
    if (fraction >= .55) uncover();
  }

  canvas.addEventListener('pointerdown', e => {
    if (scratched || activePointer !== null || current !== reveal) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    activePointer = e.pointerId;
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    document.documentElement.classList.add('is-scratching');
    lastPoint = position(e);
    erase(lastPoint, lastPoint);
    checkCleared();
  });
  canvas.addEventListener('pointermove', e => {
    if (scratched || e.pointerId !== activePointer) return;
    e.preventDefault();
    const events = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (events.length ? events : [e]).forEach(ev => {
      const next = position(ev);
      erase(lastPoint, next);
      lastPoint = next;
    });
    const now = performance.now();
    if (now - lastHaptic > 130) {
      lastHaptic = now;
      try { if (typeof navigator.vibrate === 'function') navigator.vibrate(10); } catch (_) {}
    }
    checkCleared();
  });
  function endScratch(e) {
    if (e.pointerId !== activePointer) return;
    checkCleared(true);
    releaseScratch();
  }
  canvas.addEventListener('pointerup', endScratch);
  canvas.addEventListener('pointercancel', endScratch);
  canvas.addEventListener('lostpointercapture', endScratch);
  scratchCard.addEventListener('touchmove', e => { if (e.cancelable) e.preventDefault(); }, {passive:false});
  scratchCard.addEventListener('contextmenu', e => e.preventDefault());
  canvas.addEventListener('keydown', e => {
    if (!scratched && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      uncover();
      reveal.focus({preventScroll:true});
    }
  });

  window.addEventListener('resize', () => {
    if (current !== reveal || scratched || !ctx || scratchCard.hidden) return;
    if (scratchCard.clientWidth === cardW && scratchCard.clientHeight === cardH) return;
    const old = document.createElement('canvas');
    old.width = canvas.width; old.height = canvas.height;
    old.getContext('2d').drawImage(canvas, 0, 0);
    const oldMask = document.createElement('canvas');
    oldMask.width = tracker.width; oldMask.height = tracker.height;
    oldMask.getContext('2d').drawImage(tracker, 0, 0);
    paintScratchCard();
    if (hasScratched) {
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(old, 0, 0, cardW, cardH);
      ctx.globalCompositeOperation = 'source-over';
      tctx.globalCompositeOperation = 'source-over';
      tctx.clearRect(0, 0, tracker.width, tracker.height);
      tctx.drawImage(oldMask, 0, 0, tracker.width, tracker.height);
    }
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

  // Lightweight visit notifications. ?me=1 permanently disables them on this device.
  track = (() => {
    const noop = () => {};
    try {
      const params = new URLSearchParams(window.location.search);
      const store = {
        get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
        set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
      };
      if (params.get('me') === '1') store.set('mauu_me', '1');
      if (params.get('me') === '1' || store.get('mauu_me') === '1') return noop;

      const RELAY_URL = 'https://mauu-gift-relay.vercel.app';
      const endpoint = RELAY_URL + '/api/t';
      const prefix = params.get('test') === '1' ? '[test] ' : '';
      const previousVisits = parseInt(store.get('mauu_visits') || '0', 10);
      const visit = (Number.isFinite(previousVisits) && previousVisits > 0 ? previousVisits : 0) + 1;
      store.set('mauu_visits', String(visit));
      const id = Array.from({length:6}, () => Math.floor(Math.random() * 36).toString(36)).join('');
      const ua = navigator.userAgent || '';
      const device = /android/i.test(ua) ? 'Android' : /iphone|ipod/i.test(ua) ? 'iPhone' : 'desktop';

      const times = {opening:0, video:0, message:0, scratch:0, app:0};
      let screen = 'opening';
      let hidden = document.visibilityState === 'hidden';
      let last = performance.now();
      let sent = 0;
      let summaries = 0;
      let downloaded = false;
      let replays = 0;
      let changed = true;
      const sentTypes = new Set();
      const LIMIT = 8;
      let pageClosing = false;

      const vid = {status:'not started', ranges:[], position:0, intervalStart:null, previous:0};
      function addRange(a, b) {
        if (!(b > a)) return;
        vid.ranges.push([a, b]);
        vid.ranges.sort((x, y) => x[0] - y[0]);
        const merged = [];
        vid.ranges.forEach(r => {
          const p = merged[merged.length - 1];
          if (p && r[0] <= p[1] + .05) p[1] = Math.max(p[1], r[1]);
          else merged.push([r[0], r[1]]);
        });
        vid.ranges = merged;
      }
      function sampleVideo() {
        if (screen !== 'video' || vid.status !== 'playing') return;
        const t = video.currentTime || 0;
        if (vid.intervalStart !== null) {
          const wall = (performance.now() - vid.wall) / 1000;
          const delta = t - vid.intervalStart;
          if (delta > 0 && delta <= Math.max(1.5, wall * (video.playbackRate || 1) + 1)) {
            addRange(vid.intervalStart, t);
          }
        }
        vid.previous = t;
        vid.position = t;
        vid.intervalStart = (!video.paused && !video.seeking) ? t : null;
        vid.wall = performance.now();
      }
      // Capture playback before a seek changes the position as far as possible.
      ['playing','pause','timeupdate','seeked'].forEach(type => video.addEventListener(type, () => {
        try {
          if (screen !== 'video' || vid.status !== 'playing') return;
          if (type === 'playing' || type === 'seeked') {
            sampleVideo();
            vid.intervalStart = video.currentTime || 0;
            vid.wall = performance.now();
          } else sampleVideo();
        } catch (_) {}
      }));
      video.addEventListener('seeking', () => {
        try {
          if (screen !== 'video' || vid.status !== 'playing') return;
          // timeupdate keeps previous position close; don't count a jump as watched.
          vid.intervalStart = null;
          vid.position = video.currentTime || 0;
        } catch (_) {}
      });

      function watched() {
        return vid.ranges.reduce((sum, r) => sum + r[1] - r[0], 0);
      }
      function percent() {
        const d = video.duration;
        if (!Number.isFinite(d) || d <= 0) return 0;
        const value = Math.min(100, Math.round(watched() / d * 100));
        return vid.status === 'ended' && value >= 95 ? 100 : value;
      }
      function fmt(ms) {
        const s = Math.max(0, Math.round(ms / 1000));
        if (s < 60) return s + 's';
        return Math.floor(s / 60) + 'm' + String(s % 60).padStart(2, '0') + 's';
      }
      function tick() {
        const now = performance.now();
        if (!hidden) {
          const delta = Math.max(0, now - last);
          times[screen] += delta;
          if (delta > 0) changed = true;
        }
        last = now;
      }
      function videoDetails() {
        const secs = vid.status === 'ended' && Number.isFinite(video.duration)
          ? Math.max(watched(), Math.min(video.duration, watched()))
          : watched();
        return 'watched ' + Math.round(secs) + 's (' + percent() + '%)';
      }
      let screenTimeBase = 0;

      function send(type, title, body, tags, unload = false) {
        try {
          if (sent >= LIMIT) return;
          const firstDownload = type === 'download' && !sentTypes.has('download');
          if (type !== 'summary' && sentTypes.has(type)) {
            // Send a replay's outcome only if there is spare room for other events and a summary.
            if (type !== 'video') return;
            const free = LIMIT - sent - (downloadedSent() ? 0 : 1) - 1;
            if (free < 1) return;
          }
          if (!firstDownload) {
            const reserveDownload = downloadedSent() ? 0 : 1;
            const reserveSummary = type === 'summary' ? 0 : 1;
            if (sent + 1 + reserveDownload + reserveSummary > LIMIT) return;
          }
          if (type === 'summary') {
            // Leave room for the remaining main events when she only briefly switches away.
            if (summaries >= 2 && remainingMainEvents() > 0) {
              const free = LIMIT - sent - (downloadedSent() ? 0 : 1);
              if (free <= remainingMainEvents()) return;
            }
          }
          sent++;
          if (type === 'summary') summaries++;
          else sentTypes.add(type);
          const text = prefix + body + ' · id ' + id;
          const payload = JSON.stringify({
            title:prefix + title,
            message:text,
            tags:tags ? tags.split(',') : [],
            priority:type === 'download' ? 4 : 3
          });

          const beacon = () => {
            try {
              return !!(navigator.sendBeacon && navigator.sendBeacon(endpoint, payload));
            } catch (_) { return false; }
          };
          // On an actual page unload, a beacon avoids the CORS preflight.
          if (unload && pageClosing && beacon()) return;
          try {
            const request = fetch(endpoint, {
              method:'POST',
              body:payload,
              keepalive:true,
              headers:{'Content-Type':'text/plain;charset=UTF-8'},
              credentials:'omit'
            });
            request.then(response => {
              // Don't retry rejected or rate-limited requests.
              if (response.status >= 500) beacon();
            }).catch(() => beacon());
          } catch (_) {
            beacon();
          }
        } catch (_) {}
      }
      function downloadedSent() { return sentTypes.has('download'); }
      function remainingMainEvents() {
        let n = 0;
        if (screen === 'opening') n += 3;
        else if (screen === 'video') n += 3;
        else if (screen === 'message') n += 2;
        else if (screen === 'scratch') n += 1;
        return n;
      }

      function change(next) {
        tick();
        const previous = screen;
        const spent = times[previous] - screenTimeBase;
        if (previous === 'video') sampleVideo();
        screen = next;
        screenTimeBase = times[next];
        changed = true;
        return {previous, spent};
      }

      function summary() {
        tick();
        sampleVideo();
        if (!changed) return;
        changed = false;
        let text = 'Visit #' + visit + ' summary: opening ' + fmt(times.opening) +
          ' · video ' + fmt(times.video) + ' (watched ' + percent() + '%)' +
          ' · message ' + fmt(times.message) +
          ' · scratch ' + fmt(times.scratch) +
          ' · app page ' + fmt(times.app) +
          ' · downloaded: ' + (downloaded ? 'yes' : 'no') +
          ' · total ' + fmt(Object.keys(times).reduce((n, k) => n + times[k], 0));
        if (replays) text += ' · replays: ' + replays;
        send('summary', 'Mauu gift - visit summary', text, 'bar_chart', true);
      }

      document.addEventListener('visibilitychange', () => {
        try {
          if (document.visibilityState === 'hidden') {
            if (!hidden) {
              summary();
              hidden = true;
              last = performance.now();
            }
          } else if (hidden) {
            hidden = false;
            last = performance.now();
          }
        } catch (_) {}
      });
      window.addEventListener('pagehide', () => {
        try {
          pageClosing = true;
          summary();
          hidden = true;
          last = performance.now();
        } catch (_) {}
      });
      window.addEventListener('pageshow', e => {
        try {
          pageClosing = false;
          if (e.persisted && document.visibilityState === 'visible') {
            hidden = false;
            last = performance.now();
          }
        } catch (_) {}
      });
      $('download').addEventListener('click', () => {
        try {
          tick();
          downloaded = true;
          changed = true;
          send('download', 'Mauu gift - download tapped',
            'Mauu tapped Download the app · visit #' + visit + ' · app page ' + fmt(times.app - screenTimeBase),
            'arrow_down');
        } catch (_) {}
      });

      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      let zone = '';
      try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (_) {}
      const local = now.getFullYear() + '-' + pad(now.getMonth()+1) + '-' + pad(now.getDate()) + ' ' +
        pad(now.getHours()) + ':' + pad(now.getMinutes()) + ':' + pad(now.getSeconds());
      send('open', 'Mauu opened the gift',
        '💌 Mauu opened the gift · ' + local + (zone ? ' (' + zone + ')' : '') +
        ' · ' + device + ' · visit #' + visit,
        'love_letter');

      return (event, data = {}) => {
        try {
          if (event === 'screen') {
            const next = data.id === 'film' ? 'video' : data.id === 'reveal' ? 'scratch' : data.id;
            if (!(next in times)) return;
            const {previous, spent} = change(next);
            if (previous === 'video') {
              const again = replays ? ' · replay #' + replays : '';
              if (vid.status === 'ended') {
                send('video', 'Mauu gift - video finished',
                  'Mauu watched the video to the end · video ' + fmt(spent) + ' · ' + videoDetails() + again + ' · visit #' + visit,
                  'movie_camera');
              } else if (vid.status === 'skipped') {
                send('video', 'Mauu gift - video skipped',
                  'Mauu skipped the video at ' + fmt(vid.position * 1000) + ' · video ' + fmt(spent) + ' · ' + videoDetails() + again + ' · visit #' + visit,
                  'fast_forward');
              } else if (vid.status === 'error') {
                send('video', 'Mauu gift - video error',
                  'Mauu continued after a video error at ' + fmt(vid.position * 1000) + ' · video ' + fmt(spent) + ' · ' + videoDetails() + again + ' · visit #' + visit,
                  'warning');
              }
            } else if (previous === 'message') {
              send('message', 'Mauu gift - message read',
                'Mauu read the message · message ' + fmt(spent) + ' (' + (messageAuto ? 'continued automatically' : 'tapped open it') + ') · visit #' + visit,
                'envelope');
            }
          } else if (event === 'video-start') {
            if (data.replay) {
              replays++;
              send('replay', 'Mauu gift - watch again',
                'Mauu tapped watch again · replay #' + replays + ' · app page ' + fmt(times.app - screenTimeBase) + ' · visit #' + visit,
                'repeat');
            }
          } else if (event === 'video-end') {
            if (screen === 'video') {
              sampleVideo();
              vid.position = video.currentTime || 0;
              vid.status = data.reason;
              vid.intervalStart = null;
            }
          } else if (event === 'video-reset') {
            vid.status = 'playing';
            vid.ranges = [];
            vid.position = 0;
            vid.previous = 0;
            vid.intervalStart = null;
            vid.wall = performance.now();
          } else if (event === 'scratch') {
            if (screen === 'scratch') {
              const {spent} = change('app');
              send('scratch', 'Mauu gift - scratch card done',
                'Mauu finished the scratch card · scratch ' + fmt(spent) + ' · visit #' + visit,
                'gift');
            }
          }
        } catch (_) {}
      };
    } catch (_) {
      return noop;
    }
  })();

})();
