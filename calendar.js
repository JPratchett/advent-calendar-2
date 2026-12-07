/* Shared code for the advent calendar pages: door positions, saved setup,
   drawing the tree and fitting words inside doors. */
(function () {
  'use strict';

  const SETUP_KEY = 'adventCalendar2.setup.v1';
  const OPENED_KEY = 'adventCalendar2.opened.v1';
  const DOOR_COUNT = 24;

  // Doors start blank; words and pictures are added on the setup page.
  const DEFAULT_WORDS = new Array(24).fill('');
  // Mixed-up numbers like a real advent calendar (position -> number).
  const DEFAULT_NUMBERS = [
    7, 15, 3, 22, 11, 1, 18, 9, 24, 5, 13, 20,
    2, 16, 8, 23, 12, 4, 19, 10, 14, 6, 21, 17
  ];

  // Door positions as % of the tree area (width : height = 9 : 10).
  // Seven rows on three layers of branches: 1, 2, 3 | 3, 4 | 5, 6 = 24 doors.
  const POSITIONS = (function () {
    const list = [];
    const rows = [[1, 17], [2, 27], [3, 37], [3, 48], [4, 58], [5, 69.5], [6, 80]];
    const spacing = 14.5;
    rows.forEach(([count, y]) => {
      for (let i = 0; i < count; i++) {
        list.push({ x: 50 + (i - (count - 1) / 2) * spacing, y, col: i, present: false });
      }
    });
    return list;
  })();

  // No green: it would vanish against the tree.
  const FLAP_COLOURS = ['red', 'gold', 'blue', 'purple', 'silver'];

  const SHAPES = ['square', 'circle', 'triangle', 'arch'];
  // A mixed starting pattern so neighbouring doors look different.
  const DEFAULT_SHAPES = [
    'circle',
    'square', 'arch',
    'triangle', 'circle', 'square',
    'arch', 'triangle', 'circle',
    'square', 'circle', 'arch', 'triangle',
    'circle', 'triangle', 'square', 'arch', 'circle',
    'arch', 'square', 'circle', 'triangle', 'square', 'arch'
  ];

  function defaultSetup() {
    return {
      doors: DEFAULT_WORDS.map((word, i) => ({
        number: DEFAULT_NUMBERS[i], type: 'word', word, image: '', shape: DEFAULT_SHAPES[i]
      }))
    };
  }

  /* Check and tidy a setup (from storage or an imported file).
     Returns a clean copy, or null if it isn't a calendar setup. */
  function normalizeSetup(data) {
    if (!data || !Array.isArray(data.doors) || data.doors.length !== DOOR_COUNT) return null;
    return {
      doors: data.doors.map((d, i) => {
        d = d || {};
        const n = parseInt(d.number, 10);
        const image = typeof d.image === 'string' && /^data:image\/(png|jpeg|webp|gif);base64,/.test(d.image) ? d.image : '';
        return {
          number: n >= 1 && n <= 99 ? n : DEFAULT_NUMBERS[i],
          type: d.type === 'image' ? 'image' : 'word',
          word: typeof d.word === 'string' ? d.word.slice(0, 40) : '',
          image,
          shape: SHAPES.includes(d.shape) ? d.shape : DEFAULT_SHAPES[i]
        };
      })
    };
  }

  function loadSetup() {
    try {
      const clean = normalizeSetup(JSON.parse(localStorage.getItem(SETUP_KEY)));
      if (clean) return clean;
    } catch (e) { /* fall through to defaults */ }
    return defaultSetup();
  }

  // Returns true if saved; false if the browser's storage is full.
  function saveSetup(setup) {
    try {
      localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadOpened() {
    try {
      const list = JSON.parse(localStorage.getItem(OPENED_KEY));
      return new Set(Array.isArray(list) ? list : []);
    } catch (e) { return new Set(); }
  }

  function saveOpened(set) {
    try { localStorage.setItem(OPENED_KEY, JSON.stringify([...set])); } catch (e) { /* ignore */ }
  }

  /* ---------- Making words and pictures as big as their door allows ----------
     Each shape is described by how wide it is (0..1) at each height v (0 = top,
     1 = bottom). We look for the biggest box of the right proportions that fits
     inside the shape anywhere, then put the word or picture in that box. */
  const SHAPE_WIDTH = {
    square:   (v) => (v < 0.04 || v > 0.96 ? 0.9 : 1),
    circle:   (v) => Math.sqrt(Math.max(0, 1 - (2 * v - 1) ** 2)),
    triangle: (v) => v,
    arch:     (v) => (v < 0.5 ? Math.sqrt(Math.max(0, 1 - ((0.5 - v) / 0.5) ** 2)) : 1)
  };
  const SHAPE_SCALE = 0.88;   // the cream area is drawn at 88% of the door
  const BREATHING = 0.93;     // keep a little space between the item and the edge

  function doorShape(doorEl) {
    const m = doorEl.className.match(/shape-(\w+)/);
    return m && SHAPE_WIDTH[m[1]] ? m[1] : 'square';
  }

  /* Biggest box with proportions w:h (any units) inside the shape.
     Returns { scale, v0, bh, bw } where scale is in "inner box px per unit". */
  function bestFit(shape, innerW, innerH, w, h) {
    const width = SHAPE_WIDTH[shape];
    const findV = (scale) => {
      const bh = (h * scale) / innerH, bw = (w * scale) / innerW;
      if (bh > 1 || bw > 1) return null;
      const spots = [];
      for (let v0 = 0; v0 <= 1 - bh + 1e-9; v0 += 0.005) {
        // shapes are convex, so the narrowest point of a band is at one of its ends
        if (Math.min(width(v0), width(v0 + bh)) >= bw) spots.push(v0);
      }
      return spots.length ? { v0: spots[Math.floor(spots.length / 2)], bh, bw } : null;
    };
    let lo = 0, hi = Math.min(innerW / w, innerH / h), best = null;
    for (let i = 0; i < 22; i++) {
      const mid = (lo + hi) / 2;
      const spot = findV(mid);
      if (spot) { lo = mid; best = spot; } else hi = mid;
    }
    return best ? Object.assign({ scale: lo }, best) : null;
  }

  // Place the content box at the chosen spot (in % so it survives resizing).
  function placeContent(content, doorEl, fit) {
    const outer = (1 - SHAPE_SCALE * BREATHING) / 2;
    const span = SHAPE_SCALE * BREATHING;
    const top = (outer + fit.v0 * span) * 100;
    const height = fit.bh * span * 100;
    const width = fit.bw * span * 100;
    const side = (100 - width) / 2;
    content.style.inset = top + '% ' + side + '% ' + (100 - top - height) + '% ' + side + '%';
  }

  // Ways to set a phrase on 1–3 lines, breaking only between words.
  function lineOptions(text) {
    const words = text.trim().split(/\s+/).filter(Boolean);
    const options = [[words.join(' ')]];
    const n = words.length;
    for (let i = 1; i < n; i++) {
      options.push([words.slice(0, i).join(' '), words.slice(i).join(' ')]);
      for (let j = i + 1; j < n; j++) {
        options.push([words.slice(0, i).join(' '), words.slice(i, j).join(' '), words.slice(j).join(' ')]);
      }
    }
    return options.slice(0, 60);
  }

  function setLines(el, lines) {
    el.textContent = '';
    lines.forEach((line, i) => {
      if (i) el.appendChild(document.createElement('br'));
      el.appendChild(document.createTextNode(line));
    });
  }

  /* Make the word as large as possible without cropping it or breaking it
     in the middle. Multi-word phrases may go onto 2–3 lines at the spaces. */
  function fitWord(wordEl, editing) {
    const content = wordEl.parentElement;
    const doorEl = wordEl.closest('.door');
    const wrap = wordEl.closest('.tree-wrap');
    if (!content || !doorEl || !wrap || !wordEl.isConnected) return;
    const W = doorEl.clientWidth, H = doorEl.clientHeight;
    if (!W || !H) return;
    // While someone is typing in the door, keep their text as it is (one line,
    // caret untouched) and only resize it; line breaks are chosen afterwards.
    const text = editing ? wordEl.textContent
      : (wordEl.dataset.text != null ? wordEl.dataset.text : wordEl.textContent);
    wordEl.dataset.text = text;
    if (!text.trim()) {
      if (!editing) wordEl.textContent = '';
      wordEl.style.fontSize = '';
      content.style.inset = '';
      return;
    }
    const shape = doorShape(doorEl);
    const innerW = W * SHAPE_SCALE * BREATHING, innerH = H * SHAPE_SCALE * BREATHING;

    let best = null;
    wordEl.style.fontSize = '100px';
    const options = editing ? [null] : lineOptions(text);
    options.forEach((lines) => {
      if (lines) setLines(wordEl, lines);
      const w = wordEl.offsetWidth, h = wordEl.offsetHeight;
      if (!w || !h) return;
      const fit = bestFit(shape, innerW, innerH, w, h);
      if (fit && (!best || fit.scale > best.fit.scale)) best = { lines, fit };
    });
    if (!best) return;
    if (best.lines) setLines(wordEl, best.lines);
    // Font size in units of the tree's width, so it stays right when the window resizes.
    const px = 100 * best.fit.scale;
    wordEl.style.fontSize = (px / wrap.clientWidth * 100) + 'cqw';
    placeContent(content, doorEl, best.fit);
  }

  // Pictures: same idea, using the picture's own proportions.
  function fitImage(img) {
    const content = img.parentElement;
    const doorEl = img.closest('.door');
    if (!content || !doorEl || !img.naturalWidth || !img.isConnected) return;
    const W = doorEl.clientWidth, H = doorEl.clientHeight;
    if (!W || !H) return;
    const fit = bestFit(doorShape(doorEl), W * SHAPE_SCALE * BREATHING, H * SHAPE_SCALE * BREATHING,
      img.naturalWidth, img.naturalHeight);
    if (fit) placeContent(content, doorEl, fit);
  }

  function fitAllWords(root) {
    root.querySelectorAll('.word').forEach((w) => fitWord(w, w === document.activeElement));
    root.querySelectorAll('.content img').forEach(fitImage);
  }

  // Fill a door's "behind" area with its word or picture.
  function fillReveal(revealEl, door, editable) {
    revealEl.textContent = '';
    if (door.type === 'image' && door.image) {
      const img = document.createElement('img');
      img.src = door.image;
      img.alt = 'Picture behind door ' + door.number;
      img.draggable = false;
      img.addEventListener('load', () => fitImage(img));
      revealEl.appendChild(img);
    } else if (door.type === 'image') {
      const span = document.createElement('span');
      span.className = 'word empty';
      span.textContent = 'No picture';
      revealEl.appendChild(span);
    } else {
      const span = document.createElement('span');
      span.className = 'word';
      span.textContent = door.word || '';
      if (editable) {
        // Setup page: the word can be typed straight into the doorway.
        try { span.contentEditable = 'plaintext-only'; } catch (e) { span.contentEditable = 'true'; }
        span.spellcheck = false;
        span.setAttribute('role', 'textbox');
        span.setAttribute('aria-label', 'Word behind door ' + door.number);
      }
      revealEl.appendChild(span);
    }
  }

  /* Draw the tree with 24 doors into `wrap`.
     onDoorClick(positionIndex, doorElement) is called on click. */
  function buildTree(wrap, setup, onDoorClick, opts) {
    const editable = !!(opts && opts.editable);
    wrap.classList.add('tree-wrap');
    wrap.innerHTML = TREE_SVG;
    const doorEls = [];
    POSITIONS.forEach((pos, i) => {
      const door = setup.doors[i];
      // On the setup page doors hold a typing area, which a <button> can't contain.
      const el = document.createElement(editable ? 'div' : 'button');
      if (editable) {
        el.tabIndex = 0;
        el.setAttribute('role', 'button');
        el.dataset.editable = '1';
        el.addEventListener('keydown', (e) => {
          if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onDoorClick(i, el); }
        });
      } else {
        el.type = 'button';
      }
      el.className = 'door';
      el.style.left = pos.x + '%';
      el.style.top = pos.y + '%';
      el.dataset.index = i;
      el.innerHTML =
        '<div class="hole"></div>' +
        '<div class="reveal"><div class="shape-bg"></div><div class="shade"></div><div class="content"></div></div>' +
        '<div class="flap left ' + FLAP_COLOURS[i % FLAP_COLOURS.length] + '"><span class="num"></span></div>' +
        '<div class="flap right ' + FLAP_COLOURS[i % FLAP_COLOURS.length] + '"><span class="num"></span></div>' +
        '<span class="badge"></span>';
      updateDoor(el, door);
      el.addEventListener('click', () => onDoorClick(i, el));
      wrap.appendChild(el);
      doorEls.push(el);
    });
    if ('ResizeObserver' in window && !wrap._fitObserver) {
      wrap._fitObserver = new ResizeObserver(() => fitAllWords(wrap));
      wrap._fitObserver.observe(wrap);
    }
    requestAnimationFrame(() => fitAllWords(wrap));
    return doorEls;
  }

  function updateDoor(el, door) {
    el.querySelector('.content').style.inset = '';
    el.querySelectorAll('.num').forEach((n) => { n.textContent = door.number; });
    el.querySelector('.badge').textContent = door.number;
    el.setAttribute('aria-label', 'Door ' + door.number);
    SHAPES.forEach((sh) => el.classList.toggle('shape-' + sh, sh === (door.shape || 'square')));
    const reveal = el.querySelector('.content');
    fillReveal(reveal, door, el.dataset.editable === '1');
    const word = reveal.querySelector('.word');
    if (word) requestAnimationFrame(() => fitWord(word));
    const img = reveal.querySelector('img');
    if (img && img.complete) requestAnimationFrame(() => fitImage(img));
  }

  /* A little Christmassy "ta-da" made in the browser (no sound files):
     a rising bell arpeggio with a shimmer of sleigh bells. */
  const SOUND_KEY = 'adventCalendar2.sound.v1';
  let audioCtx = null;

  function soundOn() {
    try { return localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) { return true; }
  }
  function setSoundOn(on) {
    try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch (e) { /* ignore */ }
  }

  const rand = (min, max) => min + Math.random() * (max - min);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];

  function bell(ctx, out, freq, start, length, volume, bright) {
    // A bell = a few sine "partials" that fade away at different speeds.
    // `bright` (0..1) changes how much of the upper ring you hear.
    [[1, 1], [2.76, 0.2 + 0.3 * bright], [5.4, 0.05 + 0.15 * bright], [8.9, 0.04 * bright]].forEach(([mult, amp]) => {
      if (amp <= 0) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq * mult * rand(0.998, 1.002);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume * amp, start + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + length / mult ** 0.3);
      osc.connect(gain).connect(out);
      osc.start(start);
      osc.stop(start + length + 0.05);
    });
  }

  function jingle(ctx, out, start, volume, shakes, gap) {
    // Sleigh-bell shimmer: tiny bursts of bright filtered noise.
    const len = Math.floor(ctx.sampleRate * 0.08);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len / 5));
    for (let k = 0; k < shakes; k++) {
      const src = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      src.buffer = buf;
      src.playbackRate.value = rand(0.85, 1.2);
      filter.type = 'bandpass';
      filter.frequency.value = rand(5500, 10000);
      filter.Q.value = rand(4, 9);
      // shakes swell then fade, like a real shake of the bells
      const shape = Math.sin(Math.PI * (k + 0.5) / shakes);
      gain.gain.value = volume * (0.4 + 0.6 * shape) * rand(0.7, 1);
      const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (pan) { pan.pan.value = rand(-0.6, 0.6); src.connect(filter).connect(gain).connect(pan).connect(out); }
      else src.connect(filter).connect(gain).connect(out);
      src.start(start + k * gap + rand(0, gap * 0.4));
    }
  }

  // Major pentatonic steps (in semitones) — every combination sounds happy.
  const PENTA = [0, 2, 4, 7, 9];
  function scaleNote(root, degree) {
    const octave = Math.floor(degree / PENTA.length);
    const step = PENTA[((degree % PENTA.length) + PENTA.length) % PENTA.length];
    return root * Math.pow(2, octave + step / 12);
  }

  /* A little Christmassy chime that's made up fresh every time:
     random key, number of notes, direction, speed, bell tone and jingle. */
  function playOpenSound() {
    if (!soundOn()) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const ctx = audioCtx;
      const out = ctx.createGain();
      out.gain.value = 0.5;
      out.connect(ctx.destination);
      const t = ctx.currentTime + 0.02;

      const root = 880 * Math.pow(2, Math.floor(rand(0, 9)) / 12);   // A5 .. F6
      const count = Math.floor(rand(3, 7));                            // 3–6 notes
      const speed = rand(0.06, 0.13);                                  // seconds between notes
      const bright = Math.random();
      const pattern = pick(['up', 'up', 'down', 'upDown', 'hop', 'random']);
      let degrees = [];
      const start = Math.floor(rand(0, 3));
      if (pattern === 'up') for (let i = 0; i < count; i++) degrees.push(start + i);
      if (pattern === 'down') for (let i = 0; i < count; i++) degrees.push(start + count - 1 - i);
      if (pattern === 'upDown') for (let i = 0; i < count; i++) degrees.push(start + (i < count / 2 ? i : count - 1 - i) + 1);
      if (pattern === 'hop') for (let i = 0; i < count; i++) degrees.push(start + i * 2);
      if (pattern === 'random') for (let i = 0; i < count; i++) degrees.push(start + Math.floor(rand(0, 7)));
      if (Math.random() < 0.5) degrees.push(Math.max(...degrees) + pick([1, 2, 3]));   // sparkly top note

      degrees.forEach((deg, n) => {
        const last = n === degrees.length - 1;
        const when = t + n * speed * rand(0.85, 1.15);
        bell(ctx, out, scaleNote(root, deg), when, last ? rand(1.1, 1.8) : rand(0.5, 0.9), last ? 0.17 : 0.13, bright);
        // sometimes a soft note an octave below for a fuller "ding"
        if (last && Math.random() < 0.4) bell(ctx, out, scaleNote(root, deg) / 2, when, 1.4, 0.08, bright * 0.5);
      });
      if (Math.random() < 0.85) jingle(ctx, out, t + rand(0, 0.1), rand(0.15, 0.3), Math.floor(rand(4, 11)), rand(0.04, 0.075));
    } catch (e) { /* no sound available — that's fine */ }
  }

  // Falling snow in the background (skipped if the user prefers less motion).
  function addSnow(count) {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const layer = document.createElement('div');
    layer.className = 'snow';
    layer.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < count; i++) {
      const f = document.createElement('i');
      const size = 3 + Math.random() * 6;
      f.style.left = Math.random() * 100 + '%';
      f.style.width = f.style.height = size + 'px';
      f.style.animationDuration = 8 + Math.random() * 12 + 's';
      f.style.animationDelay = -Math.random() * 20 + 's';
      f.style.opacity = 0.4 + Math.random() * 0.6;
      layer.appendChild(f);
    }
    document.body.prepend(layer);
  }

  // Tree drawing: stretched to fill the 9:10 tree area (star is un-stretched).
  const TREE_SVG = `
<svg class="tree-art" viewBox="0 0 100 125" preserveAspectRatio="none" overflow="visible" aria-hidden="true">
  <defs>
    <linearGradient id="leaf" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#3fa45b"/>
      <stop offset="1" stop-color="#1d6b35"/>
    </linearGradient>
  </defs>
  <rect x="43" y="104" width="14" height="14" rx="1.5" fill="#7a4a24"/>
  <polygon points="50,50 101,108 -1,108" fill="url(#leaf)" stroke="#185c2d" stroke-width="0.6" stroke-linejoin="round"/>
  <polygon points="50,33 94,80 6,80" fill="url(#leaf)" stroke="#185c2d" stroke-width="0.6" stroke-linejoin="round"/>
  <polygon points="50,10 85,54 15,54" fill="url(#leaf)" stroke="#185c2d" stroke-width="0.6" stroke-linejoin="round"/>
  <polygon transform="translate(50,0) scale(0.889,1) translate(-50,-3)" points="50,4 52.6,10 59,10.3 54,14.2 55.8,20.5 50,17 44.2,20.5 46,14.2 41,10.3 47.4,10"
    fill="#ffd54a" stroke="#e0a800" stroke-width="0.5" stroke-linejoin="round"/>
</svg>`;

  // Offline/installable support (only works when served from a website).
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => { /* offline mode unavailable */ });
    });
  }

  window.Advent = {
    DOOR_COUNT, POSITIONS, SHAPES, defaultSetup,
    playOpenSound, soundOn, setSoundOn, loadSetup, saveSetup, normalizeSetup,
    loadOpened, saveOpened, buildTree, updateDoor, fitAllWords, fitWord, addSnow
  };
})();
