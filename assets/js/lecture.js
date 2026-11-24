/* lecture.js — МУИС-ийн интерактив лекцийн нийтлэг engine.
 *
 * Хоёр горим:
 *   deck — projector / компьютер: reveal.js (1280×720 canvas-ыг дэлгэцэнд тааруулж томруулна),
 *          S — багшийн speaker view, Esc — overview, F — бүтэн дэлгэц, T — горим, M — хөдөлгөөн.
 *   read — утас / жижиг дэлгэц: reveal.js ачаалахгүй, слайдууд дээрээс доош гүйлгэдэг
 *          энгийн responsive хуудас болно. .detail хэсгүүд зөвхөн энд харагдана.
 *   Анхдагч: өргөн < 900px бол read. URL-д ?view=read эсвэл ?view=deck гэж хүчээр сонгоно.
 *
 * Ашиглах:
 *   <head>: <script src="../assets/js/course.js"></script>
 *           <script src="../assets/js/lecture.js"></script>   ← num-theme.css-ээс ӨМНӨ
 *           <link rel="stylesheet" href="../assets/css/num-theme.css">
 *   <body data-lecture="16"> … <div class="reveal"><div class="slides"><section>…</section></div></div>
 *   Төгсгөлд: Lecture.onSlide(sec => …); Lecture.start();
 */
