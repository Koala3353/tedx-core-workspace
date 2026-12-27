/* TEDxAteneodeManilaU Stage: behaviour and motion. One classic script, no dependencies.
   Everything is on window.TEDxStage, and stage.d.ts lists every helper with its options.
   Every helper respects prefers-reduced-motion: things land where they end, nothing loops.
   Every helper that keeps running can be undone: call destroy() on what it returns, or TEDxStage.destroy(root)
   to undo everything inside an element, for example when a React component unmounts. */
(function () {
  var LOGO = document.currentScript && document.currentScript.src ? new URL('tedx-logo-on-dark.png', document.currentScript.src).href : 'tedx-logo-on-dark.png';
  /* The stage pictures sit in a folder named stage, next to this script. */
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false, addEventListener: function () {} };
  function reduced() { return !!mq.matches; }
  /* onReduced(fn) calls fn when the setting changes, and returns a function that stops it. */
  function onReduced(fn) { function h() { fn(mq.matches); } if (mq.addEventListener) mq.addEventListener('change', h); return function () { if (mq.removeEventListener) mq.removeEventListener('change', h); }; }
  function $(sel, root) { return typeof sel === 'string' ? (root || document).querySelector(sel) : sel; }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* Entrances only hide content once this script is running, so nothing stays hidden without it. */
  document.documentElement.classList.add('tx-js');
  var revealed = false;
  window.addEventListener('load', function () { setTimeout(function () { if (!revealed) $$('[data-tx-reveal]').forEach(function (e) { e.classList.add('is-in'); }); }, 3000); });

  /* ── Clean-up. Each helper records its listeners, observers and timers in a bin.
     A second call on the same element replaces the first one instead of stacking. ── */
  var bins = new WeakMap();
  /* Remembers the markup and attributes of an element so that destroy() can put them back. */
  function snapshot(el) {
    var all = [el].concat($$('*', el)).map(function (n) {
      return { n: n, kids: Array.prototype.slice.call(n.childNodes), at: Array.prototype.map.call(n.attributes, function (a) { return [a.name, a.value]; }) };
    });
    return function () {
      all.forEach(function (s) {
        if (s.kids.length !== s.n.childNodes.length || s.kids.some(function (k, i) { return s.n.childNodes[i] !== k; })) { while (s.n.firstChild) s.n.removeChild(s.n.firstChild); s.kids.forEach(function (k) { s.n.appendChild(k); }); }
        Array.prototype.slice.call(s.n.attributes).forEach(function (a) { if (!s.at.some(function (x) { return x[0] === a.name; })) s.n.removeAttribute(a.name); });
        s.at.forEach(function (x) { if (s.n.getAttribute(x[0]) !== x[1]) s.n.setAttribute(x[0], x[1]); });
      });
    };
  }
  function bin(el, key, snap) {
    var mine = bins.get(el); if (!mine) bins.set(el, mine = {});
    if (mine[key]) mine[key].destroy();
    var offs = [], back = snap ? snapshot(el) : null, b = {
      on: function (t, ev, fn, opt) { if (!t) return; t.addEventListener(ev, fn, opt); offs.push(function () { t.removeEventListener(ev, fn, opt); }); },
      add: function (fn) { offs.push(fn); return fn; },
      /* A native reset empties the inputs first, so the helper repaints a moment later. */
      onReset: function (node, fn) { var f = node.closest && node.closest('form'); if (f) b.on(f, 'reset', function (e) { setTimeout(function () { if (offs && !e.defaultPrevented) fn(); }, 0); }); },
      destroy: function () {
        if (!offs) return; var list = offs; offs = null; if (mine[key] === b) delete mine[key];
        list.reverse().forEach(function (fn) { fn(); }); if (back) back();
      }
    };
    mine[key] = b; return b;
  }
  /* destroy(root) undoes every helper used on root or anything inside it. */
  function destroy(root) {
    root = $(root); if (!root) return;
    [root].concat($$('*', root)).forEach(function (n) { var m = bins.get(n); if (m) Object.keys(m).forEach(function (k) { if (m[k]) m[k].destroy(); }); });
  }

  /* ── Form values. entry(host, bin, o, c) gives a custom control what a native one has:
     a submitted value, required, disabled, an error line and form reset.
     o: { name, required, disabled, emptyMessage, validate(value) }, and name, required and
        disabled may also be written on the element as data-name, data-required, data-disabled.
     c: { read() -> value, form() -> string | string[] | { suffix: string }, restore(), focus() -> element,
          target() -> element to outline, controls() -> elements to disable, message } */
  function entry(host, b, o, c) {
    var name = o.name || host.getAttribute('data-name'), need = o.required || host.hasAttribute('data-required'), off = !!(o.disabled || host.hasAttribute('data-disabled')), box = [], shown = false;
    function isOff() { return off || !!host.closest('fieldset:disabled'); }
    function write() {
      box.forEach(function (i) { i.remove(); }); box = []; if (!name) return;
      var v = c.form(), pairs = v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).map(function (k) { return [name + '_' + k, v[k]]; }) : [].concat(v == null ? '' : v).map(function (x) { return [name, x]; });
      pairs.forEach(function (p) { if (p[1] === '' || p[1] == null) return; var i = document.createElement('input'); i.type = 'hidden'; i.name = p[0]; i.value = p[1]; i.disabled = off; host.appendChild(i); box.push(i); });
    }
    function message(must) {
      if (isOff()) return '';
      var v = c.read(), none = v == null || v === '' || (Array.isArray(v) && !v.length);
      if (o.validate) { var m = o.validate(v); if (m) return m; }
      return (need || must) && none ? (o.emptyMessage || c.message || 'Please complete this field to continue.') : '';
    }
    function setError(m) { shown = !!m; return window.TEDxStage.groupError(host, c.focus(), m || ''); }
    function paint() {
      host.classList.toggle('is-disabled', off);
      if (off) host.setAttribute('aria-disabled', 'true'); else host.removeAttribute('aria-disabled');
      (c.controls ? c.controls() : [c.focus()]).forEach(function (n) {
        if ('disabled' in n) n.disabled = off;
        else { if (off) { n.setAttribute('aria-disabled', 'true'); n.setAttribute('tabindex', '-1'); } else { n.removeAttribute('aria-disabled'); if (n.getAttribute('role') !== 'radio') n.setAttribute('tabindex', '0'); } }
      });
      write();
    }
    var api = {
      host: host, required: function () { return !!need; }, disabled: isOff, message: message,
      /* The control calls changed() after a choice made by a person, and write() after set(). */
      changed: function (quiet) { write(); if (shown) setError(message()); if (!quiet) host.dispatchEvent(new Event('change', { bubbles: true })); },
      write: write, focus: c.focus, target: c.target || c.focus, setError: setError,
      /* Adds the shared methods to what the helper returns. */
      join: function (out) {
        out.el = host; out.validate = function () { var m = message(); setError(m); if (m) window.TEDxStage.shake((c.target || c.focus)()); return !m; };
        out.setError = setError; out.disable = function (on) { off = on !== false; if (off) setError(''); paint(); };
        out.reset = function () { c.restore(); write(); setError(''); }; out.destroy = b.destroy;
        b.onReset(host, out.reset); b.add(function () { delete host._txEntry; box.forEach(function (i) { i.remove(); }); });
        host._txEntry = api; if (off) paint(); else write(); return out;
      }
    };
    return api;
  }

  /* reveal(root): elements with data-tx-reveal="rise|focus|wipe|down|brighten" get .is-in
     when 15% visible. Set style="--i:N" for a stagger. once=false replays on re-entry. */
  function reveal(root, opts) {
    opts = opts || {}; revealed = true;
    var els = $$('[data-tx-reveal], .tx-words', root);
    function out(fn) { fn.destroy = fn; return fn; }
    if (reduced() || !('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('is-in'); }); return out(function () {}); }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); if (opts.once !== false) io.unobserve(en.target); }
        else if (opts.once === false) en.target.classList.remove('is-in');
      });
    }, { threshold: opts.threshold || 0.15, rootMargin: opts.rootMargin || '0px 0px -5% 0px' });
    els.forEach(function (e) { io.observe(e); });
    return out(function () { io.disconnect(); });
  }

  /* words(el): splits a heading into word spans that rise one by one (75ms stagger). */
  function words(el) {
    el = $(el); if (!el || el.dataset.txSplit) return el;
    var text = el.textContent.trim().split(/\s+/);
    el.setAttribute('aria-label', el.textContent.trim());
    el.textContent = '';
    text.forEach(function (w, i) {
      var o = document.createElement('span'); o.className = 'tx-w'; o.setAttribute('aria-hidden', 'true');
      var s = document.createElement('span'); s.textContent = w; o.style.setProperty('--i', i);
      s.style.setProperty('--i', i); o.appendChild(s); el.appendChild(o);
      if (i < text.length - 1) el.appendChild(document.createTextNode(' '));
    });
    el.classList.add('tx-words'); el.dataset.txSplit = '1';
    return el;
  }

  /* rollDigits(el, value, pad): each digit rolls to its new value, and the whole number is read out as one. */
  function rollDigits(el, value, pad) {
    el = $(el); var s = String(value); while (s.length < (pad || 1)) s = '0' + s;
    if (el.children.length !== s.length) {
      el.innerHTML = '';
      for (var i = 0; i < s.length; i++) {
        var dg = document.createElement('span'); dg.className = 'tx-dg'; dg.setAttribute('aria-hidden', 'true');
        var col = document.createElement('span');
        for (var n = 0; n < 10; n++) { var bb = document.createElement('b'); bb.textContent = n; col.appendChild(bb); }
        dg.appendChild(col); el.appendChild(dg);
      }
    }
    el.setAttribute('role', 'img'); el.setAttribute('aria-label', s);
    var cols = el.querySelectorAll('.tx-dg > span');
    for (var j = 0; j < s.length; j++) cols[j].style.transform = 'translateY(-' + s[j] + 'em)';
  }
  /* timeLeft(iso) -> { d, h, m, s }: whole units left, rounded down. Use it for a "days to go" label too,
     so that every figure on the page agrees. */
  function timeLeft(iso) { var x = Math.max(0, Math.floor((new Date(iso) - Date.now()) / 1000)); return { d: Math.floor(x / 86400), h: Math.floor(x / 3600) % 24, m: Math.floor(x / 60) % 60, s: x % 60 }; }

  /* countdown(el, iso, {roll, onEnd}): fills [data-d],[data-h],[data-m],[data-s] (plain text or rolling
     digits) with whole days, hours, minutes and seconds left. Every countdown rounds down, so two on
     one page always agree. At zero it stops, sets data-ended and calls onEnd. */
  function countdown(root, iso, o) {
    root = $(root); o = o || {}; var b = bin(root, 'countdown');
    var end = new Date(iso || '2027-04-17T13:00:00+08:00').getTime(), first = true, timer = null;
    function parts() { var ms = Math.max(0, end - Date.now()); return { d: Math.floor(ms / 864e5), h: Math.floor(ms / 36e5) % 24, m: Math.floor(ms / 6e4) % 60, s: Math.floor(ms / 1e3) % 60 }; }
    function put(k, v, pad) {
      var el = root.querySelector('[data-' + k + ']'); if (!el) return;
      if (el.classList.contains('tx-roll__num')) rollDigits(el, v, pad); else { var t = String(v); while (t.length < pad) t = '0' + t; el.textContent = t; }
    }
    function tick() {
      var p = parts();
      if (first && o.roll !== false && !reduced()) { first = false; put('d', 0, 1); put('h', 0, 2); put('m', 0, 2); put('s', 0, 2); requestAnimationFrame(function () { requestAnimationFrame(tick); }); return; }
      put('d', p.d, 1); put('h', p.h, 2); put('m', p.m, 2); put('s', p.s, 2);
      if (Date.now() >= end && !root.hasAttribute('data-ended')) { clearInterval(timer); root.setAttribute('data-ended', ''); if (o.onEnd) o.onEnd(root); }
    }
    root.removeAttribute('data-ended');
    timer = setInterval(function () { if (!document.hidden) tick(); }, 1000); tick();
    b.add(function () { clearInterval(timer); });
    return { stop: b.destroy, destroy: b.destroy };
  }

  /* tabs(root): segmented tabs with a sliding pill, or underline tabs. Arrow/Home/End keys. */
  function tabs(root, onChange) {
    root = $(root); var b = bin(root, 'tabs'), list = $$('[role="tab"]', root), pill = root.querySelector('.tx-tabs__pill'), placed = false;
    function cur() { return list.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0]; }
    function select(t, focus) {
      list.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1;
        var p = x.getAttribute('aria-controls') && document.getElementById(x.getAttribute('aria-controls')); if (p) { p.hidden = !on; if (on) { p.classList.remove('tx-panel'); void p.offsetWidth; p.classList.add('tx-panel'); } } });
      if (pill) { if (!placed) pill.style.transition = 'none'; pill.style.width = t.offsetWidth + 'px'; pill.style.transform = 'translateX(' + t.offsetLeft + 'px)'; if (!placed) { void pill.offsetWidth; pill.style.transition = ''; placed = true; } }
      if (focus) t.focus(); if (onChange) onChange(t);
    }
    list.forEach(function (t, i) {
      b.on(t, 'click', function () { select(t); });
      b.on(t, 'keydown', function (e) {
        var k = e.key, n = k === 'ArrowRight' ? i + 1 : k === 'ArrowLeft' ? i - 1 : k === 'Home' ? 0 : k === 'End' ? list.length - 1 : null;
        if (n === null) return; e.preventDefault(); select(list[(n + list.length) % list.length], true);
      });
    });
    select(cur() || list[0]);
    b.on(window, 'resize', function () { var c = cur(); if (c && pill) { pill.style.width = c.offsetWidth + 'px'; pill.style.transform = 'translateX(' + c.offsetLeft + 'px)'; } });
    return { select: function (i) { select(typeof i === 'number' ? list[i] : $(i)); }, index: function () { return list.indexOf(cur()); }, destroy: b.destroy };
  }

  /* accordion(root, {single}): toggles aria-expanded; closed bodies are inert. */
  function accordion(root, o) {
    root = $(root); o = o || {};
    var bn = bin(root, 'accordion'), btns = $$('.tx-acc__btn', root);
    function set(b, open) { b.setAttribute('aria-expanded', open); var body = b.nextElementSibling; if (body) { if (open) body.removeAttribute('inert'); else body.setAttribute('inert', ''); } }
    btns.forEach(function (b) {
      set(b, b.getAttribute('aria-expanded') === 'true');
      bn.on(b, 'click', function () { var open = b.getAttribute('aria-expanded') !== 'true'; if (o.single && open) btns.forEach(function (x) { if (x !== b) set(x, false); }); set(b, open); });
    });
    return { open: function (i) { set(btns[i], true); }, close: function (i) { set(btns[i], false); }, destroy: bn.destroy };
  }

  /* A busy button keeps the keyboard focus, so it is marked aria-disabled and its clicks are stopped here. */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.tx-btn[data-state="pending"], .tx-btn[data-state="done"]');
    if (b) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  /* morph(button, promise, {doneLabel, hold}): pending collapses the pill to a circle with a
     spinner; success springs back out to a green "tick + label"; failure nudges. */
  function morph(btn, work, o) {
    btn = $(btn); o = o || {};
    if (!btn.querySelector('.tx-btn__label')) {
      btn.innerHTML = '<span class="tx-btn__label">' + btn.innerHTML + '</span><span class="tx-btn__spin" aria-hidden="true"><i></i></span><span class="tx-btn__done" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span></span></span>';
    }
    var w = btn.offsetWidth, h = btn.offsetHeight;
    btn.style.width = w + 'px'; void btn.offsetWidth;
    btn.dataset.state = 'pending'; btn.setAttribute('aria-busy', 'true'); btn.setAttribute('aria-disabled', 'true');
    if (!btn.classList.contains('tx-btn--block')) btn.style.width = h + 'px';
    return Promise.resolve(work).then(function () {
      var done = btn.querySelector('.tx-btn__done span'); done.textContent = o.doneLabel || 'Done';
      btn.style.width = ''; var natural = Math.max(w, done.offsetWidth + 64);
      btn.style.width = natural + 'px'; btn.dataset.state = 'done'; btn.removeAttribute('aria-busy');
      var live = document.getElementById('tx-live') || (function () { var d = document.createElement('div'); d.id = 'tx-live'; d.className = 'tx-sr'; d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); return d; })();
      live.textContent = o.doneLabel || 'Done';
      return new Promise(function (r) { setTimeout(function () { btn.style.width = w + 'px'; delete btn.dataset.state; btn.removeAttribute('aria-disabled'); setTimeout(function () { btn.style.width = ''; }, 500); r(); }, o.hold || 1400); });
    }, function (err) {
      btn.style.width = w + 'px'; btn.dataset.state = 'error'; btn.removeAttribute('aria-busy'); btn.removeAttribute('aria-disabled');
      setTimeout(function () { delete btn.dataset.state; btn.style.width = ''; }, 260); throw err;
    });
  }
  function nudge(el) { el = $(el); el.classList.remove('tx-nudge'); void el.offsetWidth; el.classList.add('tx-nudge'); }

  /* celebrate(fromEl, {count, into}): red, white and grey confetti from an element. Skipped under reduced motion.
     Give `into` (a positioned panel) to keep it inside that panel and behind its content, so that it never crosses the logo. */
  function celebrate(from, o) {
    o = o || {}; if (reduced()) return;
    var light = document.documentElement.getAttribute('data-theme') === 'light';
    var pal = light ? ['#eb0028', '#eb0028', '#eb0028', '#111111', '#5f605c', '#b8b9b4'] : ['#eb0028', '#eb0028', '#eb0028', '#ffffff', '#d8dad3', '#8a8b86'];
    var c = document.createElement('canvas'); c.className = 'tx-confetti'; var box = o.into && $(o.into); if (box) { c.classList.add('tx-confetti--in'); box.prepend(c); } else document.body.appendChild(c);
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = box ? box.clientWidth : innerWidth, H = box ? box.clientHeight : innerHeight; c.width = W * dpr; c.height = H * dpr;
    var ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    var r = (from ? $(from).getBoundingClientRect() : { left: W / 2, top: H / 2, width: 0, height: 0 }), ox = r.left + r.width / 2, oy = r.top + r.height / 2;
    if (box) { var br = box.getBoundingClientRect(); ox -= br.left; oy -= br.top; }
    var N = Math.min(160, o.count || 56), spread = (o.spread || 75) * Math.PI / 180, P = [];
    for (var i = 0; i < N; i++) { var ang = -Math.PI / 2 + (Math.random() - 0.5) * spread * 2, sp = 520 + Math.random() * 520; P.push({ x: ox, y: oy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, s: 6 + Math.random() * 5, r: Math.random() * 6, vr: (Math.random() - 0.5) * 14, round: Math.random() < 0.25, c: pal[(Math.random() * pal.length) | 0] }); }
    var last = performance.now(), t0 = last;
    function step(now) {
      var dt = Math.min(1 / 30, (now - last) / 1000); last = now; ctx.clearRect(0, 0, W, H);
      P.forEach(function (p) { p.vy += 1400 * dt; p.vx -= p.vx * 2.2 * dt; p.vy -= p.vy * 2.2 * dt * 0.4; p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.globalAlpha = Math.max(0, 1 - (now - t0) / 2600);
        if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.s / 2, 0, 6.283); ctx.fill(); } else ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
      if (now - t0 < 2600) requestAnimationFrame(step); else c.remove();
    }
    requestAnimationFrame(step);
    if (navigator.vibrate && matchMedia('(pointer: coarse)').matches) navigator.vibrate(12);
  }

  /* drawArt(svg): stage line drawings draw themselves in when a third is visible. */
  function drawArt(svg) {
    svg = $(svg); if (reduced() || !('IntersectionObserver' in window)) { svg.classList.remove('is-pre'); return { replay: function () {}, destroy: function () {} }; }
    var b = bin(svg, 'drawArt');
    svg.classList.add('is-pre');
    var done = false, io = new IntersectionObserver(function (e) { if (e[0].isIntersecting && !done) { done = true; requestAnimationFrame(function () { svg.classList.remove('is-pre'); }); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(svg); setTimeout(function () { if (!done) { svg.classList.remove('is-pre'); io.disconnect(); } }, 1200);
    b.add(function () { io.disconnect(); svg.classList.remove('is-pre'); });
    return { destroy: b.destroy, replay: function () { svg.classList.add('is-pre'); void svg.getBoundingClientRect(); requestAnimationFrame(function () { requestAnimationFrame(function () { svg.classList.remove('is-pre'); }); }); } };
  }

  /* spring(from, to, onFrame, {k, c}): a tiny rAF spring (default stiffness 520, damping 34).
     Snaps to the target under reduced motion. Returns a stop function. */
  function spring(x, to, onFrame, o) {
    o = o || {}; var k = o.k || 520, c = o.c || 34, v = 0, last = performance.now(), id;
    if (reduced()) { onFrame(to); return function () {}; }
    function f(now) {
      var dt = Math.min(1 / 30, (now - last) / 1000); last = now;
      for (var i = 0; i < 4; i++) { var h = dt / 4, a = -k * (x - to) - c * v; v += a * h; x += v * h; }
      onFrame(x);
      if (Math.abs(x - to) < 5e-4 && Math.abs(v) < 5e-3) { onFrame(to); return; }
      id = requestAnimationFrame(f);
    }
    id = requestAnimationFrame(f); return function () { cancelAnimationFrame(id); };
  }

  window.TEDxStage = { version: '4.1.0', reduced: reduced, onReduced: onReduced, reveal: reveal, words: words,
    countdown: countdown, rollDigits: rollDigits, tabs: tabs, accordion: accordion, morph: morph, nudge: nudge, celebrate: celebrate, drawArt: drawArt, spring: spring,
    timeLeft: timeLeft, destroy: destroy, bin: bin, entry: entry };
})();
/* registrationStatus(el, {opens, closes, left, few, waitlist, state, onChange})
   themeStatement(el)                       the theme in type that fills the screen
   agendaFilter(filter, list)               the programme, one session at a time
   eventPhase(el, {opens, ends, onChange})  before, during and after the event
   showMore(list, button, {step, load})     more speakers or talks, a few at a time
   search(el, {items, onSelect, empty})     speakers and talks as someone types
   privacyChoice(el, {id, onAccept, onDecline})   consent, asked once
   printTicket(ticket)                      prints the ticket on a page of its own */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function $$(q, r) { return Array.prototype.slice.call(r.querySelectorAll(q)); }
  function say(text) {
    var d = document.getElementById('tx-live');
    if (!d) { d = document.createElement('div'); d.id = 'tx-live'; d.className = 'tx-sr'; d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); }
    d.textContent = ''; setTimeout(function () { d.textContent = text; }, 40);
  }
  function time(x) { return x == null ? null : new Date(x).getTime(); }
  function replay(el, name) { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); }

  /* The state follows from the dates and the seats, so the page never contradicts the server. */
  function registrationStatus(el, o) {
    el = $(el); o = Object.assign({ few: 10 }, o); var bin = S.bin(el, 'registrationStatus'), now = null, was = el.getAttribute('data-state');
    function decide() {
      if (o.state) return o.state; var t = Date.now();
      if (o.opens && t < time(o.opens)) return 'soon'; if (o.closes && t >= time(o.closes)) return 'closed';
      if (o.left != null && o.left <= 0) return o.waitlist === false ? 'closed' : 'waitlist';
      return o.left != null && o.left <= o.few ? 'few' : 'open';
    }
    function paint() {
      if (o.left != null) $$('[data-left]', el).forEach(function (n) { n.textContent = Math.max(0, o.left) + (o.left === 1 ? ' seat' : ' seats'); });
      var s = decide(); if (s === now) return; var first = now === null; now = s; el.setAttribute('data-state', s);
      if (!first) { replay(el, 'is-changed'); var h = el.querySelector('[data-when="' + s + '"] h3'); if (h) say(h.textContent); if (o.onChange) o.onChange(s); }
    }
    var timer = setInterval(paint, 1000); bin.add(function () { clearInterval(timer); el.classList.remove('is-changed'); if (was) el.setAttribute('data-state', was); else el.removeAttribute('data-state'); }); paint();
    return { get state() { return now; }, update: function (n) { Object.assign(o, n); paint(); }, destroy: bin.destroy };
  }

  /* Without the helper the type is already large. With it, the longest line reaches the edge. */
  function themeStatement(el) {
    el = $(el); var bin = S.bin(el, 'themeStatement'), type = el.querySelector('.tx-theme__type'), lines = $$('.tx-theme__line', el), ro, io;
    lines.forEach(function (l, i) { l.style.setProperty('--i', i); }); el.style.setProperty('--n', lines.length);
    function fit() {
      var cs = getComputedStyle(el), w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); if (w <= 0) return;
      var others = $$('p', el).reduce(function (a, p) { return a + p.offsetHeight + parseFloat(cs.rowGap || 0); }, 0), h = Math.max(window.innerHeight, 320) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - others;
      el.classList.add('is-fit'); type.style.fontSize = '100px';
      var widest = Math.max.apply(null, lines.map(function (l) { return l.getBoundingClientRect().width; }));
      var size = Math.min(100 * w / widest, h / (lines.length * 0.96)); if (size < 32) { el.classList.remove('is-fit'); size = 32; }
      type.style.fontSize = Math.floor(size) + 'px';
    }
    fit(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (type.isConnected) fit(); });
    if (window.ResizeObserver) { var width = 0; ro = new ResizeObserver(function () { if (el.clientWidth !== width) { width = el.clientWidth; fit(); } }); ro.observe(el); }
    function show() { el.classList.add('is-in'); }
    if (!S.reduced() && window.IntersectionObserver) { el.classList.add('is-ready'); io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { requestAnimationFrame(show); io.disconnect(); } }, { threshold: 0.2 }); io.observe(el); }
    bin.add(function () { if (ro) ro.disconnect(); if (io) io.disconnect(); el.classList.remove('is-fit', 'is-ready', 'is-in'); type.style.fontSize = ''; });
    return { fit: fit, replay: function () { if (S.reduced()) return; el.classList.add('is-ready'); el.classList.remove('is-in'); void el.offsetWidth; requestAnimationFrame(show); }, destroy: bin.destroy };
  }

  function agendaFilter(bar, list) {
    bar = $(bar); list = $(list); var bin = S.bin(bar, 'agendaFilter'), btns = $$('button', bar), rows = $$('li', list);
    function show(key, person) {
      var n = 0; btns.forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-show') || '') === key)); });
      rows.forEach(function (r) { r.hidden = !!key && r.getAttribute('data-session') !== key; r.classList.toggle('is-first', !r.hidden && n === 0); if (!r.hidden) n++; });
      if (person) say(n + (n === 1 ? ' item is' : ' items are') + ' shown.');
    }
    btns.forEach(function (b) { bin.on(b, 'click', function () { show(b.getAttribute('data-show') || '', true); }); });
    bin.add(function () { rows.forEach(function (r) { r.hidden = false; r.classList.remove('is-first'); }); }); show('');
    return { show: function (k) { show(k || ''); }, destroy: bin.destroy };
  }

  function eventPhase(el, o) {
    el = $(el); o = o || {}; var bin = S.bin(el, 'eventPhase'), now = null, fixed = null;
    function paint() {
      var t = Date.now(), p = fixed || (t < time(o.opens) ? 'before' : t < time(o.ends) ? 'during' : 'after'); if (p === now) return;
      var first = now === null; now = p; el.setAttribute('data-now', p); if (!first) { replay(el, 'is-changed'); if (o.onChange) o.onChange(p); }
    }
    if (!o.opens || !o.ends) throw new Error('eventPhase: please pass the time the doors open and the time the event ends.');
    var timer = setInterval(paint, 1000); bin.add(function () { clearInterval(timer); el.classList.remove('is-changed'); el.removeAttribute('data-now'); }); paint();
    return { get phase() { return now; }, preview: function (p) { fixed = p || null; paint(); }, destroy: bin.destroy };
  }

  /* Items already on the page are revealed. With load(count), which returns a promise of new
     elements, they are fetched instead, and an empty or short answer ends the list. */
  function showMore(list, btn, o) {
    list = $(list); btn = $(btn); o = Object.assign({ step: 6 }, o); var bin = S.bin(btn, 'showMore'), note = o.note ? $(o.note) : null, busy = false, noun = o.noun || 'items';
    function kids() { return Array.prototype.slice.call(list.children); }
    function hidden() { return kids().filter(function (k) { return k.hidden; }); }
    function total() { return o.total || (o.load ? null : kids().length); }
    function paint(end) {
      var shown = kids().length - hidden().length, all = total(); if (note) note.textContent = end ? 'All ' + shown + ' ' + noun + ' are shown.' : all ? shown + ' of ' + all + ' ' + noun + ' are shown.' : '';
      btn.hidden = !!end;
    }
    function reveal(items, end) {
      items.forEach(function (n, i) { n.hidden = false; n.style.setProperty('--i', i); replay(n, 'is-more'); });
      var f = items[0] && (items[0].matches('a[href], button') ? items[0] : items[0].querySelector('a[href], button'));
      if (items[0]) { if (!f) { f = items[0]; f.tabIndex = -1; } f.focus({ preventScroll: true }); }
      paint(end); say(items.length + ' more ' + noun + ' are shown.');
    }
    function fail() { if (note) note.textContent = 'The next ' + noun + ' could not be loaded. Please try again.'; }
    function more() {
      if (busy) return; var next = hidden();
      if (next.length || !o.load) { var last = next.length <= o.step; reveal(next.slice(0, o.step), last && !o.load); return; }
      busy = true; btn.setAttribute('aria-busy', 'true');
      Promise.resolve().then(function () { return o.load(kids().length); }).then(function (items) { items = items || []; items.forEach(function (n) { list.appendChild(n); }); reveal(items, items.length < o.step || (o.total && kids().length >= o.total)); }, fail).then(function () { busy = false; btn.removeAttribute('aria-busy'); });
    }
    var before = kids().filter(function (k) { return k.hidden; });
    if (!o.load) kids().forEach(function (k, i) { k.hidden = i >= (o.start || o.step); });
    bin.on(btn, 'click', more); bin.add(function () { btn.hidden = false; kids().forEach(function (k) { k.hidden = before.indexOf(k) > -1; k.classList.remove('is-more'); }); });
    paint(!o.load && !hidden().length);
    return { more: more, destroy: bin.destroy };
  }

  /* Accents are ignored, so "Pena" also finds "Peña". Every word must appear somewhere in the entry. */
  function plain(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function marked(text, words) {
    var out = document.createDocumentFragment(), chars = Array.from(String(text)), flat = '', at = [];
    chars.forEach(function (c, i) { plain(c).split('').forEach(function (x) { flat += x; at.push(i); }); });
    var hit = []; words.forEach(function (w) { var i = -1; while ((i = flat.indexOf(w, i + 1)) > -1) for (var j = i; j < i + w.length; j++) hit[at[j]] = true; });
    for (var i = 0; i < chars.length;) { var on = !!hit[i], s = ''; while (i < chars.length && !!hit[i] === on) s += chars[i++]; var n = on ? document.createElement('mark') : null; if (n) { n.textContent = s; out.appendChild(n); } else out.appendChild(document.createTextNode(s)); }
    return out;
  }
  function search(el, o) {
    el = $(el); o = o || {}; var bin = S.bin(el, 'search'), input = el.querySelector('input'), clear = el.querySelector('.tx-search__clear'), count = el.querySelector('.tx-search__count'), out = el.querySelector('.tx-search__out'), items = o.items || [], timer, start = count.textContent;
    function links() { return $$('a', out); }
    function paint() {
      var q = plain(input.value).trim(), words = q ? q.split(/\s+/) : []; clear.hidden = !input.value; out.textContent = '';
      if (!words.length) { count.textContent = start; return; }
      var found = items.filter(function (x) { var t = plain([x.title, x.note, x.group].concat(x.words || []).join(' ')); return words.every(function (w) { return t.indexOf(w) > -1; }); }), groups = [];
      found.forEach(function (x) { var g = groups.filter(function (y) { return y.name === (x.group || ''); })[0]; if (!g) groups.push(g = { name: x.group || '', list: [] }); g.list.push(x); });
      groups.forEach(function (g) {
        if (g.name) { var h = document.createElement('h3'); h.textContent = g.name; out.appendChild(h); }
        var ul = document.createElement('ul'); g.list.forEach(function (x) {
          var li = document.createElement('li'), a = document.createElement('a'), b = document.createElement('b'), s = document.createElement('span'); a.href = x.href || '#';
          b.appendChild(marked(x.title, words)); a.appendChild(b); if (x.note) { s.appendChild(marked(x.note, words)); a.appendChild(s); }
          a.onclick = function (e) { if (o.onSelect && o.onSelect(x) === false) e.preventDefault(); }; li.appendChild(a); ul.appendChild(li);
        }); out.appendChild(ul);
      });
      count.textContent = found.length ? found.length + (found.length === 1 ? ' result' : ' results') + ' for "' + input.value.trim() + '"' : (o.empty || 'Nothing matches "{q}". Please check the spelling or try a shorter word.').replace('{q}', input.value.trim());
    }
    count.setAttribute('role', 'status');
    bin.on(input, 'input', function () { clear.hidden = !input.value; clearTimeout(timer); timer = setTimeout(paint, 120); });
    bin.on(clear, 'click', function () { input.value = ''; paint(); input.focus(); });
    bin.on(el, 'keydown', function (e) {
      var l = links(), i = l.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && l.length) { e.preventDefault(); l[Math.min(i + 1, l.length - 1)].focus(); }
      else if (e.key === 'ArrowUp' && i > -1) { e.preventDefault(); (i ? l[i - 1] : input).focus(); }
      else if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; paint(); input.focus(); }
    });
    if (input.form) bin.on(input.form, 'submit', function (e) { e.preventDefault(); clearTimeout(timer); paint(); });
    bin.add(function () { clearTimeout(timer); out.textContent = ''; count.textContent = start; }); paint();
    return { set: function (list) { items = list; paint(); }, find: function (q) { input.value = q; paint(); }, destroy: bin.destroy };
  }

  /* Tracking must wait for onAccept. Change the id when the purpose changes, so that people are asked again. */
  function privacyChoice(el, o) {
    el = $(el); o = o || {}; var bin = S.bin(el, 'privacyChoice'), key = 'tx-privacy-' + (o.id || 'choice'), value = null, from = null;
    try { value = localStorage.getItem(key); } catch (e) { /* private browsing: the question returns on the next visit */ }
    function tell(v) { if (v === 'yes') { if (o.onAccept) o.onAccept(); } else if (o.onDecline) o.onDecline(); }
    function choose(v) { value = v; try { localStorage.setItem(key, v); } catch (e) { /* see above */ } var inside = el.contains(document.activeElement); el.hidden = true; if (inside && from && from.isConnected) from.focus(); tell(v); say('Your choice has been saved.'); }
    bin.on(el, 'click', function (e) { var b = e.target.closest('[data-choice]'); if (b) choose(b.getAttribute('data-choice')); });
    el.hidden = value === 'yes' || value === 'no'; if (el.hidden) tell(value);
    return { get value() { return value; }, open: function () { from = document.activeElement; el.hidden = false; var b = el.querySelector('[data-choice]'); if (b) b.focus(); }, destroy: bin.destroy };
  }

  /* A copy is printed by itself, in black on white, and removed when the print window closes. */
  function printTicket(t) {
    t = $(t); var page = document.createElement('div'), root = document.documentElement; page.className = 'tx-printout'; page.setAttribute('aria-hidden', 'true');
    var copy = t.cloneNode(true); copy.classList.remove('is-new'); copy.removeAttribute('id'); page.appendChild(copy); document.body.appendChild(page); root.classList.add('tx-printing');
    function done() { window.removeEventListener('afterprint', done); root.classList.remove('tx-printing'); page.remove(); }
    window.addEventListener('afterprint', done); window.print();
  }

  Object.assign(S, { registrationStatus: registrationStatus, themeStatement: themeStatement, agendaFilter: agendaFilter, eventPhase: eventPhase, showMore: showMore, search: search, privacyChoice: privacyChoice, printTicket: printTicket });
})();

