/* Haven — landing page, theme and page-level interactions */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const Haven = window.Haven;

  /* ---------- Toast ---------- */
  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200);
  }
  window.HavenUI = { toast };

  /* ---------- Day / night ---------- */
  const THEME_KEY = 'haven.theme';
  const metaTheme = $('meta[name="theme-color"]');
  const btn = $('#themeToggle');
  const getTheme = () => root.dataset.theme === 'dark' ? 'dark' : 'light';
  function paintMeta() {
    const t = getTheme();
    metaTheme.setAttribute('content', t === 'dark' ? '#02252B' : '#EAE3DE');
    btn.setAttribute('aria-label', t === 'dark' ? 'Switch to day mode' : 'Switch to night mode');
    btn.title = t === 'dark' ? 'Day mode' : 'Night mode';
  }
  function setTheme(t, origin, persist = true) {
    if (t === getTheme()) return;
    if (persist) { try { localStorage.setItem(THEME_KEY, t); } catch {} }
    const apply = () => { root.dataset.theme = t; paintMeta(); };
    if (document.startViewTransition && !reduced.matches) {
      const r = origin ? origin.getBoundingClientRect() : null;
      const x = r ? r.left + r.width / 2 : innerWidth - 60, y = r ? r.top + r.height / 2 : 30;
      const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const vt = document.startViewTransition(apply);
      vt.ready.then(() => root.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
        { duration: 750, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' }
      )).catch(() => {});
    } else {
      root.classList.add('theme-fade'); apply();
      setTimeout(() => root.classList.remove('theme-fade'), 500);
    }
    document.dispatchEvent(new CustomEvent('haven:theme', { detail: t }));
  }
  btn.addEventListener('click', () => setTheme(getTheme() === 'dark' ? 'light' : 'dark', btn));
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', e => {
    let saved = null; try { saved = localStorage.getItem(THEME_KEY); } catch {}
    if (!saved) setTheme(e.matches ? 'dark' : 'light', null, false);
  });
  paintMeta();
  window.HavenTheme = { get: getTheme, set: t => setTheme(t, btn), toggle: () => setTheme(getTheme() === 'dark' ? 'light' : 'dark', btn) };

  /* ---------- Top bar ---------- */
  const topbar = $('#topbar'), landing = $('.landing');
  const onScroll = () => {
    topbar.classList.toggle('scrolled', scrollY > landing.offsetHeight - 120);
    topbar.classList.toggle('solid', scrollY > 8);
  };
  addEventListener('scroll', onScroll, { passive: true }); addEventListener('resize', onScroll); onScroll();
  // active section underline
  const links = $$('.tb-links a');
  const secObs = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
  }), { rootMargin: '-45% 0px -50% 0px' });
  ['planner', 'checklist', 'plan', 'why'].forEach(id => { const el = document.getElementById(id); if (el) secObs.observe(el); });

  /* ---------- Landing: hazards, tools, quick start, snapshot ---------- */
  const NAMES = { outage: 'Power outage', storm: 'Winter storm', hurricane: 'Hurricane & flood', quake: 'Earthquake', fire: 'Wildfire', heat: 'Extreme heat' };
  $$('.hz').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.hazard, on = b.getAttribute('aria-pressed') !== 'true';
    Haven.setFlag('hazards', v, on);
    toast(on ? `${NAMES[v]} added to your plan` : `${NAMES[v]} removed`);
  }));
  $$('[data-proxy]').forEach(b => b.addEventListener('click', () => {
    const target = $(b.dataset.proxy); if (!target) return;
    target.click();
    const label = b.textContent;
    if (b.dataset.proxy === '#share') { b.textContent = 'Link copied ✓'; setTimeout(() => (b.textContent = label), 1800); }
    if (b.dataset.proxy === '#ics') toast('Reminder downloaded — open it to add to your calendar');
  }));

  const qs = $('#quickStart'), qsInput = $('#qs-n'), qsNote = $('#qsNote');
  qs.addEventListener('submit', e => {
    e.preventDefault();
    const n = parseInt(qsInput.value, 10);
    if (!n || n < 1 || n > 20) {
      qs.classList.remove('shake'); void qs.offsetWidth; qs.classList.add('shake');
      qsNote.textContent = 'Enter a number from 1 to 20.'; qsInput.focus(); return;
    }
    Haven.setProfile({ adults: n, seniors: 0, kids: 0, infants: 0 });
    qsNote.textContent = `Sized for ${n} ${n === 1 ? 'person' : 'people'} — fine-tune ages below.`;
    const form = $('#form');
    form.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'center' });
    form.classList.add('spot'); setTimeout(() => form.classList.remove('spot'), 2400);
    window.Sprig?.nudge(`I've sized your plan for ${n}. Tell me if any of them are kids, babies or seniors — or pets!`);
  });

  const snapPct = $('#snapPct'), snapW = $('#snapWater'), snapM = $('#snapMeals'), snapBar = $('#snapRing .bar');
  function onUpdate(d) {
    if (!d) return;
    snapPct.textContent = d.pct + '%'; snapW.textContent = d.waterGal; snapM.textContent = d.meals;
    snapBar.style.strokeDashoffset = 100 - d.pct;
    $$('.hz').forEach(b => b.setAttribute('aria-pressed', String(d.profile.hazards.includes(b.dataset.hazard))));
  }
  document.addEventListener('haven:update', e => onUpdate(e.detail));
  onUpdate(Haven.compute());

  /* ---------- Scenery video: motion toggle, reduced motion, parallax ---------- */
  const video = $('.footer-bg'), media = $('.footer-media'), mt = $('#motionToggle');
  function setPaused(p) {
    if (p) video.pause(); else video.play().catch(() => {});
    mt.setAttribute('aria-pressed', String(p));
    mt.querySelector('span').textContent = p ? 'Play scenery' : 'Pause scenery';
    mt.querySelector('use').setAttribute('href', p ? '#i-play' : '#i-pause');
  }
  mt.addEventListener('click', () => setPaused(!video.paused));
  if (reduced.matches) { video.removeAttribute('autoplay'); video.preload = 'none'; video.pause(); }
  // Pause when off-screen to save battery
  new IntersectionObserver(([e]) => {
    if (reduced.matches || mt.getAttribute('aria-pressed') === 'true') return;
    if (e.isIntersecting) video.play().catch(() => {}); else video.pause();
  }).observe(landing);

  const desktopFine = matchMedia('(min-width: 1101px) and (pointer: fine)');
  let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0;
  function loop() {
    cx += (tx - cx) * .06; cy += (ty - cy) * .06;
    media.style.transform = `translate3d(${cx.toFixed(2)}px, ${cy.toFixed(2)}px, 0) scale(1.03)`;
    raf = Math.abs(tx - cx) + Math.abs(ty - cy) > .05 ? requestAnimationFrame(loop) : 0;
  }
  landing.addEventListener('pointermove', e => {
    if (!desktopFine.matches || reduced.matches) return;
    const r = landing.getBoundingClientRect();
    tx = -((e.clientX - r.left) / r.width - .5) * 18;
    ty = -((e.clientY - r.top) / r.height - .5) * 10;
    if (!raf) raf = requestAnimationFrame(loop);
  });
  landing.addEventListener('pointerleave', () => { tx = ty = 0; if (!raf && desktopFine.matches) raf = requestAnimationFrame(loop); });
  desktopFine.addEventListener?.('change', () => { if (!desktopFine.matches) media.style.transform = ''; });

  /* ---------- Scroll reveal ---------- */
  const rev = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); rev.unobserve(e.target); }
  }), { rootMargin: '0px 0px -8% 0px' });
  $$('[data-reveal]').forEach((el, i) => { el.style.transitionDelay = (i % 3) * 70 + 'ms'; rev.observe(el); });
  // The demo scrolls fast; make sure everything is visible while it runs
  $$('[data-demo]').forEach(b => b.addEventListener('click', () => $$('[data-reveal]').forEach(el => el.classList.add('in'))));

  /* ---------- Ink ripple on buttons ---------- */
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn'); if (!b || reduced.matches) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2;
    const i = document.createElement('span'); i.className = 'ink-ripple';
    i.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.append(i); setTimeout(() => i.remove(), 650);
  });

  /* ---------- Info dialogs ---------- */
  const INFO = {
    disclaimer: ['Disclaimer', [
      'Haven is a planning aid, not a replacement for local emergency instructions.',
      'Quantities follow widely published FEMA and Red Cross guidance, such as about one gallon of water per person per day. Your needs may differ.',
      'In an emergency, call your local emergency number.']],
    privacy: ['Privacy Notice', [
      'Haven has no accounts, servers or tracking. Your household, checklist and family plan are saved only in this browser (localStorage).',
      'Sprig, the helper, runs entirely on your device — your messages are never sent anywhere.',
      'A share link encodes only your household profile in the link itself. Use Reset in the planner to clear everything.']],
    ai: ['AI Disclosure', [
      'Haven was built with AI assistance (Claude) during the IceHacks 2026 hacking period. The team reviewed, tested, and is responsible for the code.',
      'Sprig is a rule-based helper that runs in your browser; it does not call an AI service.']]
  };
  const dlg = $('#infoDialog');
  $$('[data-info]').forEach(b => b.addEventListener('click', () => {
    const [title, paras] = INFO[b.dataset.info];
    $('#infoTitle').textContent = title;
    const body = $('#infoBody'); body.textContent = '';
    paras.forEach(t => { const p = document.createElement('p'); p.textContent = t; body.append(p); });
    if (dlg.showModal) dlg.showModal(); else alert(paras.join('\n\n'));
  }));
  dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); });
})();