(function () {
  'use strict';
  const d = document.documentElement;
  const q = new URLSearchParams(location.search);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} }
  };

  /* ---- before first paint: theme, motion, mode ---- */
  const t = store.get('num-theme');
  if (t === 'light' || t === 'dark') d.dataset.theme = t;
  const m = store.get('num-motion');
  d.dataset.motion = (m === 'full' || m === 'calm') ? m
    : (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'calm' : 'full');
  const v = q.get('view');
  const mode = (q.has('receiver') || q.has('print-pdf') || v === 'deck') ? 'deck'
    : v === 'read' ? 'read' : (innerWidth < 900 ? 'read' : 'deck');
  d.dataset.mode = mode;

  const base = (document.currentScript && document.currentScript.src || '').replace(/js\/lecture\.js.*$/, '');
  const REVEAL = base + 'vendor/reveal-6.0.2/';
  if (mode === 'deck') {
    const l = document.createElement('link');
    l.rel = 'stylesheet'; l.href = REVEAL + 'reveal.css';
    document.head.appendChild(l); // inserted before num-theme.css, so the theme overrides it
  }

  /* ---- helpers ---- */
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const calm = () => d.dataset.motion === 'calm';
  const listeners = [];
  let cur = null;
  const visible = new Set();

  function loadScript(src) {
    return new Promise((ok, fail) => {
      const s = document.createElement('script');
      s.src = src; s.onload = ok; s.onerror = () => fail(new Error('load ' + src));
      document.head.appendChild(s);
    });
  }

  /* ---- course data → [data-course], [data-lecture] ---- */
  function fillCourse() {
    const C = window.COURSE || {};
    const n = +document.body.dataset.lecture;
    const L = (C.lectures || []).find(x => x.n === n) || {};
    const pick = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);
    $$('[data-course]').forEach(el => { const v = pick(C, el.dataset.course); if (v != null) el.textContent = v; });
    $$('[data-lecture]').forEach(el => {
      if (el === document.body) return;
      const v = pick(L, el.dataset.lecture); if (v != null) el.textContent = v;
    });
    $$('a[data-course-href]').forEach(el => { const v = pick(C, el.dataset.courseHref); if (v) el.href = v; });
  }

  /* ---- slide tracking + decorative SVG loops ---- */
  function syncLoops() {
    $$('svg.loopy').forEach(svg => {
      const sec = svg.closest('section');
      const on = !calm() && (mode === 'deck' ? sec === cur : visible.has(sec));
      if (on) svg.unpauseAnimations();
      else {
        // park the loop at a moment where every moving dot has started, so a paused
        // diagram still looks complete instead of showing dots at (0,0)
        try { if (svg.getCurrentTime() < 3) svg.setCurrentTime(3); } catch (e) {}
        svg.pauseAnimations();
      }
    });
  }
  function setCurrent(sec) {
    if (!sec || sec === cur) return;
    cur = sec;
    hideTip();
    syncLoops();
    listeners.forEach(fn => { try { fn(sec); } catch (e) { console.error(e); } });
  }

  /* ---- toolbar: theme, motion, mode ---- */
  const TH = [['auto', '◐', 'авто'], ['light', '☀', 'цайвар'], ['dark', '☾', 'бараан']];
  function themeLabel() {
    const r = TH.find(x => x[0] === (d.dataset.theme || 'auto'));
    const b = $('#lx-theme'); if (!b) return;
    b.textContent = r[1]; b.title = 'Өнгөний горим: ' + r[2] + ' (T)'; b.setAttribute('aria-label', b.title);
  }
  function toggleTheme() {
    const i = TH.findIndex(x => x[0] === (d.dataset.theme || 'auto'));
    const n = TH[(i + 1) % TH.length][0];
    if (n === 'auto') { delete d.dataset.theme; store.set('num-theme', null); }
    else { d.dataset.theme = n; store.set('num-theme', n); }
    themeLabel();
  }
  function motionLabel() {
    const b = $('#lx-motion'); if (!b) return;
    b.textContent = calm() ? '◎' : '◉';
    b.setAttribute('aria-pressed', String(!calm()));
    b.title = calm() ? 'Хөдөлгөөн: тайван — дарж асаана (M)' : 'Хөдөлгөөн: бүрэн — дарж тайвшруулна (M)';
    b.setAttribute('aria-label', b.title);
  }
  function toggleMotion() {
    d.dataset.motion = calm() ? 'full' : 'calm';
    store.set('num-motion', d.dataset.motion);
    motionLabel(); syncLoops();
    if (window.Reveal && Reveal.isReady && Reveal.isReady()) Reveal.configure({ transition: calm() ? 'none' : 'fade' });
  }
  function modeHref(to) {
    const p = new URLSearchParams(location.search); p.set('view', to);
    return location.pathname + '?' + p.toString() + (to === 'deck' ? location.hash : '');
  }
  function buildTools() {
    const bar = document.createElement('div');
    bar.className = 'lx-tools';
    bar.innerHTML =
      '<button id="lx-motion" type="button"></button>' +
      '<button id="lx-theme" type="button"></button>' +
      (mode === 'deck'
        ? '<a class="lx-btn" href="' + modeHref('read') + '" title="Унших горим (утас)">Унших</a>'
        : '<a class="lx-btn" href="' + modeHref('deck') + '" title="Слайд горим">Слайд</a>');
    $('#lx-motion', bar).onclick = toggleMotion;
    $('#lx-theme', bar).onclick = toggleTheme;
    if (mode === 'read') {
      const C = window.COURSE || {};
      const L = (C.lectures || []).find(x => x.n === +document.body.dataset.lecture) || {};
      const head = document.createElement('header');
      head.className = 'lx-head';
      const info = document.createElement('div');
      info.className = 'lx-info';
      const a = document.createElement('a'); a.href = C.site || '#';
      a.textContent = [C.code, C.title].filter(Boolean).join(' · ');
      const b = document.createElement('b'); b.textContent = L.title || document.title;
      info.append(a, b);
      head.append(info, bar);
      document.body.prepend(head);
    } else {
      document.body.appendChild(bar);
    }
    themeLabel(); motionLabel();
  }

  /* ---- tooltips: [data-tip] (title in data-t) ---- */
  let tip, tipEl = null;
  function hideTip() { if (tip) { tip.hidden = true; tipEl = null; } }
  function place(x, y) {
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let l = x + 16, t = y + 18;
    if (l + w > innerWidth - 10) l = Math.max(10, x - w - 16);
    if (t + h > innerHeight - 10) t = Math.max(10, y - h - 14);
    tip.style.left = l + 'px'; tip.style.top = t + 'px';
  }
  function tooltips() {
    tip = document.createElement('div');
    tip.id = 'lx-tip'; tip.hidden = true; tip.setAttribute('role', 'tooltip');
    tip.innerHTML = '<b></b><p></p>';
    document.body.appendChild(tip);
    document.addEventListener('pointerover', e => {
      const el = e.target.closest && e.target.closest('[data-tip]');
      if (!el) { hideTip(); return; }
      if (el === tipEl) return;
      tipEl = el;
      tip.querySelector('b').textContent = el.dataset.t || 'Тайлбар';
      tip.querySelector('p').textContent = el.dataset.tip;
      tip.hidden = false; place(e.clientX, e.clientY);
    });
    document.addEventListener('pointermove', e => { if (tipEl) place(e.clientX, e.clientY); });
    addEventListener('scroll', hideTip, { passive: true, capture: true });
  }

  /* ---- deck mode (reveal.js) ---- */
  function startDeck(opts) {
    loadScript(REVEAL + 'reveal.js')
      .then(() => loadScript(REVEAL + 'plugin/notes.js'))
      .then(() => Reveal.initialize(Object.assign({
        width: 1280, height: 720, margin: 0.05, center: false,
        hash: true, slideNumber: 'c/t', controlsTutorial: false,
        transition: calm() ? 'none' : 'fade', backgroundTransition: 'fade',
        plugins: [window.RevealNotes].filter(Boolean),
        // Space on a focused demo button presses the button, it does not change the slide
        keyboardCondition: e => !(e.key === ' ' && e.target.closest && e.target.closest('button,label,input,select,textarea')),
        keyboard: { 84: toggleTheme, 77: toggleMotion }
      }, opts.reveal || {})))
      .then(() => {
        setCurrent(Reveal.getCurrentSlide());
        Reveal.on('slidechanged', e => setCurrent(e.currentSlide));
      })
      .catch(err => {
        console.error(err);
        location.replace(modeHref('read')); // reveal.js could not load: fall back to reading mode
      });
  }

  /* ---- read mode (phones) ---- */
  function startRead() {
    const secs = $$('.reveal .slides > section');
    const ratio = new Map();
    const io = new IntersectionObserver(entries => {
      entries.forEach(en => {
        ratio.set(en.target, en.intersectionRatio);
        en.isIntersecting ? visible.add(en.target) : visible.delete(en.target);
      });
      let best = null, r = 0;
      ratio.forEach((v, s) => { if (v > r) { r = v; best = s; } });
      syncLoops();
      setCurrent(best);
    }, { threshold: [0, .25, .5, .75, 1] });
    secs.forEach(s => io.observe(s));
    setCurrent(secs[0]);
  }

  window.Lecture = {
    mode,
    calm,
    onSlide(fn) { listeners.push(fn); },
    current: () => cur,
    start(opts = {}) {
      fillCourse();
      buildTools();
      tooltips();
      mode === 'deck' ? startDeck(opts) : startRead(opts);
    }
  };
})();