/* loader(el, { label, short }): the loading logo. The whole logo stays still while the voice line moves below it.
   Returns { replay(), progress(0 to 1), done(), destroy() }. Call progress() only with a real figure.
   boot(host, { mode: 'full' | 'short', logo }): the title sequence, which plays once. */
(function () {
  var S = window.TEDxStage;
  /* The logo file sits next to stage.js (see Get started), so resolve it from this script's own URL. */
  var me = document.currentScript && document.currentScript.src;
  var LOGO_SRC = me ? new URL('tedx-logo-on-dark.png', me).href : 'tedx-logo-on-dark.png';
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function picture(src) { return '<img alt="" width="2087" height="322" draggable="false" src="' + src + '">'; }
  /* The heights follow the rhythm of a sentence, so they are the same each time. */
  function voice(n) {
    var h = '';
    for (var i = 0; i < n; i++) {
      var x = i / (n - 1), v = 0.2 + 0.8 * Math.abs(Math.sin(i * 0.83 + 0.6) * Math.cos(i * 0.31)) * (0.6 + 0.4 * Math.sin(Math.PI * x));
      h += '<i style="--i:' + i + ';--c:' + Math.round(Math.abs(i - (n - 1) / 2)) + ';--h:' + Math.min(1, v * 1.15).toFixed(2) + '"></i>';
    }
    return '<span class="tx-voice" aria-hidden="true">' + h + '</span>';
  }
  function shown(img, fn) { if (img && img.decode) img.decode().then(fn, fn); else fn(); }

  function loader(el, o) {
    el = $(el); o = o || {};
    var said = o.label || 'Loading';
    if (!el.querySelector('.tx-loader__set')) {
      var own = el.querySelector('.tx-logo'), n = el.classList.contains('tx-loader--sm') ? 31 : el.classList.contains('tx-loader--lg') ? 61 : 45;
      el.innerHTML = '<span class="tx-loader__set"><span class="tx-loader__mark" aria-hidden="true">' + (own ? '' : picture(LOGO_SRC)) + '</span>' + voice(n) + (o.label === false ? '' : '<span class="tx-loader__label"></span>') + '</span>';
      if (own) el.querySelector('.tx-loader__mark').appendChild(own);
    }
    var lab = el.querySelector('.tx-loader__label'), ticks = [].slice.call(el.querySelectorAll('.tx-voice i')), leaving;
    if (lab) lab.textContent = said;
    el.classList.add('tx-loader'); if (o.short) el.classList.add('tx-loader--short');
    el.setAttribute('role', 'status'); el.setAttribute('aria-label', said);
    function replay() { el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on'); }
    function progress(p) {
      p = Math.max(0, Math.min(1, +p || 0)); var pct = Math.round(p * 100);
      el.setAttribute('role', 'progressbar'); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', 100); el.setAttribute('aria-valuenow', pct);
      ticks.forEach(function (t, i) { t.classList.toggle('is-past', i < Math.round(p * ticks.length)); });
      if (lab) lab.textContent = said + ', ' + pct + '%';
    }
    function done() {
      if (leaving) return leaving;
      el.dataset.leaving = ''; el.removeAttribute('role');
      if (S.reduced() || !el.animate) { el.remove(); return (leaving = Promise.resolve()); }
      /* The voice comes to rest, and only then does the loader give way to the content. */
      ticks.forEach(function (t) { t.animate([{ transform: getComputedStyle(t).transform }, { transform: 'scaleY(0.07)' }], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }); });
      return (leaving = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 180, easing: 'ease-out', fill: 'forwards' }).finished.then(function () { el.remove(); }));
    }
    shown(el.querySelector('img'), replay);
    var bin = S.bin(el, 'loader'); bin.add(function () { el.classList.remove('is-on'); el.textContent = ''; });
    return { replay: replay, progress: progress, done: done, destroy: bin.destroy };
  }

  function boot(host, o) {
    host = $(host); o = o || {};
    var b = S.bin(host, 'boot', true);
    host.classList.add('tx-boot'); host.classList.toggle('tx-boot--short', o.mode === 'short');
    host.innerHTML = '<div class="tx-boot__in"><span class="tx-boot__mark" role="img" aria-label="TEDxAteneodeManilaU, x = independently organized TED event">' + picture(o.logo || LOGO_SRC) + '</span>' + voice(61) + '</div>';
    function go() { host.classList.remove('is-on'); void host.offsetWidth; host.classList.add('is-on'); }
    shown(host.querySelector('img'), go);
    b.on(document, 'visibilitychange', function () { host.classList.toggle('is-paused', document.hidden); });
    return { replay: go, destroy: b.destroy };
  }
  S.loader = loader; S.boot = boot;
})();

