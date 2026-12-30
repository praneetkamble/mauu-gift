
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
  accessibleNote.textContent = "Keep noting your moments like this, Mauu. Here is a small gift from my side. Praneet";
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
    if (current === $('message')) later(unwrap, 7500);
  }
  function startWriting() {
    stopWriting();
    const m = $('message');
    m.classList.remove('signing', 'drawing-heart', 'written', 'instant');
    m.classList.add('writing');
    ink.forEach(({el}) => { if (el) el.className = 'ink unwritten'; });
    $('continue').disabled = true;
    writing = true;
    if (reduced) { completeWriting(true); return; }

    let t = 450;
    let previousTop = null;
    ink.forEach(item => {
      if (!item.el) { t += 35 + Math.random() * 45; return; }
      const top = Math.round(item.el.parentElement.offsetTop);
      if (previousTop !== null && Math.abs(top - previousTop) > 8) t += 230 + Math.random() * 110;
      previousTop = top;
      const wide = /[mw]/i.test(item.ch);
      const narrow = /[ilt.,']/i.test(item.ch);
      const duration = (wide ? 105 : narrow ? 65 : 85) + Math.random() * 25;
      laterWrite(() => {
        item.el.style.setProperty('--ink-time', Math.round(duration) + 'ms');
        item.el.className = 'ink written-ink';
      }, t);
      t += duration * (.43 + Math.random() * .18);
      if (item.ch === ',') t += 220 + Math.random() * 80;
      if (item.ch === '.') t += 330 + Math.random() * 120;
    });
    laterWrite(() => m.classList.add('signing'), t + 300);
    laterWrite(() => m.classList.add('drawing-heart'), t + 1550);
    laterWrite(() => completeWriting(false), t + 2250);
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
})();