/* pageBar(host): the loading line across the top. Returns { start(), done() }.
   skeleton(el, { delay, min }): holds a skeleton back for 300ms so quick loads never flash,
   keeps it for at least 500ms once shown, then done(content) swaps the real content in. */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }

  function pageBar(host) {
    host = $(host);
    var bar = document.createElement('div'), timer = 0;
    bar.className = 'tx-pagebar' + (host ? ' tx-pagebar--in' : '');
    bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'Loading the page');
    bar.innerHTML = '<i></i>'; bar.hidden = true; (host || document.body).appendChild(bar);
    return {
      destroy: function () { clearTimeout(timer); bar.remove(); },
      start: function () {
        clearTimeout(timer); bar.hidden = false; bar.removeAttribute('data-state');
        void bar.offsetWidth; bar.dataset.state = 'run';
      },
      done: function () {
        if (bar.dataset.state !== 'run') return;
        bar.dataset.state = 'done'; timer = setTimeout(function () { bar.hidden = true; bar.removeAttribute('data-state'); }, 520);
      }
    };
  }

  function skeleton(el, o) {
    el = $(el); o = o || {};
    var delay = o.delay == null ? 300 : o.delay, min = o.min == null ? 500 : o.min, shown = 0, finished;
    if (!el.hasAttribute('role')) el.setAttribute('role', 'status');
    if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', o.label || 'Loading');
    function show() { shown = performance.now(); el.removeAttribute('data-wait'); }
    if (delay > 0) el.setAttribute('data-wait', ''); else show();
    var t = delay > 0 ? setTimeout(show, delay) : 0;
    return {
      destroy: function () { clearTimeout(t); el.removeAttribute('data-wait'); },
      done: function (content) {
        if (finished) return finished;
        clearTimeout(t); content = $(content);
        var left = shown ? Math.max(0, min - (performance.now() - shown)) : 0;
        return (finished = new Promise(function (ok) {
          setTimeout(function () {
            el.hidden = true; el.style.display = 'none';
            if (content) { content.hidden = false; if (shown) content.classList.add('tx-skel-in'); }
            ok(content);
          }, left);
        }));
      }
    };
  }
  Object.assign(S, { pageBar: pageBar, skeleton: skeleton });
})();

/* Overlays and feedback: toaster, dialog, sheet, popover, tooltip, menu, progress, steps.
   Adds to window.TEDxStage. Every helper respects prefers-reduced-motion. */
(function () {
  var S = window.TEDxStage;
  var canPop = typeof HTMLElement !== 'undefined' && HTMLElement.prototype.hasOwnProperty('popover');
  function $(sel, root) { return typeof sel === 'string' ? (root || document).querySelector(sel) : sel; }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function reduced() { return S.reduced(); }
  function svg(inner, sw) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' + (sw || 2.2) + '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>'; }
  var ICON = {
    success: svg('<circle cx="12" cy="12" r="9"/><path class="tx-ts__draw" d="M8 12.5l2.7 2.7L16 9.6"/>'),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.7v.1"/>'),
    warn: svg('<path d="M10.3 4.2 2.9 17.1A2 2 0 0 0 4.6 20h14.8a2 2 0 0 0 1.7-2.9L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4M12 16.8v.1"/>'),
    error: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.3v.2"/>'),
    close: svg('<path d="M6 6l12 12M18 6 6 18"/>')
  };
  var WORD = { success: 'Done', info: 'Information', warn: 'Check this', error: 'Not completed', loading: 'In progress' };
  function live(text, assertive) {
    var id = assertive ? 'tx-live-alert' : 'tx-live', d = document.getElementById(id);
    if (!d) { d = document.createElement('div'); d.id = id; d.className = 'tx-sr'; d.setAttribute('aria-live', assertive ? 'assertive' : 'polite'); document.body.appendChild(d); }
    d.textContent = ''; setTimeout(function () { d.textContent = text; }, 40);
  }

  /* ── Toaster ─────────────────────────────────────────────────────── */
  var T = { host: null, list: null, items: [], expanded: false, hover: false, focus: false, GAP: 10, PEEK: 12, MAX: 3 };
  function host() {
    if (T.host && T.host.isConnected) return T.host;
    var h = document.createElement('section'); h.className = 'tx-toasts'; h.setAttribute('aria-label', 'Notifications');
    var l = document.createElement('ol'); l.className = 'tx-toasts__list'; h.appendChild(l);
    if (canPop) h.setAttribute('popover', 'manual');
    document.body.appendChild(h);
    T.host = h; T.list = l;
    function upd() { var on = T.hover || T.focus; if (on !== T.expanded) { T.expanded = on; layout(); T.items.forEach(function (t) { on ? pause(t) : resume(t); }); } }
    l.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { T.hover = true; upd(); } });
    l.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { T.hover = false; upd(); } });
    l.addEventListener('focusin', function () { T.focus = true; upd(); });
    l.addEventListener('focusout', function (e) { if (!l.contains(e.relatedTarget)) { T.focus = false; upd(); } });
    document.addEventListener('visibilitychange', function () { T.items.forEach(function (t) { document.hidden ? pause(t) : (!T.expanded && resume(t)); }); });
    return h;
  }
  function raise() { if (!canPop) return; try { if (T.host.matches(':popover-open')) T.host.hidePopover(); T.host.showPopover(); } catch (e) {} }
  function natural(t) { var el = t.el, h = el.style.height; el.style.height = 'auto'; t.h = el.offsetHeight; el.style.height = h; }
  function layout() {
    var shown = T.items.filter(function (t) { return !t.leaving; }), y = 0, front = shown[0] ? shown[0].h : 0;
    shown.forEach(function (t, i) {
      var el = t.el, hide = i >= T.MAX;
      el.style.zIndex = 100 - i;
      if (T.expanded) {
        el.style.setProperty('--y', -y + 'px'); el.style.setProperty('--sc', 1); el.style.height = t.h + 'px';
        el.removeAttribute('data-back'); y += t.h + T.GAP;
      } else {
        el.style.setProperty('--y', -(Math.min(i, T.MAX - 1) * T.PEEK) + 'px'); el.style.setProperty('--sc', Math.max(0.9, 1 - i * 0.05));
        el.style.height = (i ? front : t.h) + 'px';
        if (i) el.setAttribute('data-back', ''); else el.removeAttribute('data-back');
      }
      if (hide) el.setAttribute('data-hidden', ''); else el.removeAttribute('data-hidden');
      el.setAttribute('aria-hidden', hide || (!T.expanded && i > 0) ? 'true' : 'false');
      $$('button', el).forEach(function (b) { b.tabIndex = (!T.expanded && i > 0) || hide ? -1 : 0; });
    });
    var n = Math.min(shown.length, T.MAX);
    T.list.style.height = (T.expanded ? Math.max(0, y - T.GAP) : (n ? front + (n - 1) * T.PEEK : 0)) + 'px';
  }
  function pause(t) { if (!t.timer) return; clearTimeout(t.timer); t.timer = null; t.left -= Date.now() - t.start; }
  function resume(t) {
    if (t.timer || t.leaving || t.left === Infinity || T.expanded || t.dragging) return;
    t.start = Date.now(); t.timer = setTimeout(function () { dismiss(t); }, Math.max(600, t.left));
  }
  function dismiss(t, flyX) {
    if (t.leaving) return; t.leaving = true; clearTimeout(t.timer);
    var el = t.el; el.setAttribute('data-leaving', '');
    if (flyX) el.style.setProperty('--sx', flyX + 'px');
    else el.style.setProperty('--y', (parseFloat(el.style.getPropertyValue('--y')) || 0) + 10 + 'px');
    var i = T.items.indexOf(t); if (i > -1) T.items.splice(i, 1);
    if (!T.items.length) { T.focus = false; T.hover = false; T.expanded = false; }
    layout();
    setTimeout(function () { el.remove(); if (t.onClose) t.onClose(); }, 260);
  }
  function setType(t, type, msg, swap) {
    var el = t.el, ic = el.querySelector('.tx-ts__icon'), word = el.querySelector('.tx-ts__word'), m = el.querySelector('.tx-ts__msg');
    el.setAttribute('data-type', type);
    var old = $$('.tx-ts__icon > *', el);
    var next = document.createElement('span'); next.style.cssText = 'position:absolute;inset:0';
    next.innerHTML = type === 'loading' ? '<span class="tx-ts__spin" aria-hidden="true"></span>' : ICON[type] || ICON.success;
    if (swap) {
      next.className = 'is-out'; ic.appendChild(next); void next.offsetWidth;
      old.forEach(function (o) { o.classList.add('is-out'); setTimeout(function () { o.remove(); }, 260); });
      requestAnimationFrame(function () { next.className = ''; });
      [word, m].forEach(function (x) { x.classList.remove('tx-ts__swap'); void x.offsetWidth; x.classList.add('tx-ts__swap'); });
    } else { ic.innerHTML = ''; ic.appendChild(next); }
    word.textContent = t.word || WORD[type] || '';
    if (msg != null) m.textContent = msg;
    live(word.textContent + ': ' + m.textContent, type === 'warn' || type === 'error');
  }
  function swipe(t) {
    var el = t.el, x0 = 0, y0 = 0, t0 = 0, dx = 0, id = null, moved = false;
    el.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.target.closest('button') || t.leaving) return;
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; t0 = performance.now(); dx = 0; moved = false;
    });
    el.addEventListener('pointermove', function (e) {
      if (e.pointerId !== id) return;
      var nx = e.clientX - x0, ny = e.clientY - y0;
      if (!moved) {
        if (Math.abs(nx) < 6) return;
        if (Math.abs(ny) > Math.abs(nx)) { id = null; return; }
        moved = true; t.dragging = true; pause(t); el.setAttribute('data-dragging', ''); try { el.setPointerCapture(id); } catch (er) {}
      }
      dx = nx; var damp = reduced() ? 0 : dx;
      el.style.setProperty('--sx', damp + 'px'); el.style.opacity = String(Math.max(0.25, 1 - Math.abs(dx) / 260));
    });
    function end(e) {
      if (e.pointerId !== id) return; id = null;
      if (!moved) return;
      t.dragging = false; el.removeAttribute('data-dragging'); el.style.opacity = '';
      var v = dx / Math.max(1, performance.now() - t0);
      if (Math.abs(dx) > 90 || Math.abs(v) > 0.5) dismiss(t, (dx < 0 ? -1 : 1) * (el.offsetWidth + 40));
      else { el.style.setProperty('--sx', '0px'); resume(t); }
    }
    el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  }
  /* toaster(message, {type, word, action, onAction, close, ms, onClose}) returns {el, close, update} */
  function toaster(msg, o) {
    o = o || {}; host();
    var type = o.type || 'success';
    var el = document.createElement('li'); el.className = 'tx-ts is-pre';
    el.innerHTML = '<span class="tx-ts__icon"></span><div class="tx-ts__body"><span class="tx-ts__word"></span><p class="tx-ts__msg"></p></div>' +
      (o.action ? '<button class="tx-ts__act" type="button"></button>' : '') +
      ((o.close || (o.close !== false && (type === 'warn' || type === 'error'))) ? '<button class="tx-ts__x" type="button" aria-label="Dismiss this message">' + ICON.close + '</button>' : '');
    var t = { el: el, word: o.word, left: type === 'loading' ? Infinity : (o.ms || (o.action || type === 'warn' || type === 'error' ? 6000 : 4000)), onClose: o.onClose };
    setType(t, type, msg, false);
    if (o.action) { var a = el.querySelector('.tx-ts__act'); a.textContent = o.action; a.onclick = function () { if (o.onAction) o.onAction(); dismiss(t); }; }
    var x = el.querySelector('.tx-ts__x'); if (x) x.onclick = function () { dismiss(t); };
    T.list.appendChild(el); raise(); natural(t);
    T.items.unshift(t); el.style.setProperty('--y', '28px');
    swipe(t); layout();
    void el.offsetWidth;
    requestAnimationFrame(function () { el.classList.remove('is-pre'); layout(); });
    resume(t);
    function update(type2, msg2, ms) {
      t.word = null; setType(t, type2, msg2, true);
      requestAnimationFrame(function () { natural(t); layout(); });
      t.left = ms || 4000; if (type2 === 'warn' || type2 === 'error') t.left = ms || 6000;
      if (type2 === 'error' && !el.querySelector('.tx-ts__x')) { var b = document.createElement('button'); b.className = 'tx-ts__x'; b.type = 'button'; b.setAttribute('aria-label', 'Dismiss this message'); b.innerHTML = ICON.close; b.onclick = function () { dismiss(t); }; el.appendChild(b); }
      resume(t);
    }
    return { el: el, close: function () { dismiss(t); }, update: update };
  }
  toaster.success = function (m, o) { return toaster(m, Object.assign({}, o, { type: 'success' })); };
  toaster.info = function (m, o) { return toaster(m, Object.assign({}, o, { type: 'info' })); };
  toaster.warn = function (m, o) { return toaster(m, Object.assign({}, o, { type: 'warn' })); };
  toaster.error = function (m, o) { return toaster(m, Object.assign({}, o, { type: 'error' })); };
  toaster.loading = function (m, o) {
    var h = toaster(m, Object.assign({}, o, { type: 'loading' }));
    return { el: h.el, close: h.close, done: function (msg, ms) { h.update('success', msg, ms); }, fail: function (msg, ms) { h.update('error', msg, ms); } };
  };
  toaster.promise = function (p, m) {
    m = m || {}; var h = toaster.loading(m.loading || 'In progress.');
    function pick(v, x, fb) { return typeof v === 'function' ? v(x) : (v || fb); }
    Promise.resolve(p).then(function (v) { h.done(pick(m.success, v, 'Completed.')); }, function (e) { h.fail(pick(m.error, e, 'The request could not be completed. Please try again.')); });
    return p;
  };
  toaster.dismissAll = function () { T.items.slice().forEach(function (t) { dismiss(t); }); };
  /* toast(message, options) is the short form for a plain confirmation. It returns its close function. */
  function toast(msg, o) {
    o = o || {};
    return toaster(msg, { type: o.type || 'success', action: o.action, onAction: o.onAction, ms: o.ms, close: o.close }).close;
  }

  /* ── Scroll lock and focus helpers ───────────────────────────────── */
  var locks = 0, saved = null;
  function lock() {
    if (locks++) return; var de = document.documentElement, sw = window.innerWidth - de.clientWidth;
    saved = { o: de.style.overflow, p: de.style.paddingRight };
    de.style.overflow = 'hidden'; if (sw > 0) de.style.paddingRight = sw + 'px';
  }
  function unlock() { if (--locks > 0) return; locks = 0; var de = document.documentElement; if (saved) { de.style.overflow = saved.o; de.style.paddingRight = saved.p; } }
  var FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
  function focusables(root) { return $$(FOCUSABLE, root).filter(function (e) { return e.offsetParent !== null || e.getClientRects().length; }); }

  /* ── Dialog and sheet ────────────────────────────────────────────── */
  function makeDialog(el, kind) {
    el = $(el); if (el._tx) return el._tx;
    var bin = S.bin(el, kind);
    var panel = el.querySelector('.tx-dlg__panel') || el, alert = el.getAttribute('role') === 'alertdialog', trigger = null, timer = null, api;
    function open(from) {
      if (el.open && !el.hasAttribute('data-closing')) return api;
      clearTimeout(timer); el.removeAttribute('data-closing');
      trigger = from || document.activeElement;
      if (!el.open) { lock(); if (el.showModal) el.showModal(); else el.setAttribute('open', ''); }
      el.style.removeProperty('--drag');
      void panel.offsetWidth;
      requestAnimationFrame(function () { el.setAttribute('data-shown', ''); });
      var first = el.querySelector('[autofocus], [data-autofocus]') || focusables(panel)[0] || panel;
      if (first === panel) panel.tabIndex = -1;
      first.focus({ preventScroll: true });
      el.dispatchEvent(new CustomEvent('tx-open'));
      return api;
    }
    function close(value) {
      if (!el.open || el.hasAttribute('data-closing')) return api;
      el.removeAttribute('data-shown'); el.setAttribute('data-closing', '');
      timer = setTimeout(function () {
        el.removeAttribute('data-closing'); if (el.close) el.close(value || ''); else el.removeAttribute('open');
        unlock(); if (trigger && trigger.focus) trigger.focus({ preventScroll: true });
        el.dispatchEvent(new CustomEvent('tx-close', { detail: value }));
      }, reduced() ? 160 : (kind === 'sheet' ? 260 : 170));
      return api;
    }
    bin.on(el, 'cancel', function (e) { e.preventDefault(); close('cancel'); });
    bin.on(el, 'keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close('cancel'); return; }
      if (e.key !== 'Tab') return;
      var f = focusables(panel); if (!f.length) { e.preventDefault(); return; }
      var a = document.activeElement, i = f.indexOf(a);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
    });
    var downOnScrim = false;
    bin.on(el, 'pointerdown', function (e) { downOnScrim = e.target === el; });
    bin.on(el, 'click', function (e) {
      var c = e.target.closest('[data-close]'); if (c && el.contains(c)) { close(c.getAttribute('data-close') || c.value || ''); return; }
      if (e.target === el && downOnScrim && !alert) close('scrim');
    });
    bin.on(el, 'submit', function (e) { if (e.target.getAttribute('method') === 'dialog') { e.preventDefault(); close(e.submitter ? e.submitter.value : ''); } });
    var grab = kind === 'sheet' && el.querySelector('.tx-dlg__grab');
    if (grab) {
      var y0 = 0, dy = 0, id = null, t0 = 0;
      bin.on(grab, 'pointerdown', function (e) { id = e.pointerId; y0 = e.clientY; t0 = performance.now(); dy = 0; grab.setPointerCapture(id); el.setAttribute('data-dragging', ''); });
      bin.on(grab, 'pointermove', function (e) { if (e.pointerId !== id) return; dy = Math.max(0, e.clientY - y0); el.style.setProperty('--drag', (reduced() ? 0 : dy) + 'px'); });
      var up = function (e) { if (e.pointerId !== id) return; id = null; el.removeAttribute('data-dragging'); var v = dy / Math.max(1, performance.now() - t0); if (dy > 110 || v > 0.6) close('drag'); else el.style.setProperty('--drag', '0px'); };
      bin.on(grab, 'pointerup', up); bin.on(grab, 'pointercancel', up);
    }
    bin.add(function () { clearTimeout(timer); if (el.open) { if (el.close) el.close(); else el.removeAttribute('open'); unlock(); } ['data-shown', 'data-closing', 'data-dragging'].forEach(function (a) { el.removeAttribute(a); }); delete el._tx; });
    api = { el: el, destroy: bin.destroy, open: open, close: close, toggle: function (from) { return el.open && !el.hasAttribute('data-closing') ? close() : open(from); }, isOpen: function () { return el.open && !el.hasAttribute('data-closing'); } };
    el._tx = api; return api;
  }
  function dialog(el) { return makeDialog(el, 'dialog'); }
  function sheet(el) { return makeDialog(el, 'sheet'); }

  /* ── Floating positioning with flip and clamp ────────────────────── */
  var OPP = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
  function place(anchor, fl, placement, size, gap) {
    var p = (placement || 'bottom-start').split('-'), side = p[0], align = p[1] || 'center';
    var ar = anchor.getBoundingClientRect(), w = size ? size.w : fl.offsetWidth, h = size ? size.h : fl.offsetHeight;
    var vw = document.documentElement.clientWidth, vh = window.innerHeight, m = 8; gap = gap == null ? 8 : gap;
    function fits(s) {
      if (s === 'bottom') return ar.bottom + gap + h <= vh - m; if (s === 'top') return ar.top - gap - h >= m;
      if (s === 'right') return ar.right + gap + w <= vw - m; return ar.left - gap - w >= m;
    }
    if (!fits(side) && fits(OPP[side])) side = OPP[side];
    if ((side === 'left' || side === 'right') && !fits(side)) side = fits('bottom') ? 'bottom' : 'top';
    var x, y;
    if (side === 'top' || side === 'bottom') {
      y = side === 'bottom' ? ar.bottom + gap : ar.top - gap - h;
      x = align === 'start' ? ar.left : align === 'end' ? ar.right - w : ar.left + ar.width / 2 - w / 2;
    } else {
      x = side === 'right' ? ar.right + gap : ar.left - gap - w;
      y = align === 'start' ? ar.top : align === 'end' ? ar.bottom - h : ar.top + ar.height / 2 - h / 2;
    }
    x = Math.max(m, Math.min(x, vw - w - m)); y = Math.max(m, Math.min(y, vh - h - m));
    fl.style.left = Math.round(x) + 'px'; fl.style.top = Math.round(y) + 'px';
    var ox = Math.max(0, Math.min(w, ar.left + ar.width / 2 - x)), oy = Math.max(0, Math.min(h, ar.top + ar.height / 2 - y));
    fl.style.transformOrigin = (side === 'left' ? w : side === 'right' ? 0 : ox) + 'px ' + (side === 'top' ? h : side === 'bottom' ? 0 : oy) + 'px';
    fl.setAttribute('data-side', side);
    return side;
  }
  function floatShow(fl) { if (canPop) { fl.setAttribute('popover', 'manual'); try { fl.showPopover(); } catch (e) {} } else fl.setAttribute('data-live', ''); }
  function floatHide(fl) { if (canPop) { try { fl.hidePopover(); } catch (e) {} } else fl.removeAttribute('data-live'); }
  /* One generic open/close engine for popovers and menus */
  var openFloats = [];
  function floating(trigger, fl, o) {
    var api = { open: false }, timer = null;
    function reposition() { if (api.open) place(trigger, fl, o.placement, null, o.gap); }
    function onDoc(e) { if (!fl.contains(e.target) && !trigger.contains(e.target)) close(false); }
    function show(focusWhat) {
      if (api.open) return; clearTimeout(timer);
      openFloats.slice().forEach(function (f) { if (f !== api && !f.fl.contains(fl)) f.close(false); });
      api.open = true; openFloats.push(api);
      fl.removeAttribute('data-closing'); fl.removeAttribute('data-open'); floatShow(fl);
      place(trigger, fl, o.placement, null, o.gap); void fl.offsetWidth;
      requestAnimationFrame(function () { fl.setAttribute('data-open', ''); });
      trigger.setAttribute('aria-expanded', 'true');
      document.addEventListener('pointerdown', onDoc, true);
      window.addEventListener('resize', reposition); window.addEventListener('scroll', reposition, true);
      if (o.onOpen) o.onOpen(focusWhat);
    }
    function close(refocus) {
      if (!api.open) return; api.open = false; openFloats.splice(openFloats.indexOf(api), 1);
      fl.removeAttribute('data-open'); fl.setAttribute('data-closing', '');
      trigger.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', onDoc, true);
      window.removeEventListener('resize', reposition); window.removeEventListener('scroll', reposition, true);
      timer = setTimeout(function () { fl.removeAttribute('data-closing'); floatHide(fl); }, 150);
      if (refocus !== false) trigger.focus({ preventScroll: true });
      if (o.onClose) o.onClose();
    }
    o.bin.on(fl, 'keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } });
    o.bin.add(function () { close(false); clearTimeout(timer); fl.removeAttribute('data-closing'); floatHide(fl); });
    api.fl = fl; api.show = show; api.close = close; api.reposition = reposition;
    return api;
  }

  /* popover(trigger, panel, {placement}) returns {open, close, toggle} */
  function popover(trigger, panel, o) {
    trigger = $(trigger); panel = $(panel); o = o || {}; var bin = S.bin(trigger, 'popover');
    if (!panel.id) panel.id = 'tx-pop-' + Math.random().toString(36).slice(2, 8);
    if (!panel.getAttribute('role')) panel.setAttribute('role', 'dialog');
    trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-controls', panel.id); trigger.setAttribute('aria-haspopup', 'dialog');
    var f = floating(trigger, panel, { bin: bin, placement: o.placement || 'bottom-start', onOpen: function () {
      var first = focusables(panel)[0]; if (!first) { panel.tabIndex = -1; first = panel; } first.focus({ preventScroll: true });
    } });
    bin.on(trigger, 'click', function () { f.open ? f.close() : f.show(); });
    bin.on(panel, 'focusout', function (e) { if (f.open && e.relatedTarget && !panel.contains(e.relatedTarget) && e.relatedTarget !== trigger) f.close(false); });
    $$('[data-close]', panel).forEach(function (b) { bin.on(b, 'click', function () { f.close(); }); });
    return { open: function () { f.show(); }, close: function () { f.close(); }, toggle: function () { f.open ? f.close() : f.show(); }, reposition: f.reposition, destroy: bin.destroy };
  }

  /* menu(trigger, menuEl, {onSelect, placement}) with roving focus, arrows, Home/End and type-ahead */
  function menu(trigger, m, o) {
    trigger = $(trigger); m = $(m); o = o || {}; var bin = S.bin(trigger, 'menu');
    if (!m.id) m.id = 'tx-menu-' + Math.random().toString(36).slice(2, 8);
    m.setAttribute('role', 'menu'); trigger.setAttribute('aria-haspopup', 'menu'); trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-controls', m.id);
    var hl = m.querySelector('.tx-menu__hl'); if (!hl) { hl = document.createElement('span'); hl.className = 'tx-menu__hl'; hl.setAttribute('aria-hidden', 'true'); m.insertBefore(hl, m.firstChild); }
    function items() { return $$('[role="menuitem"]:not([aria-disabled="true"])', m); }
    items().forEach(function (it, i) { it.tabIndex = -1; it.style.setProperty('--i', i); });
    var buf = '', bufT = null, hlPlaced = false;
    function moveHl(it) {
      if (!it) { hl.classList.remove('is-on'); return; }
      if (!hlPlaced || reduced()) { hl.style.transition = 'none'; }
      hl.style.transform = 'translateY(' + it.offsetTop + 'px)'; hl.style.height = it.offsetHeight + 'px';
      if (!hlPlaced || reduced()) { void hl.offsetWidth; hl.style.transition = ''; hlPlaced = true; }
      hl.classList.add('is-on');
    }
    function focusItem(it) { if (!it) return; it.focus({ preventScroll: true }); moveHl(it); }
    var f = floating(trigger, m, { bin: bin, placement: o.placement || 'bottom-start', onOpen: function (which) {
      hlPlaced = false; var list = items();
      if (which === 'last') focusItem(list[list.length - 1]); else if (which === 'first') focusItem(list[0]); else { m.tabIndex = -1; m.focus({ preventScroll: true }); hl.classList.remove('is-on'); }
    } });
    function select(it) { var v = it.getAttribute('data-value') || it.textContent.trim(); f.close(true); if (o.onSelect) o.onSelect(v, it); }
    bin.on(trigger, 'click', function (e) { f.open ? f.close() : f.show(e.detail === 0 ? 'first' : null); });
    bin.on(trigger, 'keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!f.open) f.show(e.key === 'ArrowUp' ? 'last' : 'first'); }
    });
    bin.on(m, 'keydown', function (e) {
      var list = items(), i = list.indexOf(document.activeElement), k = e.key;
      if (k === 'ArrowDown') { e.preventDefault(); focusItem(list[(i + 1) % list.length]); }
      else if (k === 'ArrowUp') { e.preventDefault(); focusItem(list[(i - 1 + list.length) % list.length]); }
      else if (k === 'Home') { e.preventDefault(); focusItem(list[0]); }
      else if (k === 'End') { e.preventDefault(); focusItem(list[list.length - 1]); }
      else if (k === 'Tab') { f.close(false); }
      else if ((k === 'Enter' || k === ' ') && i > -1) { e.preventDefault(); select(list[i]); }
      else if (k.length === 1 && /\S/.test(k) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buf += k.toLowerCase(); clearTimeout(bufT); bufT = setTimeout(function () { buf = ''; }, 600);
        var start = buf.length === 1 ? i + 1 : Math.max(0, i);
        for (var n = 0; n < list.length; n++) { var it = list[(start + n) % list.length]; if (it.textContent.trim().toLowerCase().indexOf(buf) === 0) { focusItem(it); break; } }
      }
    });
    bin.on(m, 'pointermove', function (e) { var it = e.target.closest('[role="menuitem"]'); if (it && it !== document.activeElement && m.contains(it)) focusItem(it); });
    bin.on(m, 'click', function (e) { var it = e.target.closest('[role="menuitem"]'); if (it && m.contains(it)) select(it); });
    return { open: function () { f.show('first'); }, close: function () { f.close(); }, destroy: bin.destroy };
  }

  /* tooltip(root): every [data-tip] inside root gets one shared tooltip that morphs between them */
  function tooltip(root, o) {
    root = $(root) || document; o = o || {}; var bin = S.bin(root, 'tooltip');
    /* An icon button takes its name from the tip straight away, before anyone hovers over it. */
    function nameIt(el) { if (!el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby') && !el.textContent.trim()) el.setAttribute('aria-label', el.getAttribute('data-tip')); }
    (root.matches && root.matches('[data-tip]') ? [root] : []).concat($$('[data-tip]', root)).forEach(nameIt);
    var tip = document.createElement('div'); tip.className = 'tx-tip';
    tip.id = 'tx-tip-' + Math.random().toString(36).slice(2, 8);
    tip.innerHTML = '<span class="tx-tip__txt"></span>'; document.body.appendChild(tip);
    var txt = tip.firstChild, cur = null, showT = null, hideT = null, lastHide = 0, shown = false, delay = o.delay == null ? 450 : o.delay;
    function measure(text) { var ow = tip.style.width; tip.style.width = 'auto'; txt.textContent = text; var w = tip.offsetWidth, h = tip.offsetHeight; tip.style.width = ow; return { w: w, h: h }; }
    function describe(el, on) {
      if (on) tip.setAttribute('role', 'tooltip'); else tip.removeAttribute('role');
      var label = el.getAttribute('aria-label');
      if (label !== el.getAttribute('data-tip')) { if (on) el.setAttribute('aria-describedby', tip.id); else el.removeAttribute('aria-describedby'); }
    }
    function show(el) {
      clearTimeout(hideT); clearTimeout(showT);
      var text = el.getAttribute('data-tip'); nameIt(el);
      tip.setAttribute('aria-hidden', el.getAttribute('aria-label') === text ? 'true' : 'false');
      if (cur && cur !== el) describe(cur, false);
      if (shown && cur !== el && !reduced()) {
        var from = tip.offsetWidth; var size = measure(text);
        tip.style.width = from + 'px'; tip.setAttribute('data-morph', ''); void tip.offsetWidth;
        tip.style.width = size.w + 'px';
        place(el, tip, el.getAttribute('data-tip-side') || 'top', size, 8);
        txt.classList.remove('is-swap'); void txt.offsetWidth; txt.classList.add('is-swap');
      } else if (!shown) {
        tip.removeAttribute('data-morph'); tip.style.width = 'auto'; txt.textContent = text;
        floatShow(tip); var s = { w: tip.offsetWidth, h: tip.offsetHeight }; tip.style.width = s.w + 'px';
        place(el, tip, el.getAttribute('data-tip-side') || 'top', s, 8); void tip.offsetWidth;
        requestAnimationFrame(function () { tip.setAttribute('data-open', ''); });
        shown = true;
      } else { txt.textContent = text; }
      cur = el; describe(el, true);
    }
    function hide(now) {
      clearTimeout(showT); clearTimeout(hideT);
      hideT = setTimeout(function () {
        if (!shown) return; shown = false; lastHide = Date.now(); tip.removeAttribute('data-open'); tip.removeAttribute('data-morph');
        if (cur) describe(cur, false); cur = null;
        setTimeout(function () { if (!shown) floatHide(tip); }, 160);
      }, now ? 0 : 120);
    }
    function want(el) {
      clearTimeout(hideT);
      if (shown || Date.now() - lastHide < 400) show(el);
      else { clearTimeout(showT); showT = setTimeout(function () { show(el); }, delay); }
    }
    var touch = false;
    bin.on(root, 'pointerdown', function (e) { touch = e.pointerType !== 'mouse'; if (e.target.closest && e.target.closest('[data-tip]')) hide(true); }, true);
    bin.on(root, 'pointerover', function (e) { if (e.pointerType !== 'mouse') return; var el = e.target.closest && e.target.closest('[data-tip]'); if (el && root.contains(el)) want(el); });
    bin.on(root, 'pointerout', function (e) { if (e.pointerType !== 'mouse') return; var el = e.target.closest && e.target.closest('[data-tip]'); if (el && (!e.relatedTarget || !el.contains(e.relatedTarget))) hide(); });
    bin.on(root, 'focusin', function (e) { var el = e.target.closest && e.target.closest('[data-tip]'); if (el && !touch && el.matches(':focus-visible')) want(el); });
    bin.on(root, 'focusout', function (e) { var el = e.target.closest && e.target.closest('[data-tip]'); if (el) hide(); });
    bin.on(document, 'keydown', function (e) { if (e.key === 'Escape' && shown) hide(true); });
    bin.on(window, 'scroll', function () { if (shown) hide(true); }, true);
    bin.add(function () { clearTimeout(showT); clearTimeout(hideT); if (cur) describe(cur, false); tip.remove(); });
    return { destroy: bin.destroy, el: tip, hide: function () { hide(true); } };
  }

  /* ── Progress ────────────────────────────────────────────────────── */
  /* progress(el).set(0..1) for .tx-prog (bar) or .tx-ring; set(null) makes a bar indeterminate */
  function progress(el, o) {
    el = $(el); o = o || {};
    var ring = el.classList.contains('tx-ring'), bar = el.querySelector(ring ? '.tx-ring__arc' : '.tx-prog__bar');
    var pb = el.getAttribute('role') === 'progressbar' ? el : el.querySelector('[role="progressbar"]') || el;
    var val = el.querySelector('[data-prog-val]'), digits = el.querySelector('.tx-ring__digits'), lastPct = -1;
    var tick = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    function set(v) {
      if (v == null) {
        el.setAttribute('data-state', 'indeterminate'); el.removeAttribute('data-done'); pb.removeAttribute('aria-valuenow');
        pb.setAttribute('aria-valuetext', o.busyText || 'In progress'); if (val) val.textContent = o.busyText || 'In progress'; return api;
      }
      v = Math.max(0, Math.min(1, v)); var pct = Math.round(v * 100);
      el.removeAttribute('data-state'); bar.style.setProperty('--p', v);
      pb.setAttribute('aria-valuemin', '0'); pb.setAttribute('aria-valuemax', '100'); pb.setAttribute('aria-valuenow', pct);
      pb.setAttribute('aria-valuetext', pct >= 100 ? (o.doneText || 'Done') : pct + ' percent');
      if (pct >= 100) el.setAttribute('data-done', ''); else el.removeAttribute('data-done');
      if (val) { if (pct >= 100) val.innerHTML = tick + '<span></span>'; if (pct >= 100) val.lastChild.textContent = o.doneText || 'Done'; else val.textContent = pct + '%'; }
      if (digits && pct !== lastPct) S.rollDigits(digits, pct, 1);
      if (pct >= 100 && lastPct < 100 && lastPct > -1) live(o.doneText || 'Done');
      lastPct = pct; return api;
    }
    var api = { el: el, set: set, destroy: function () {} };
    var start = el.getAttribute('data-value');
    if (start === 'indeterminate') set(null); else if (start != null) set(parseFloat(start));
    return api;
  }
  /* steps(el).go(index): finished steps show a drawn tick; the caption reads "Step 2 of 4: ..." */
  function steps(el) {
    el = $(el); var items = $$('.tx-steps__item', el), cap = el.querySelector('.tx-steps__cap'), cur = -1;
    items.forEach(function (li, i) {
      var dot = li.querySelector('.tx-steps__dot');
      if (dot && !dot.querySelector('svg')) dot.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="20" d="M5 12.5l4.5 4.5L19 7.5"/></svg>');
      if (!li.querySelector('.tx-steps__state')) li.insertAdjacentHTML('beforeend', '<span class="tx-sr tx-steps__state"></span>');
    });
    function go(i) {
      i = Math.max(0, Math.min(items.length, i));
      items.forEach(function (li, n) {
        var st = li.querySelector('.tx-steps__state');
        if (n < i) { li.setAttribute('data-done', ''); li.removeAttribute('aria-current'); st.textContent = ', finished'; }
        else if (n === i) { li.removeAttribute('data-done'); li.setAttribute('aria-current', 'step'); st.textContent = ', current step'; }
        else { li.removeAttribute('data-done'); li.removeAttribute('aria-current'); st.textContent = ''; }
        if (n <= i) li.setAttribute('data-reached', ''); else li.removeAttribute('data-reached');
      });
      if (cap) {
        var lab = items[i] ? items[i].querySelector('.tx-steps__lab').textContent : '';
        cap.textContent = i >= items.length ? 'All ' + items.length + ' steps are finished.' : 'Step ' + (i + 1) + ' of ' + items.length + ': ' + lab;
      }
      cur = i; return api;
    }
    var api = { el: el, destroy: function () {}, go: go, next: function () { return go(cur + 1); }, back: function () { return go(cur - 1); }, index: function () { return cur; } };
    var start = items.map(function (li) { return li.getAttribute('aria-current') === 'step'; }).indexOf(true);
    go(start < 0 ? 0 : start);
    return api;
  }

  Object.assign(S, { toaster: toaster, toast: toast, dialog: dialog, sheet: sheet, popover: popover, tooltip: tooltip, menu: menu, place: place, progress: progress, steps: steps });
})();

/* Photographs and page changes: the light that finds a portrait, a card that opens into a profile,
   a gallery with a viewer, and transitions between pages.
   speakerLight(root)                 a portrait moves closer towards the pointer, and on touch it follows the scroll
   speakerProfile(root)               a card with data-profile="id" opens that profile; its photograph moves into place
   gallery(el)                        pictures open in a viewer with previous, next and swipe
   pageTransition(update, {kind})        runs update() while the next page slides over the last, or fades in
   Where the browser has no View Transitions, the same things open with a short fade. */
(function () {
  var S = window.TEDxStage;
  function $(q, r) { return typeof q === 'string' ? (r || document).querySelector(q) : q; }
  function $$(q, r) { return Array.prototype.slice.call((r || document).querySelectorAll(q)); }
  function svg(d) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var X = 'M6 6l12 12M18 6 6 18', PREV = 'M15 5l-7 7 7 7', NEXT = 'M9 5l7 7-7 7';
  var root = document.documentElement, busy = null;

  /* Runs change() as a view transition of the given kind, or at once where that is not possible. */
  function change(kind, fn) {
    if (S.reduced() || !document.startViewTransition || document.hidden) { fn(); return Promise.resolve(); }
    if (busy) busy.skipTransition();
    root.setAttribute('data-tx-vt', kind);
    var t = busy = document.startViewTransition(fn);
    t.ready.catch(function () {}); /* a skipped transition still made its change */
    return t.finished.catch(function () {}).then(function () { if (busy === t) { busy = null; root.removeAttribute('data-tx-vt'); } });
  }
  /* Moves one picture from a to b while fn() swaps what is on the page. */
  function morph(a, b, fn) {
    if (a) a.style.viewTransitionName = 'tx-photo';
    return change('photo', function () {
      if (a) a.style.viewTransitionName = '';
      fn(); var to = b(); if (to) to.style.viewTransitionName = 'tx-photo';
    }).then(function () { var to = b(); if (to) to.style.viewTransitionName = ''; });
  }

  function speakerLight(el) {
    el = $(el) || document; var host = el === document ? document.body : el, bin = S.bin(host, 'speakerLight');
    bin.on(host, 'pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      var p = e.target.closest && e.target.closest('.tx-speaker'); p = p && $('.tx-speaker__photo', p); if (!p) return;
      var r = p.getBoundingClientRect();
      p.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
      p.style.setProperty('--my', Math.min(100, (e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
    });
    if (matchMedia('(hover: none)').matches && 'IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (list) { list.forEach(function (n) { n.target.classList.toggle('is-lit', n.isIntersecting); }); }, { rootMargin: '-30% 0px -30% 0px' });
      $$('.tx-speaker', host).forEach(function (c) { io.observe(c); });
      bin.add(function () { io.disconnect(); });
    }
    return { destroy: bin.destroy };
  }

  /* A modal that closes with Escape, its button or a press outside. leave() plays the way out. */
  function modal(d, bin, leave) {
    bin.on(d, 'cancel', function (e) { e.preventDefault(); leave(); });
    bin.on(d, 'click', function (e) { if (e.target === d || e.target.closest('[data-close]')) leave(); });
    bin.add(function () { if (d.open) d.close(); d.remove(); });
    document.body.appendChild(d);
  }

  function speakerProfile(el) {
    el = $(el) || document.body; var bin = S.bin(el, 'speakerProfile'), cards = $$('.tx-speaker[data-profile]', el), at = 0;
    var d = document.createElement('dialog'); d.className = 'tx-profile'; d.setAttribute('aria-labelledby', 'tx-profile-n');
    d.innerHTML = '<div class="tx-profile__panel"><div class="tx-profile__photo"><img alt=""></div><div class="tx-profile__body"><h2 class="tx-profile__name" id="tx-profile-n" tabindex="-1"></h2><p class="tx-profile__role"></p><p class="tx-profile__talk"></p><div class="tx-profile__text"></div>' +
      '<div class="tx-profile__nav"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-go="-1">' + svg(PREV) + 'Previous</button><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-go="1">Next' + svg(NEXT) + '</button></div></div>' +
      '<button class="tx-dlg__x" type="button" data-close aria-label="Close">' + svg(X) + '</button></div>';
    var img = $('img', d), body = $('.tx-profile__body', d);
    function pic(i) { return $('.tx-speaker__photo img', cards[i]); }
    function fill(i) {
      at = i; var c = cards[i], p = pic(i), more = document.getElementById(c.getAttribute('data-profile'));
      img.src = p.currentSrc || p.src; img.alt = p.alt;
      ['name', 'role', 'talk'].forEach(function (k) { var s = $('.tx-speaker__' + k, c); $('.tx-profile__' + k, d).textContent = s ? s.textContent : ''; });
      $('.tx-profile__text', d).innerHTML = more ? more.innerHTML : ''; /* your own markup, copied from the page */
      body.scrollTop = 0; $('.tx-profile__panel', d).scrollTop = 0; var tone = c.getAttribute('data-tone'), panel = $('.tx-profile__panel', d); if (tone) panel.setAttribute('data-tone', tone); else panel.removeAttribute('data-tone');
    }
    function open(i) {
      if (d.open) return; fill(i); var p = pic(i);
      var show = function () { p.style.visibility = 'hidden'; d.showModal(); d.setAttribute('data-shown', ''); $('.tx-profile__name', d).focus({ preventScroll: true }); };
      return (img.decode ? img.decode().catch(function () {}) : Promise.resolve()).then(function () { if (!d.open) return morph(p, function () { return img; }, show); });
    }
    function close() {
      if (!d.open) return; var p = pic(at), card = cards[at], r = p.getBoundingClientRect(), seen = r.bottom > 0 && r.top < innerHeight;
      return morph(img, function () { return seen ? p : null; }, function () { img.style.viewTransitionName = ''; cards.forEach(function (c, i) { pic(i).style.visibility = ''; }); d.removeAttribute('data-shown'); d.close(); card.focus({ preventScroll: true }); });
    }
    function go(n) {
      var i = (at + n + cards.length) % cards.length;
      return change('step', function () { pic(at).style.visibility = ''; fill(i); pic(i).style.visibility = 'hidden'; $('.tx-profile__name', d).focus({ preventScroll: true }); });
    }
    modal(d, bin, close);
    bin.on(d, 'click', function (e) { var b = e.target.closest('[data-go]'); if (b) go(+b.getAttribute('data-go')); });
    bin.on(d, 'keydown', function (e) { var n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n) { e.preventDefault(); go(n); } });
    cards.forEach(function (c, i) {
      c.setAttribute('aria-haspopup', 'dialog');
      bin.on(c, 'click', function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(i); });
      bin.add(function () { pic(i).style.visibility = ''; });
    });
    if (cards.length < 2) $('.tx-profile__nav', d).remove();
    return { open: open, close: close, destroy: bin.destroy };
  }

  function gallery(el) {
    el = $(el); var bin = S.bin(el, 'gallery'), links = $$('.tx-gallery__open', el), at = 0, x0 = null;
    var d = document.createElement('dialog'); d.className = 'tx-viewer'; d.setAttribute('aria-label', 'Photograph viewer');
    d.innerHTML = '<div class="tx-viewer__bar"><span class="tx-viewer__n" aria-live="polite"></span><button class="tx-dlg__x" type="button" data-close aria-label="Close">' + svg(X) + '</button></div><div class="tx-viewer__pic"><img alt="" draggable="false"></div>' +
      '<div class="tx-viewer__foot"><button class="tx-dlg__x" type="button" data-go="-1" aria-label="Previous photograph">' + svg(PREV) + '</button><p></p><button class="tx-dlg__x" type="button" data-go="1" aria-label="Next photograph">' + svg(NEXT) + '</button></div>';
    var img = $('img', d);
    function thumb(i) { return $('img', links[i]); }
    function fill(i) {
      at = i; var f = links[i].closest('figure'), cap = f && $('figcaption', f);
      img.src = links[i].href; img.alt = thumb(i).alt; $('.tx-viewer__foot p', d).textContent = cap ? cap.textContent : '';
      $('.tx-viewer__n', d).textContent = (i + 1) + ' of ' + links.length;
    }
    function ready() { return img.decode ? img.decode().catch(function () {}) : Promise.resolve(); }
    function open(i) { if (d.open) return; fill(i); return ready().then(function () { if (!d.open) return morph(thumb(i), function () { return img; }, function () { thumb(i).style.visibility = 'hidden'; d.showModal(); $('[data-close]', d).focus({ preventScroll: true }); }); }); }
    function close() {
      if (!d.open) return; var i = at, t = thumb(i), r = t.getBoundingClientRect(), seen = r.bottom > 0 && r.top < innerHeight;
      return morph(img, function () { return seen ? t : null; }, function () { img.style.viewTransitionName = ''; links.forEach(function (l, n) { thumb(n).style.visibility = ''; }); d.close(); links[i].focus({ preventScroll: true }); });
    }
    function go(n) {
      var i = (at + n + links.length) % links.length, pre = new Image(); pre.src = links[i].href;
      root.style.setProperty('--tx-dir', n);
      return (pre.decode ? pre.decode().catch(function () {}) : Promise.resolve()).then(function () {
        img.style.viewTransitionName = 'tx-slide';
        return change('slide', function () { thumb(at).style.visibility = ''; fill(i); thumb(i).style.visibility = 'hidden'; }).then(function () { img.style.viewTransitionName = ''; });
      });
    }
    modal(d, bin, close);
    bin.on(d, 'click', function (e) { var b = e.target.closest('[data-go]'); if (b) go(+b.getAttribute('data-go')); });
    bin.on(d, 'keydown', function (e) { var n = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (n) { e.preventDefault(); go(n); } });
    bin.on($('.tx-viewer__pic', d), 'pointerdown', function (e) { x0 = e.clientX; });
    bin.on(d, 'pointerup', function (e) { if (x0 == null) return; var dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 48) go(dx < 0 ? 1 : -1); });
    links.forEach(function (l, i) { bin.on(l, 'click', function (e) { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); open(i); }); });
    return { open: open, close: close, destroy: bin.destroy };
  }

  function pageTransition(update, o) {
    if (S.reduced()) return Promise.resolve(update());
    return change(o && o.kind === 'fade' ? 'fade' : 'cover', update);
  }

  Object.assign(S, { speakerLight: speakerLight, speakerProfile: speakerProfile, gallery: gallery, pageTransition: pageTransition });
})();

/* The site frame: header, notice and talk video.
   siteHeader(el)                       returns { open(), close(), destroy() }
   notice(el, {id, onClose})            returns { close(), show(), destroy() }
   talkVideo(el, {id, title, start, embed, onPlay})   returns { play(), stop(), destroy() } */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }

  /* On phones the links open from a button. Escape, a tap outside or a chosen link closes them. */
  function siteHeader(el) {
    el = $(el);
    var bin = S.bin(el, 'siteHeader'), btn = el.querySelector('.tx-hd__btn'), nav = el.querySelector('.tx-hd__nav');
    if (!nav.id) nav.id = 'tx-hd-' + Math.random().toString(36).slice(2, 8);
    btn.setAttribute('aria-controls', nav.id); btn.setAttribute('aria-expanded', 'false'); el.classList.add('is-ready');
    [].forEach.call(nav.querySelectorAll('li'), function (li, i) { li.style.setProperty('--i', i); });
    function set(on, focus) { btn.setAttribute('aria-expanded', String(on)); el.classList.toggle('is-open', on); if (!on && focus) btn.focus(); }
    function isOpen() { return el.classList.contains('is-open'); }
    bin.on(btn, 'click', function () { set(!isOpen()); });
    bin.on(el, 'keydown', function (e) { if (e.key === 'Escape' && isOpen()) { e.preventDefault(); set(false, true); } });
    bin.on(el, 'focusout', function (e) { if (isOpen() && e.relatedTarget && !el.contains(e.relatedTarget)) set(false); });
    bin.on(nav, 'click', function (e) { if (e.target.closest('a')) set(false); });
    bin.on(document, 'pointerdown', function (e) { if (isOpen() && !el.contains(e.target)) set(false); });
    bin.add(function () { set(false); el.classList.remove('is-ready'); });
    return { open: function () { set(true); }, close: function () { set(false); }, destroy: bin.destroy };
  }

  /* With an id, a dismissed notice stays away on this device. Change the id when the message changes. */
  function notice(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'notice'), key = o.id ? 'tx-notice-' + o.id : null, x = el.querySelector('.tx-notice__x'), t = null;
    function seen() { try { return key && localStorage.getItem(key) === '1'; } catch (e) { return false; } }
    function close() {
      if (el.hidden || el.hasAttribute('data-leaving')) return;
      try { if (key) localStorage.setItem(key, '1'); } catch (e) { /* private browsing: it returns on the next visit */ }
      var inside = el.contains(document.activeElement), next = el.nextElementSibling;
      el.setAttribute('data-leaving', '');
      t = setTimeout(function () { el.hidden = true; el.removeAttribute('data-leaving'); }, S.reduced() ? 0 : 260);
      if (inside && next) { var to = next.querySelector('a[href], button:not([disabled])'); if (to) to.focus({ preventScroll: true }); }
      if (o.onClose) o.onClose();
    }
    if (seen()) el.hidden = true;
    if (x) bin.on(x, 'click', close);
    bin.add(function () { clearTimeout(t); });
    return { close: close, show: function () { clearTimeout(t); el.removeAttribute('data-leaving'); el.hidden = false; }, destroy: bin.destroy };
  }

  /* Nothing loads from YouTube until someone presses play. Captions are switched on where the talk has them. */
  function talkVideo(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'talkVideo'), frame = el.querySelector('.tx-video__frame'), btn = el.querySelector('.tx-video__play'), label = btn.querySelector('span'), was = label.textContent, icon = btn.querySelector('path'), d = icon && icon.getAttribute('d'), player = null;
    function make() {
      if (o.embed) return o.embed();
      if (!/^[\w-]{11}$/.test(o.id || '')) throw new Error('talkVideo: id must be the 11 characters from the YouTube address.');
      var f = document.createElement('iframe');
      f.src = 'https://www.youtube-nocookie.com/embed/' + o.id + '?autoplay=1&cc_load_policy=1&rel=0' + (o.start ? '&start=' + Math.round(o.start) : '');
      f.title = o.title || 'Talk video'; f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen'; f.allowFullscreen = true; f.referrerPolicy = 'strict-origin-when-cross-origin'; return f;
    }
    function play() { if (player) return; player = make(); frame.appendChild(player); label.textContent = o.stopLabel || 'Close video'; if (icon) icon.setAttribute('d', 'M6 6l12 12M18 6L6 18'); el.classList.add('is-playing'); if (o.onPlay) o.onPlay(); }
    function stop() { if (!player) return; player.remove(); player = null; label.textContent = was; if (icon) icon.setAttribute('d', d); el.classList.remove('is-playing'); }
    bin.on(btn, 'click', function () { if (player) stop(); else play(); }); bin.add(stop);
    return { play: play, stop: stop, destroy: bin.destroy };
  }

  Object.assign(S, { siteHeader: siteHeader, notice: notice, talkVideo: talkVideo });
})();
