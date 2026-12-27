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

/* guestRows(el, {min, max, title, onChange})   people added to and removed from one form
   review(el, {form | values, items, onEdit})   every answer with a Change button beside it
   savedLine(el, {form, save, wait})            "Saved at 2:14 PM" beside a long form
   typedDate(el, {name, min, max, required})    a date typed as day, month and year */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function $$(q, r) { return Array.prototype.slice.call(r.querySelectorAll(q)); }
  function say(text) {
    var d = document.getElementById('tx-live');
    if (!d) { d = document.createElement('div'); d.id = 'tx-live'; d.className = 'tx-sr'; d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); }
    d.textContent = ''; setTimeout(function () { d.textContent = text; }, 40);
  }

  /* The row comes from a <template> in the page, in which {n} stands for the number of the person.
     Rows are renumbered after a removal, so the server always receives guest_1, guest_2 and so on. */
  function guestRows(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'guestRows'), tpl = el.querySelector('template'), list = el.querySelector('.tx-guests__list'), add = el.querySelector('.tx-guests__add'), note = el.querySelector('.tx-guests__note');
    var min = o.min || 0, max = o.max || 5, rows = [], word = o.title || 'Guest';
    function number() {
      rows.forEach(function (r, i) {
        r.attrs.forEach(function (a) { a.node.setAttribute(a.name, a.raw.replace(/\{n\}/g, i + 1)); });
        r.texts.forEach(function (t) { t.node.nodeValue = t.raw.replace(/\{n\}/g, i + 1); });
        r.remove.hidden = rows.length <= min;
      });
      /* The fields point at their hints by id, so those are linked again after a new number. */
      add.disabled = rows.length >= max;
      if (note) note.textContent = rows.length >= max ? 'You have added the most people that one registration can hold.' : '';
    }
    function make(values) {
      var li = tpl.content.firstElementChild.cloneNode(true), r = { el: li, attrs: [], texts: [], fields: [] };
      [li].concat($$('*', li)).forEach(function (n) {
        Array.prototype.slice.call(n.attributes).forEach(function (a) { if (a.value.indexOf('{n}') > -1) r.attrs.push({ node: n, name: a.name, raw: a.value }); });
        Array.prototype.slice.call(n.childNodes).forEach(function (c) { if (c.nodeType === 3 && c.nodeValue.indexOf('{n}') > -1) r.texts.push({ node: c, raw: c.nodeValue }); });
      });
      r.remove = li.querySelector('.tx-guests__remove'); rows.push(r); number(); list.appendChild(li);
      r.fields = $$('.tx-tf', li).map(function (w) { var i = w.querySelector('.tx-tf__input'), m = i.getAttribute('data-empty'); return S.field(w, { emptyMessage: m || undefined }); });
      if (values) r.fields.forEach(function (f, i) { f.set(values[i] || ''); });
      r.remove.onclick = function () { remove(r, true); };
      return r;
    }
    function remove(r, person) {
      var at = rows.indexOf(r), had = r.fields.map(function (f) { return f.input.value; }), focus = person && r.el.contains(document.activeElement);
      rows.splice(at, 1); S.destroy(r.el); r.el.remove(); number();
      if (focus) { var to = rows[at] || rows[at - 1]; if (to && !to.remove.hidden) to.remove.focus(); else add.focus(); }
      if (person) {
        changed();
        if (had.some(function (v) { return v.trim(); })) S.toaster(word + ' ' + (at + 1) + ' has been removed.', { action: 'Undo', onAction: function () { if (rows.length >= max || !el.isConnected) return; make(had).fields[0].input.focus(); changed(); } });
        else say(word + ' ' + (at + 1) + ' has been removed.');
      }
    }
    function changed() { el.dispatchEvent(new Event('change', { bubbles: true })); if (o.onChange) o.onChange(rows.length); }
    function start() { rows.slice().forEach(function (r) { remove(r, false); }); while (rows.length < (o.start || min)) make(); }
    bin.on(add, 'click', function () {
      if (rows.length >= max) return; var r = make(); r.el.classList.add('is-new'); changed();
      if (r.fields[0]) r.fields[0].input.focus(); say(word + ' ' + rows.length + ' has been added.');
    });
    bin.onReset(el, start); bin.add(function () { rows.slice().forEach(function (r) { remove(r, false); }); });
    start(); number();
    return {
      el: el, get count() { return rows.length; },
      /* validateForm() reads this list each time, so people added later are checked as well. */
      rows: function () { return rows.reduce(function (a, r) { return a.concat(r.fields); }, []); },
      validate: function () { var ok = true; rows.forEach(function (r) { r.fields.forEach(function (f) { if (!f.validate()) ok = false; }); }); return ok; },
      add: function () { if (rows.length < max) make(); }, reset: start, destroy: bin.destroy
    };
  }

  /* items: [{ part: 'Your details' }, { name, label, format(value, all), empty }]
     The answers are read from the form each time update() runs, so they never fall behind. */
  function review(el, o) {
    el = $(el); o = o || {}; var bin = S.bin(el, 'review', true), form = o.form ? $(o.form) : null, last = {};
    function read() {
      if (!form) return typeof o.values === 'function' ? o.values() : (o.values || {});
      var all = {}; new FormData(form).forEach(function (v, k) { if (v instanceof File) v = v.name; if (v === '') return; all[k] = k in all ? [].concat(all[k], v) : v; }); return all;
    }
    function edit(item) {
      if (o.onEdit && o.onEdit(item.name) === false) return; if (!form) return;
      var c = form.elements[item.name]; if (c && c.length && !c.tagName) c = Array.prototype.filter.call(c, function (x) { return x.checked; })[0] || c[0];
      if (c && c.type === 'hidden') { var h = c.parentElement; while (h && !h._txEntry) h = h.parentElement; c = h ? h._txEntry.focus() : null; }
      if (!c) $$('[data-name]', form).some(function (n) { if (n.getAttribute('data-name') === item.name && n._txEntry) { c = n._txEntry.focus(); return true; } });
      if (c) { c.scrollIntoView({ block: 'center', behavior: S.reduced() ? 'auto' : 'smooth' }); c.focus({ preventScroll: true }); }
    }
    function update() {
      var all = read(), first = !el.firstChild, list = null; el.textContent = '';
      o.items.forEach(function (item) {
        if (item.part) { var h = document.createElement('h3'); h.className = 'tx-review__part'; h.textContent = item.part; el.appendChild(h); list = null; return; }
        if (!list) list = el.appendChild(document.createElement('dl'));
        var raw = all[item.name], none = raw == null || raw === '' || (Array.isArray(raw) && !raw.length), text = none ? (item.empty || 'Not given') : item.format ? item.format(raw, all) : [].concat(raw).join(', ');
        var row = document.createElement('div'); row.className = 'tx-review__row';
        row.innerHTML = '<dt></dt><dd></dd><dd class="tx-review__act"><button type="button" class="tx-review__edit">Change<span class="tx-sr"></span></button></dd>';
        row.children[0].textContent = item.label; row.children[1].textContent = text; if (none) row.children[1].className = 'tx-review__none';
        row.querySelector('.tx-sr').textContent = ' ' + item.label.toLowerCase(); row.querySelector('button').onclick = function () { edit(item); };
        if (!first && last[item.name] !== undefined && last[item.name] !== text) row.classList.add('is-changed');
        last[item.name] = text; list.appendChild(row);
      });
    }
    update();
    return { update: update, destroy: bin.destroy };
  }

  /* save(data) must return a promise. The line says "Saved" only after that promise succeeds. */
  function savedLine(el, o) {
    el = $(el); o = o || {}; var form = $(o.form), bin = S.bin(el, 'savedLine', true), timer = null, run = 0, dirty = false;
    if (typeof o.save !== 'function') throw new Error('savedLine: please pass save(data), which returns a promise.');
    el.classList.add('tx-saved');
    el.innerHTML = '<span class="tx-saved__mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d=""/></svg></span><span role="status"></span><button type="button" class="tx-saved__retry" hidden>Try again</button>';
    var text = el.querySelector('[role="status"]'), retry = el.querySelector('button'), path = el.querySelector('path');
    function set(state, words) { el.setAttribute('data-state', state); path.setAttribute('d', state === 'failed' ? 'M12 6v7M12 17.5v.1' : 'M5 12.5l4.5 4.5L19 7.5'); path.setAttribute('pathLength', '18'); if (state !== 'saved') path.removeAttribute('pathLength'); text.textContent = words; retry.hidden = state !== 'failed'; }
    function clock(d) { return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
    function save() {
      clearTimeout(timer); timer = null; dirty = false; var mine = ++run; set('saving', 'Saving your answers');
      return Promise.resolve().then(function () { return o.save(new FormData(form)); }).then(function () { if (mine === run) set('saved', 'Saved at ' + clock(new Date())); return true; },
        function () { if (mine === run) { dirty = true; set('failed', o.failed || 'Your latest answers have not been saved.'); } return false; });
    }
    function later() { dirty = true; clearTimeout(timer); timer = setTimeout(save, o.wait == null ? 900 : o.wait); }
    bin.on(form, 'input', later); bin.on(form, 'change', later);
    bin.on(retry, 'click', function () { var inside = document.activeElement === retry; save(); if (inside) { el.tabIndex = -1; el.focus(); } });
    bin.on(window, 'online', function () { if (el.getAttribute('data-state') === 'failed') save(); });
    bin.on(window, 'beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
    bin.add(function () { clearTimeout(timer); run++; });
    set('idle', o.idle || 'Your answers are saved as you go.');
    if (o.savedAt) set('saved', 'Saved at ' + clock(new Date(o.savedAt)));
    return { save: save, get unsaved() { return dirty; }, destroy: bin.destroy };
  }

  /* For dates that people know by heart, such as a birthday. A calendar would take dozens of presses. */
  function typedDate(el, o) {
    el = $(el); o = o || {}; var bin = S.bin(el, 'typedDate', true), host = el.querySelector('.tx-dob__parts') || el.appendChild(document.createElement('div')), E;
    host.className = 'tx-dob__parts';
    host.innerHTML = [['Day', 2, 'bday-day'], ['Month', 2, 'bday-month'], ['Year', 4, 'bday-year']].map(function (p) { return '<label class="tx-dob__part">' + p[0] + '<input type="text" inputmode="numeric" maxlength="' + p[1] + '"' + (o.birthday ? ' autocomplete="' + p[2] + '"' : ' autocomplete="off"') + '></label>'; }).join('');
    var box = $$('input', host), first = o.value || '', touched = false;
    var hint = el.querySelector('.tx-hint'); if (hint) { if (!hint.id) hint.id = 'tx-dob-' + Math.random().toString(36).slice(2, 8); el.setAttribute('aria-describedby', hint.id); }
    function nums() { return box.map(function (b) { return b.value.trim(); }); }
    function day(x) { var p = String(x).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
    function make() { var n = nums(); if (n.some(function (v) { return !/^\d+$/.test(v); }) || n[2].length !== 4) return null; var d = new Date(+n[2], +n[1] - 1, +n[0]); return d.getMonth() === +n[1] - 1 && d.getDate() === +n[0] ? d : null; }
    function pad(x) { return (x < 10 ? '0' : '') + x; }
    function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function words(d) { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
    function wrong() {
      var n = nums(); if (!n.join('')) return '';
      var miss = ['day', 'month', 'year'].filter(function (_, i) { return !n[i]; });
      if (miss.length) return 'Please add the ' + miss.join(' and the ') + ' as well.';
      if (n.some(function (v) { return !/^\d+$/.test(v); })) return 'Please use numbers only, such as 17 4 2005.';
      if (+n[1] < 1 || +n[1] > 12) return 'Please enter a month between 1 and 12.';
      if (n[2].length !== 4) return 'Please enter the year in four digits, such as 2005.';
      var d = make(); if (!d) return 'That month does not have a day ' + (+n[0]) + ', so please check the date.';
      if (o.min && d < day(o.min)) return o.minMessage || 'Please enter a date on or after ' + words(day(o.min)) + '.';
      if (o.max && d > day(o.max)) return o.maxMessage || 'Please enter a date on or before ' + words(day(o.max)) + '.';
      return o.validate ? o.validate(d) || '' : '';
    }
    function bad() { var n = nums(); for (var i = 0; i < 3; i++) if (!/^\d+$/.test(n[i])) return box[i]; return +n[1] < 1 || +n[1] > 12 ? box[1] : n[2].length !== 4 ? box[2] : box[0]; }
    function put(v) { var p = v ? String(v instanceof Date ? iso(v) : v).split('-') : ['', '', '']; box[0].value = p[2] && +p[2]; box[1].value = p[1] && +p[1]; box[2].value = p[0]; }
    box.forEach(function (b) {
      bin.on(b, 'input', function () { E.changed(true); });
      bin.on(b, 'paste', function (e) {
        var t = (e.clipboardData || window.clipboardData).getData('text').trim(), m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t), n = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/.exec(t);
        if (!m && !n) return; e.preventDefault(); if (m) put(m[0]); else { box[0].value = +n[1]; box[1].value = +n[2]; box[2].value = n[3]; } E.changed();
      });
    });
    bin.on(host, 'focusout', function (e) { if (host.contains(e.relatedTarget)) return; if (nums().join('')) touched = true; if (touched) { var m = E.message(); E.setError(m); if (m) S.shake(host); } });
    var opts = Object.assign({}, o, { validate: wrong });
    E = S.entry(el, bin, opts, { read: make, form: function () { var d = make(); return d && !wrong() ? iso(d) : ''; }, restore: function () { touched = false; put(first); }, focus: bad, target: function () { return host; }, controls: function () { return box; }, message: 'Please enter the date.' });
    put(first);
    return E.join({ get value() { return wrong() ? null : make(); }, set: function (v) { put(v); E.write(); } });
  }

  Object.assign(S, { guestRows: guestRows, review: review, savedLine: savedLine, typedDate: typedDate });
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

/* reserve(form, work, opts): the whole ending of a registration.
   The submit button works while `work` (a promise) is pending. When it resolves with
   { name, email, seat, reference }, the form gives way to the confirmation. When it
   rejects, the form comes back exactly as it was, with a message.
   opts: { when, where, start (ISO), end (ISO), title, more: { label, href }, preview }
   Resolves with { panel, replay(), reset() }.
   calendarFile({ title, start, end, where, note }) downloads an .ics file. */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function calendarFile(o) {
    function stamp(d) { return new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, ''); }
    function safe(t) { return String(t || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'); }
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TEDxAteneodeManilaU//Registration//EN', 'BEGIN:VEVENT',
      'UID:' + stamp(o.start) + '-' + Math.random().toString(36).slice(2) + '@tedxateneodemanilau', 'DTSTAMP:' + stamp(Date.now()), 'DTSTART:' + stamp(o.start), 'DTEND:' + stamp(o.end || o.start),
      'SUMMARY:' + safe(o.title), 'LOCATION:' + safe(o.where), 'DESCRIPTION:' + safe(o.note), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var a = el('a'), url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.href = url; a.download = 'tedxateneodemanilau.ics'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* calendarLinks({ title, start, end, where, note }): the addresses that open a filled-in event in Google or Outlook. */
  function calendarLinks(o) {
    var a = new Date(o.start), b = new Date(o.end || o.start), q = encodeURIComponent;
    function g(d) { return d.toISOString().replace(/[-:]|\.\d{3}/g, ''); }
    return {
      google: 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + q(o.title || '') + '&dates=' + g(a) + '/' + g(b) + '&location=' + q(o.where || '') + '&details=' + q(o.note || ''),
      outlook: 'https://outlook.live.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent&subject=' + q(o.title || '') + '&startdt=' + q(a.toISOString()) + '&enddt=' + q(b.toISOString()) + '&location=' + q(o.where || '') + '&body=' + q(o.note || '')
    };
  }

  /* addToCalendar(button, { title, start, end, where, note, onAdd }): turns a button into a menu with
     Google Calendar, Apple Calendar, Outlook and a file for any other calendar. */
  function addToCalendar(btn, o) {
    btn = $(btn);
    if (!btn.querySelector('.tx-btn__caret')) btn.insertAdjacentHTML('beforeend', '<svg class="tx-btn__caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
    var m = el('div', 'tx-float tx-menu'); m.setAttribute('aria-label', 'Choose a calendar');
    [['google', 'Google Calendar'], ['apple', 'Apple Calendar'], ['outlook', 'Outlook'], ['file', 'Another calendar (.ics file)']].forEach(function (x) { var b = el('button', 'tx-menu__item', x[1]); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.value = x[0]; m.appendChild(b); });
    btn.insertAdjacentElement('afterend', m);
    var h = S.menu(btn, m, { onSelect: function (v) {
      var url = calendarLinks(o)[v];
      if (o.onAdd && o.onAdd(v) === false) return;
      if (url) window.open(url, '_blank', 'noopener'); else calendarFile(o);
    } });
    return { open: h.open, close: h.close, destroy: function () { h.destroy(); m.remove(); } };
  }

  function build(d, o) {
    var p = el('section', 'tx-stage tx-final'), box = el('div', 'tx-final__in');
    var tick = el('span', 'tx-final__tick'); tick.setAttribute('aria-hidden', 'true');
    tick.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    var first = (d.name || '').trim().split(/\s+/)[0];
    var h = el('h2', '', 'Your seat is reserved' + (first ? ', ' + first : '')); h.tabIndex = -1;
    var msg = el('p', 'tx-final__msg', d.email ? 'Your ticket and QR code have been sent to ' + d.email + '. Please present the code at registration.' : 'Your ticket and QR code have been sent by email.');
    var tk = el('div', 'tx-final__ticket'), t = el('div', 'tx-ticket'), m = el('div', 'tx-ticket__main'), stub = el('div', 'tx-ticket__stub');
    var logo = el('div', 'tx-ticket__logo'); logo.setAttribute('role', 'img'); logo.setAttribute('aria-label', 'TEDxAteneodeManilaU'); m.appendChild(logo);
    if (d.name) m.appendChild(el('strong', 'tx-ticket__name', d.name));
    var dl = el('dl', 'tx-ticket__rows');
    [['Date', o.when], ['Venue', o.where], ['Reference', d.reference]].forEach(function (r) { if (!r[1]) return; var x = el('div'); x.append(el('dt', '', r[0]), el('dd', '', r[1])); dl.appendChild(x); });
    m.appendChild(dl); Array.prototype.forEach.call(m.children, function (x, i) { x.style.setProperty('--i', i); });
    var st = el('span'); st.appendChild(el('small', '', d.seat ? 'Seat' : 'Admit')); st.appendChild(el('b', '', d.seat || 'One')); stub.appendChild(st);
    t.append(m, stub); tk.appendChild(t);
    var acts = el('div', 'tx-final__acts');
    if (o.start) {
      var cal = el('button', 'tx-btn tx-btn--inverse', 'Add to calendar'); cal.type = 'button';
      acts.appendChild(cal);
      addToCalendar(cal, { title: o.title || 'TEDxAteneodeManilaU', start: o.start, end: o.end, where: o.where, note: d.reference ? 'Registration reference: ' + d.reference : '' });
    }
    if (o.more) { var a = el('a', 'tx-btn tx-btn--quiet', o.more.label); a.href = o.more.href; a.style.setProperty('--i', 1); acts.appendChild(a); }
    box.append(tick, h, msg, tk, acts); p.appendChild(box);
    return { panel: p, heading: h, ticket: t };
  }

  function reserve(form, work, o) {
    form = $(form); o = o || {};
    var btn = form.querySelector('[type="submit"]'), display = form.style.display, timers = [];
    /* Keep the busy state up long enough to read, even when the server answers at once. */
    var ready = Promise.all([work, wait(o.preview ? 0 : 700)]).then(function (r) { return r[0] || {}; });
    if (btn && !o.preview) S.morph(btn, ready, { doneLabel: o.doneLabel || 'Seat reserved', hold: 1100 }).catch(function () {});
    return ready.then(function (d) {
      return wait(o.preview || S.reduced() ? 0 : 650).then(function () {
        if (S.reduced() || !form.animate) return;
        return form.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 260, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).finished;
      }).then(function () {
        var h0 = form.offsetHeight, b = build(d, o), p = b.panel;
        form.getAnimations && form.getAnimations().forEach(function (a) { a.cancel(); });
        form.style.display = 'none'; form.insertAdjacentElement('afterend', p);
        if (!S.reduced() && p.animate) p.animate([{ height: h0 + 'px', opacity: 0 }, { opacity: 1, offset: 0.35 }, { height: p.offsetHeight + 'px', opacity: 1 }], { duration: 800, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
        function play() {
          timers.forEach(clearTimeout); p.classList.remove('is-on'); void p.offsetWidth; p.classList.add('is-on');
          timers = [setTimeout(function () { S.celebrate(b.ticket, { count: 130, spread: 80, into: p }); }, 1130)];
        }
        play();
        b.heading.focus({ preventScroll: true });
        if (!o.preview) setTimeout(function () { p.scrollIntoView({ block: 'center', behavior: S.reduced() ? 'auto' : 'smooth' }); }, 60);
        return {
          panel: p, replay: play, destroy: function () { this.reset(); },
          reset: function () { timers.forEach(clearTimeout); p.remove(); form.style.display = display; }
        };
      });
    }, function (err) {
      S.toaster.error(o.failMessage || 'Your registration could not be sent. Your answers are still here, so please check your connection and try again.');
      throw err;
    });
  }
  Object.assign(S, { reserve: reserve, calendarFile: calendarFile, calendarLinks: calendarLinks, addToCalendar: addToCalendar });
})();


/* Inputs: field, counter, phone, segmented, stepper, slider, rating, otp, resend, fileDrop,
   magnetic, hold, copyButton, burst, scramble, wordRoll, odometer. */
(function () {
  var S = window.TEDxStage;
  function $(sel, root) { return typeof sel === 'string' ? (root || document).querySelector(sel) : sel; }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var uid = 0;
  function id(prefix) { uid += 1; return 'tx-' + prefix + '-' + uid; }
  function live(msg) {
    var d = document.getElementById('tx-live');
    if (!d) { d = document.createElement('div'); d.id = 'tx-live'; d.className = 'tx-sr'; d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); }
    d.textContent = ''; setTimeout(function () { d.textContent = msg; }, 30);
  }
  var ICON_ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.3v.2"/></svg>';
  var ICON_TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="18" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  /* Shared amber error under a field wrapper. Returns true when an error is shown. */
  function setError(wrap, input, msg, nudge) {
    var old = wrap.querySelector(':scope > .tx-err');
    var hint = wrap.getAttribute('data-hint-id');
    if (!msg) {
      if (old) old.remove();
      wrap.removeAttribute('data-invalid'); input.removeAttribute('aria-invalid');
      if (hint) input.setAttribute('aria-describedby', hint); else input.removeAttribute('aria-describedby');
      return false;
    }
    var p = old;
    if (!p) { p = document.createElement('p'); p.className = 'tx-err'; p.id = id('err'); p.innerHTML = ICON_ALERT + '<span></span>'; wrap.appendChild(p); }
    if (p.querySelector('span').textContent !== msg) p.querySelector('span').textContent = msg;
    wrap.setAttribute('data-invalid', ''); input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', (hint ? hint + ' ' : '') + p.id);
    if (nudge) (S.shake || S.nudge)(wrap.querySelector('.tx-tf__box') || input);
    return true;
  }

  /* field(wrapper, {validate(value) -> message, required, label}): floating label, clear button,
     show toggle, a green tick for valid emails, and amber errors shown only after blur. */
  function field(wrap, o) {
    wrap = $(wrap); o = o || {};
    var bin = S.bin(wrap, 'field');
    var input = wrap.querySelector('.tx-tf__input'), box = wrap.querySelector('.tx-tf__box');
    var clear = wrap.querySelector('.tx-tf__clear'), show = wrap.querySelector('.tx-tf__show');
    var hint = wrap.querySelector('.tx-hint'), touched = false;
    if (hint) { if (!hint.id) hint.id = id('hint'); wrap.setAttribute('data-hint-id', hint.id); input.setAttribute('aria-describedby', hint.id); }
    if (!input.placeholder) input.placeholder = ' ';
    var name = (wrap.querySelector('.tx-tf__label') || {}).textContent || 'field';
    if (clear) clear.setAttribute('aria-label', 'Clear ' + name.toLowerCase());
    function check() {
      var v = input.value.trim(), msg = '';
      if (input.matches(':disabled')) return '';
      if (o.validate) msg = o.validate(v) || '';
      else if (!v && (o.required || input.required)) msg = o.emptyMessage || 'Please complete this field to continue.';
      else if (v && input.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) msg = 'Please enter a complete email address, such as name@example.com.';
      return msg;
    }
    function sync() {
      var has = input.value.length > 0;
      wrap.classList.toggle('is-float', has || wrap.hasAttribute('data-float'));
      if (clear) clear.hidden = !has || input.disabled || input.readOnly;
      if (input.type === 'email' || wrap.hasAttribute('data-tick')) {
        var good = has && !check();
        if (good !== wrap.hasAttribute('data-valid')) { if (good) { wrap.setAttribute('data-valid', ''); if (input.type === 'email') live('The email address is valid.'); } else wrap.removeAttribute('data-valid'); }
      }
      if (touched) setError(wrap, input, check(), false);
    }
    bin.on(input, 'input', sync);
    bin.on(wrap, 'focusout', function (e) {
      if (e.relatedTarget && wrap.contains(e.relatedTarget)) return;
      if (!input.value && !touched && !(o.required || input.required)) return;
      setTimeout(function () {
        if (wrap.contains(document.activeElement)) return;
        touched = true; var msg = check(); var had = wrap.hasAttribute('data-invalid');
        setError(wrap, input, msg, !!msg && !had);
      }, 0);
    });
    if (clear) bin.on(clear, 'click', function () { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); });
    if (show) {
      show.setAttribute('aria-pressed', 'false');
      bin.on(show, 'click', function () {
        var on = input.type === 'password'; input.type = on ? 'text' : 'password';
        show.setAttribute('aria-pressed', on); show.textContent = on ? 'Hide' : 'Show'; input.focus();
      });
    }
    if (box) bin.on(box, 'pointerdown', function (e) { if (e.target === box) { e.preventDefault(); input.focus(); } });
    function clean() { touched = false; sync(); setError(wrap, input, '', false); }
    function disable(on) { input.disabled = on !== false; wrap.classList.toggle('is-disabled', input.disabled); if (input.disabled) setError(wrap, input, '', false); sync(); }
    if (input.disabled) wrap.classList.add('is-disabled');
    sync(); bin.onReset(wrap, clean);
    return { el: wrap, input: input, set: function (v) { input.value = v; sync(); }, setError: function (m) { touched = !!m || touched; setError(wrap, input, m || '', !!m); }, disable: disable, destroy: bin.destroy,
      validate: function () { touched = true; var m = check(); setError(wrap, input, m, !!m); return !m; }, reset: function () { input.value = ''; clean(); } };
  }

  /* counter(textarea, {max}): a live "n of max" count that turns amber near the limit,
     nudges when you go over, and grows the textarea with its content. */
  function counter(ta, o) {
    ta = $(ta); o = o || {};
    var bin = S.bin(ta, 'counter');
    var max = o.max || +ta.getAttribute('data-max') || 280, wrap = ta.closest('.tx-tf') || ta.parentNode;
    var c = wrap.querySelector('.tx-tf__count');
    if (!c) { c = document.createElement('p'); c.className = 'tx-tf__count'; wrap.appendChild(c); }
    c.setAttribute('aria-hidden', 'true');
    var sr = document.createElement('span'); sr.className = 'tx-sr'; sr.setAttribute('aria-live', 'polite'); wrap.appendChild(sr);
    var wasOver = false, lastBand = 0;
    function grow() { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; }
    function upd() {
      var n = ta.value.length, left = max - n, near = left <= Math.max(20, Math.round(max * 0.1));
      c.textContent = left >= 0 ? n + ' of ' + max : Math.abs(left) + ' over the limit';
      c.classList.toggle('is-near', near && left >= 0); c.classList.toggle('is-over', left < 0);
      var band = left < 0 ? 3 : left <= 10 ? 2 : near ? 1 : 0;
      if (band !== lastBand) { sr.textContent = band === 3 ? 'You are ' + Math.abs(left) + ' characters over the limit.' : band ? left + ' characters left.' : ''; lastBand = band; }
      if (left < 0 && !wasOver) S.nudge(c);
      wasOver = left < 0;
      grow();
    }
    bin.on(ta, 'input', upd); bin.on(window, 'resize', grow);
    upd(); bin.onReset(ta, upd); bin.add(function () { sr.remove(); });
    return { destroy: bin.destroy, over: function () { return ta.value.length > max; } };
  }

  /* phone(input): formats a Philippine mobile number as "917 123 4567" while you type. */
  function phone(input, o) {
    input = $(input); o = o || {};
    var bin = S.bin(input, 'phone');
    input.setAttribute('inputmode', 'numeric'); input.setAttribute('autocomplete', 'tel-national');
    function fmt(d) { return d.length > 6 ? d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6) : d.length > 3 ? d.slice(0, 3) + ' ' + d.slice(3) : d; }
    bin.on(input, 'input', function () {
      var pos = input.selectionStart || 0, before = input.value.slice(0, pos).replace(/\D/g, '').length;
      var d = input.value.replace(/\D/g, '');
      if (d.indexOf('63') === 0 && d.length > 10) d = d.slice(2);
      if (d.charAt(0) === '0') d = d.slice(1);
      d = d.slice(0, 10);
      var out = fmt(d); input.value = out;
      var i = 0, seen = 0; while (i < out.length && seen < before) { if (/\d/.test(out[i])) seen++; i++; }
      try { input.setSelectionRange(i, i); } catch (e) {}
    });
    /* The two messages can be replaced through o.text, for example for a form in another language. */
    var text = Object.assign({ empty: 'Please enter your mobile number.', wrong: 'Please enter all 10 digits after +63, such as 917 123 4567.' }, o.text);
    return {
      /* The number as it should be stored, for example +639171234567, or an empty string. */
      full: function () { var d = input.value.replace(/\D/g, ''); return d ? '+63' + d : ''; }, destroy: bin.destroy,
      digits: function () { return input.value.replace(/\D/g, ''); },
      check: function (v) { var d = (v == null ? input.value : v).replace(/\D/g, ''); if (!d) return (o.required === false ? '' : text.empty); return /^9\d{9}$/.test(d) ? '' : text.wrong; }
    };
  }

  /* segmented(fieldset): radios drawn as a segmented control with a sliding pill. */
  function segmented(root) {
    root = $(root);
    var bin = S.bin(root, 'segmented', true); var pill = root.querySelector('.tx-seg__pill'), placed = false;
    if (!pill) { pill = document.createElement('span'); pill.className = 'tx-seg__pill'; pill.setAttribute('aria-hidden', 'true'); root.insertBefore(pill, root.firstChild); }
    function place() {
      var on = root.querySelector('input:checked'); if (!on) { pill.style.opacity = '0'; return; }
      var l = on.closest('label'); pill.style.opacity = '1';
      if (!placed) pill.style.transition = 'none';
      pill.style.width = l.offsetWidth + 'px'; pill.style.transform = 'translateX(' + l.offsetLeft + 'px)';
      if (!placed) { void pill.offsetWidth; pill.style.transition = ''; placed = true; }
    }
    bin.on(root, 'change', place); bin.on(window, 'resize', place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { placed = false; place(); });
    place(); bin.onReset(root, place);
    return { place: place, destroy: bin.destroy };
  }

  /* stepper(el, {min, max, value, onChange}): minus, a spinbutton value with rolling digits, plus. */
  function stepper(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'stepper', true);
    var E, min = o.min == null ? 0 : o.min, max = o.max == null ? 9 : o.max;
    var val = el.querySelector('.tx-step__val'), minus = el.querySelector('[data-step="-1"]'), plus = el.querySelector('[data-step="1"]');
    var v = o.value == null ? +(val.getAttribute('aria-valuenow') || min) : o.value;
    val.setAttribute('role', 'spinbutton'); val.tabIndex = 0;
    val.setAttribute('aria-valuemin', min); val.setAttribute('aria-valuemax', max);
    var out = document.createElement('span'); val.textContent = ''; val.appendChild(out);
    function set(n, from) {
      if (from && E.disabled()) return;
      if (n < min || n > max) { S.nudge(val); live(n < min ? 'The smallest number is ' + min + '.' : 'The largest number is ' + max + '.'); return; }
      v = n; S.rollDigits(out, v, 1); out.removeAttribute('aria-label'); out.removeAttribute('role');
      val.setAttribute('aria-valuenow', v); val.setAttribute('aria-valuetext', o.text ? o.text(v) : String(v));
      minus.setAttribute('aria-disabled', v <= min); plus.setAttribute('aria-disabled', v >= max);
      if (from) { E.changed(); if (o.onChange) o.onChange(v); }
    }
    bin.on(minus, 'click', function () { set(v - 1, true); });
    bin.on(plus, 'click', function () { set(v + 1, true); });
    bin.on(val, 'keydown', function (e) {
      var k = e.key, n = k === 'ArrowUp' || k === 'ArrowRight' ? v + 1 : k === 'ArrowDown' || k === 'ArrowLeft' ? v - 1 : k === 'Home' ? min : k === 'End' ? max : null;
      if (n === null) return; e.preventDefault(); if (n !== v) set(n, true); else S.nudge(val);
    });
    var first = v; set(v, false);
    E = S.entry(el, bin, o, { read: function () { return v; }, form: function () { return String(v); }, restore: function () { set(first, false); }, focus: function () { return val; }, controls: function () { return [val]; } });
    return E.join({ get value() { return v; }, get: function () { return v; }, set: function (n) { set(n, false); E.write(); } });
  }

  /* toggle(button, {name, value, on, onChange}): a role="switch" button that also submits. When it is on,
     the form receives name=value (value is "yes" unless you set it). When it is off, nothing is sent. */
  function toggle(btn, o) {
    btn = $(btn); o = o || {};
    var bin = S.bin(btn, 'toggle'), host = btn.parentNode, on = o.on != null ? !!o.on : btn.getAttribute('aria-checked') === 'true', first = on, field = null;
    if (o.name) { field = document.createElement('input'); field.type = 'hidden'; field.name = o.name; field.value = o.value || 'yes'; host.insertBefore(field, btn.nextSibling); bin.add(function () { field.remove(); }); }
    function set(v) { on = !!v; btn.setAttribute('aria-checked', String(on)); if (field) field.disabled = !on || btn.disabled; }
    bin.on(btn, 'click', function () { set(!on); btn.dispatchEvent(new Event('change', { bubbles: true })); if (o.onChange) o.onChange(on); });
    bin.onReset(btn, function () { set(first); }); if (o.disabled) btn.disabled = true; set(on);
    return { el: btn, get value() { return on; }, set: set, reset: function () { set(first); }, disable: function (x) { btn.disabled = x !== false; set(on); }, destroy: bin.destroy };
  }

  /* slider(el, {format(value)}): one or two native range inputs, a filled track and a value
     bubble that follows the thumb on a spring. Two inputs make a range with a minimum gap. */
  function slider(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'slider');
    var ins = $$('input[type="range"]', el), dual = ins.length > 1, bubble = el.querySelector('.tx-slider__bubble');
    var fmt = o.format || function (x) { return String(x); }, gap = o.gap || 0, bx = null, stop = null, first = true;
    if (dual) el.classList.add('tx-slider--dual');
    function pct(inp) { var mn = +inp.min, mx = +inp.max; return (+inp.value - mn) / (mx - mn); }
    function thumbX(inp) { var w = inp.offsetWidth, t = 28; return t / 2 + pct(inp) * (w - t) + inp.offsetLeft; }
    function moveBubble(x) {
      if (!bubble) return;
      var half = bubble.offsetWidth / 2, W = el.offsetWidth, cx = Math.max(half, Math.min(W - half, x));
      bubble.style.left = cx + 'px';
      var tail = x - cx; bubble.style.setProperty('--tail', tail + 'px');
    }
    function upd(active) {
      ins.forEach(function (i) { i.setAttribute('aria-valuetext', fmt(+i.value)); });
      var a = dual ? pct(ins[0]) : 0, b = pct(ins[dual ? 1 : 0]);
      var W = ins[0].offsetWidth, t = 28;
      el.style.setProperty('--a', dual ? ((t / 2 + a * (W - t)) / W * 100) + '%' : '0%');
      el.style.setProperty('--b', ((t / 2 + b * (W - t)) / W * 100) + '%');
      if (!bubble) return;
      bubble.textContent = dual ? fmt(+ins[0].value) + ' to ' + fmt(+ins[1].value) : fmt(+ins[0].value);
      var target = dual ? (thumbX(ins[0]) + thumbX(ins[1])) / 2 : thumbX(ins[0]);
      if (first || bx === null) { bx = target; moveBubble(bx); first = false; return; }
      if (stop) stop();
      stop = S.spring(bx, target, function (x) { bx = x; moveBubble(x); }, { k: 420, c: 24 });
    }
    ins.forEach(function (inp, idx) {
      bin.on(inp, 'input', function () {
        if (dual) {
          var lo = ins[0], hi = ins[1];
          if (+lo.value > +hi.value - gap) { if (idx === 0) lo.value = +hi.value - gap; else hi.value = +lo.value + gap; }
          ins.forEach(function (x) { x.style.zIndex = x === inp ? 2 : 1; });
        }
        upd();
      });
      bin.on(inp, 'pointerdown', function () { el.classList.add('is-drag'); });
      bin.on(inp, 'focus', function () { if (dual) ins.forEach(function (x) { x.style.zIndex = x === inp ? 2 : 1; }); });
    });
    bin.on(window, 'pointerup', function () { el.classList.remove('is-drag'); });
    bin.on(window, 'resize', function () { first = true; upd(); });
    upd(); bin.onReset(el, function () { first = true; upd(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { first = true; upd(); });
    return { update: upd, destroy: bin.destroy };
  }

  /* rating(el, {labels, onChange}): five native radios drawn as stars. Arrow keys move,
     hover previews, and the chosen stars fill on a spring with a short label. */
  function rating(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'rating');
    var labels = o.labels || ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
    var stars = $$('.tx-rate__star', el), say = el.querySelector('.tx-rate__say'), cur = 0;
    function paint(n, pop) {
      stars.forEach(function (s, i) {
        s.classList.toggle('is-on', i < n);
        s.classList.remove('is-pop');
        if (pop && i < n && !S.reduced()) { s.style.setProperty('--i', i); void s.offsetWidth; s.classList.add('is-pop'); }
      });
    }
    function sayIt(n) { if (!say) return; say.innerHTML = ''; if (!n) return; var sp = document.createElement('span'); sp.textContent = labels[n - 1]; say.appendChild(sp); }
    stars.forEach(function (s, i) {
      var inp = s.querySelector('input');
      bin.on(inp, 'change', function () { if (!inp.checked) return; cur = i + 1; paint(cur, true); sayIt(cur); if (o.onChange) o.onChange(cur, labels[i]); });
      bin.on(s, 'pointerenter', function (e) { if (e.pointerType !== 'mouse') return; el.classList.add('is-preview'); stars.forEach(function (x, j) { x.classList.toggle('is-hover', j <= i); }); sayIt(i + 1); });
    });
    var row = el.querySelector('.tx-rate__stars');
    bin.on(row, 'pointerleave', function () { el.classList.remove('is-preview'); stars.forEach(function (x) { x.classList.remove('is-hover'); }); sayIt(cur); });
    function read() { var pre = el.querySelector('input:checked'); cur = pre ? stars.indexOf(pre.closest('.tx-rate__star')) + 1 : 0; paint(cur, false); sayIt(cur); }
    read(); bin.onReset(el, read);
    return { destroy: bin.destroy, get: function () { return cur; } };
  }

  /* otp(el, {length, onComplete(code) -> boolean | Promise<boolean>, errorMessage}):
     one digit per box, auto-advance, paste fills every box, Backspace moves back.
     Right: the boxes fold into a green "Verified" pill. Wrong: an amber shake and a sentence. */
  function otp(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'otp', true);
    var E, text = Object.assign({ label: 'Verification code', done: 'Verified', said: 'The code is correct.' }, o.text);
    var n = o.length || 6, wrap = el.querySelector('.tx-otp__boxes');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'tx-otp__boxes'; el.insertBefore(wrap, el.firstChild); }
    wrap.setAttribute('role', 'group'); if (!wrap.getAttribute('aria-label')) wrap.setAttribute('aria-label', text.label + ', ' + n + ' digits');
    wrap.innerHTML = '';
    var boxes = [];
    for (var i = 0; i < n; i++) {
      var b = document.createElement('input'); b.className = 'tx-otp__box'; b.type = 'text'; b.inputMode = 'numeric'; b.maxLength = n; b.style.setProperty('--i', i);
      b.setAttribute('autocomplete', i === 0 ? 'one-time-code' : 'off'); b.setAttribute('aria-label', 'Digit ' + (i + 1) + ' of ' + n); b.setAttribute('pattern', '[0-9]*');
      wrap.appendChild(b); boxes.push(b);
    }
    var done = el.querySelector('.tx-otp__done');
    if (!done) { done = document.createElement('div'); done.className = 'tx-otp__done'; done.setAttribute('aria-hidden', 'true'); done.innerHTML = ICON_TICK.replace('pathLength="18"', 'pathLength="22"') + '<span></span>'; wrap.appendChild(done); }
    if (done.querySelector('span')) done.querySelector('span').textContent = text.done;
    var msg = el.querySelector('.tx-otp__msg');
    function code() { return boxes.map(function (b) { return b.value; }).join(''); }
    function fill(from, digits) {
      for (var j = 0; j < digits.length && from + j < n; j++) { boxes[from + j].value = digits[j]; boxes[from + j].classList.add('is-set'); }
      var next = Math.min(n - 1, from + digits.length); boxes[next].focus(); boxes[next].select();
      if (code().length === n) submit();
    }
    function clearErr() { if (el.getAttribute('data-state') === 'error') { el.removeAttribute('data-state'); if (msg) msg.hidden = true; boxes.forEach(function (b) { b.removeAttribute('aria-invalid'); }); } }
    function submit() {
      var c = code(); E.changed(true); el.setAttribute('data-state', 'busy'); boxes.forEach(function (b) { b.readOnly = true; });
      Promise.resolve(o.onComplete ? o.onComplete(c) : true).then(function (ok) {
        boxes.forEach(function (b) { b.readOnly = false; });
        if (ok) {
          var r = wrap.getBoundingClientRect(), mid = r.left + r.width / 2;
          boxes.forEach(function (b) { var br = b.getBoundingClientRect(); b.style.setProperty('--dx', (mid - (br.left + br.width / 2)) + 'px'); b.tabIndex = -1; b.blur(); });
          el.setAttribute('data-state', 'ok'); live(text.said);
          if (msg) msg.hidden = true;
        } else {
          el.setAttribute('data-state', 'error'); S.shake(wrap);
          if (msg) { msg.hidden = false; var sp = msg.querySelector('span'); if (sp) sp.textContent = o.errorMessage || 'The code does not match the one sent to you. Please check your email and try again.'; }
          boxes.forEach(function (b) { b.setAttribute('aria-invalid', 'true'); b.classList.remove('is-set'); });
          setTimeout(function () { boxes.forEach(function (b) { b.value = ''; }); boxes[0].focus(); }, 420);
        }
      });
    }
    if (msg) { msg.hidden = true; msg.setAttribute('role', 'alert'); }
    boxes.forEach(function (b, idx) {
      bin.on(b, 'input', function () {
        clearErr();
        var d = b.value.replace(/\D/g, '');
        if (!d) { b.value = ''; b.classList.remove('is-set'); return; }
        if (d.length > 1) { b.value = ''; fill(idx, d.slice(0, n - idx)); return; }
        b.value = d; b.classList.add('is-set');
        if (idx < n - 1) { boxes[idx + 1].focus(); boxes[idx + 1].select(); }
        if (code().length === n) submit();
      });
      bin.on(b, 'paste', function (e) {
        var t = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '');
        if (!t) return; e.preventDefault(); clearErr(); fill(t.length >= n ? 0 : idx, t.slice(0, n));
      });
      bin.on(b, 'keydown', function (e) {
        if (e.key === 'Backspace' && !b.value && idx > 0) { e.preventDefault(); var p = boxes[idx - 1]; p.value = ''; p.classList.remove('is-set'); p.focus(); }
        else if (e.key === 'ArrowLeft' && idx > 0) { e.preventDefault(); boxes[idx - 1].focus(); boxes[idx - 1].select(); }
        else if (e.key === 'ArrowRight' && idx < n - 1) { e.preventDefault(); boxes[idx + 1].focus(); boxes[idx + 1].select(); }
      });
      bin.on(b, 'focus', function () { b.select(); });
    });
    function clear(focus) { el.removeAttribute('data-state'); if (msg) msg.hidden = true; boxes.forEach(function (b) { b.value = ''; b.tabIndex = 0; b.classList.remove('is-set'); b.removeAttribute('aria-invalid'); }); if (focus) boxes[0].focus(); }
    E = S.entry(el, bin, o, { read: function () { return code().length === n ? code() : ''; }, form: code, restore: function () { clear(false); }, message: 'Please enter all ' + n + ' digits of the code.',
      focus: function () { return boxes.filter(function (b) { return !b.value; })[0] || boxes[0]; }, target: function () { return wrap; }, controls: function () { return boxes; } });
    var api = E.join({ get value() { return code(); }, code: code });
    api.reset = function () { clear(true); E.write(); E.setError(''); };
    return api;
  }

  /* resend(button, {seconds, onSend}): "Send a new code" that waits before it can be used again. */
  function resend(btn, o) {
    btn = $(btn); o = o || {};
    var bin = S.bin(btn, 'resend');
    var secs = o.seconds || 30, label = btn.textContent, timer = null;
    function tick(left) {
      if (left <= 0) { btn.setAttribute('aria-disabled', 'false'); btn.textContent = label; return; }
      btn.setAttribute('aria-disabled', 'true'); btn.textContent = label + ' in ' + left + 's';
      timer = setTimeout(function () { tick(left - 1); }, 1000);
    }
    bin.on(btn, 'click', function () {
      if (btn.getAttribute('aria-disabled') === 'true') return;
      if (o.onSend) o.onSend(); live('A new code has been sent. You may request another in ' + secs + ' seconds.');
      clearTimeout(timer); tick(secs);
    });
    if (o.start) tick(secs);
    bin.add(function () { clearTimeout(timer); btn.textContent = label; });
    return { stop: function () { clearTimeout(timer); tick(0); }, destroy: bin.destroy };
  }

  /* fileDrop(el, {accept, maxBytes, maxFiles, upload, name, required, text}): a drop zone that lifts on
     drag, lists each file and explains wrong types or large files in amber.
     Without upload, the chosen files stay in the native file input, so the form submits them.
     With upload(file, { progress(0..1), signal }) -> Promise<string>, each file is sent at once. The bar
     follows progress(), "Uploaded" appears only after the promise resolves, and a rejected promise
     offers "Try again". The resolved string, such as a file id, is what the form then submits. */
  function size(b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace(/\.0$/, '') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  function fileDrop(el, o) {
    el = $(el); o = o || {};
    var zone = el.querySelector('.tx-drop'), input = zone.querySelector('input[type="file"]'), name = o.name || input.name, list = el.querySelector('.tx-files');
    var bin = S.bin(el, 'fileDrop'), E, items = [], depth = 0, accept = o.accept || ['image/jpeg', 'image/png', 'image/webp'], max = o.maxBytes || 5 * 1048576, most = o.maxFiles || (input.multiple ? Infinity : 1);
    var kinds = accept.map(function (a) { return { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP', 'application/pdf': 'PDF' }[a] || a.replace(/^.*[/.]/, '').toUpperCase(); });
    var allowed = kinds.length > 1 ? kinds.slice(0, -1).join(', ') + ' or ' + kinds[kinds.length - 1] : kinds[0];
    /* Every word shown can be replaced through o.text. */
    var text = Object.assign({ ready: 'Selected', busy: 'Uploading', done: 'Uploaded', failed: 'Not uploaded', retry: 'Try again',
      wrongType: function (f, ext) { return 'This file is ' + (ext ? 'in ' + ext + ' format' : 'in a format we cannot read') + ', so please choose one in ' + allowed + ' format.'; },
      tooLarge: function (f, s, m) { return 'This file is ' + s + ', so please choose one that is no larger than ' + m + '.'; },
      tooMany: function (n) { return n === 1 ? 'Please choose one file only.' : 'Please choose no more than ' + n + ' files.'; },
      waiting: 'Please wait until every file has been uploaded.', retryFirst: 'A file could not be uploaded, so please try again or remove it.', empty: 'Please choose a file.' }, o.text);
    if (!list) { list = document.createElement('ul'); list.className = 'tx-files'; el.appendChild(list); bin.add(function () { list.remove(); }); }
    input.setAttribute('accept', accept.join(','));
    if (name && o.upload) input.removeAttribute('name'); else if (name) input.name = name;
    function matches(f) { var n = f.name.toLowerCase(); return accept.some(function (a) { return a.charAt(0) === '.' ? n.slice(-a.length) === a.toLowerCase() : /\/\*$/.test(a) ? f.type.indexOf(a.slice(0, -1)) === 0 : f.type === a; }); }
    /* Keeps the native input in step with the list, which is what makes a normal submit send the files. */
    function store() {
      if (o.upload) { input.value = ''; return; }
      try { var d = new DataTransfer(); items.forEach(function (it) { d.items.add(it.file); }); input.files = d.files; } catch (e) { /* very old browsers keep the last selection only */ }
    }
    function changed() { store(); E.changed(); if (o.onFiles) o.onFiles(items.map(function (it) { return it.file; })); }
    function add(f) {
      var li = document.createElement('li'), isImg = /^image\//.test(f.type), url = null, it = { file: f, state: o.upload ? 'busy' : 'ready', result: '', stop: null }; li.className = 'tx-file';
      li.innerHTML = '<span class="tx-file__thumb" aria-hidden="true">' + (isImg ? '' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>') + '</span>' +
        '<span class="tx-file__main"><span class="tx-file__name"></span><span class="tx-file__meta"><span class="tx-file__size"></span><span class="tx-file__state"></span></span>' + (o.upload ? '<span class="tx-file__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></span>' : '') + '</span>' +
        '<button class="tx-btn tx-btn--secondary tx-btn--sm tx-file__retry" type="button" hidden></button>' +
        '<button class="tx-file__x" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
      var bar = li.querySelector('.tx-file__bar'), x = li.querySelector('.tx-file__x'), again = li.querySelector('.tx-file__retry'), st = li.querySelector('.tx-file__state');
      li.querySelector('.tx-file__name').textContent = f.name; li.querySelector('.tx-file__size').textContent = size(f.size);
      x.setAttribute('aria-label', 'Remove ' + f.name); again.textContent = text.retry; again.setAttribute('aria-label', text.retry + ': ' + f.name);
      if (bar) bar.setAttribute('aria-label', text.busy + ' ' + f.name);
      if (isImg && window.URL && URL.createObjectURL) { url = URL.createObjectURL(f); li.querySelector('.tx-file__thumb').style.backgroundImage = 'url("' + url + '")'; }
      function paint(state) {
        it.state = state; li.setAttribute('data-state', state); li.classList.toggle('is-done', state === 'done'); again.hidden = state !== 'failed';
        st.innerHTML = (state === 'done' ? ICON_TICK.replace('stroke-width="2.4"', 'stroke-width="2.6"') : state === 'failed' ? ICON_ALERT : '') + '<span></span>'; st.lastChild.textContent = text[state];
      }
      function progress(v) { v = Math.max(0, Math.min(1, v || 0)); bar.querySelector('i').style.setProperty('--v', v); bar.setAttribute('aria-valuenow', Math.round(v * 100)); }
      function send() {
        var ctl = it.stop = new AbortController(); paint('busy'); progress(0); live(text.busy + ' ' + f.name + '.');
        Promise.resolve().then(function () { return o.upload(f, { signal: ctl.signal, progress: function (v) { if (it.stop === ctl && it.state === 'busy') progress(v); } }); }).then(function (r) {
          if (it.stop !== ctl || ctl.signal.aborted) return; it.result = r == null ? f.name : String(r); progress(1); paint('done'); live(text.done + ': ' + f.name + '.'); E.changed();
        }, function (e) {
          if (it.stop !== ctl || ctl.signal.aborted) return; paint('failed'); live(text.failed + ': ' + f.name + '.'); E.changed(); if (o.onError) o.onError(e, f);
        });
      }
      it.free = function () { if (it.stop) it.stop.abort(); if (url) URL.revokeObjectURL(url); };
      it.drop = function () { it.free(); li.remove(); };
      again.addEventListener('click', function () { send(); x.focus(); });
      x.addEventListener('click', function () {
        if (E.disabled()) return;
        var next = li.nextElementSibling || li.previousElementSibling, nb = next && next.querySelector('.tx-file__x');
        items.splice(items.indexOf(it), 1); li.classList.add('is-leaving'); live(f.name + ' has been removed.');
        setTimeout(it.drop, S.reduced() ? 0 : 180); (nb || input).focus(); changed();
      });
      items.push(it); list.appendChild(li); if (o.upload) send(); else paint('ready');
    }
    function take(files) {
      files = Array.prototype.slice.call(files || []); if (!files.length || E.disabled()) return;
      var good = [], bad = '';
      files.forEach(function (f) {
        var ext = /\.([a-z0-9]{1,5})$/i.exec(f.name);
        if (!matches(f)) bad = bad || text.wrongType(f, ext ? ext[1].toUpperCase() : '');
        else if (f.size > max) bad = bad || text.tooLarge(f, size(f.size), size(max));
        else good.push(f);
      });
      if (most === 1 && good.length) { if (good.length > 1) bad = bad || text.tooMany(1); good = good.slice(0, 1); items.splice(0).forEach(function (it) { it.drop(); }); }
      else if (items.length + good.length > most) { bad = bad || text.tooMany(most); good = good.slice(0, most - items.length); }
      good.forEach(add); if (good.length) changed(); else store();
      E.setError(bad); if (bad) S.shake(zone);
    }
    bin.on(input, 'change', function (e) { e.stopPropagation(); take(input.files); });
    bin.on(zone, 'dragenter', function (e) { e.preventDefault(); if (E.disabled()) return; depth++; zone.classList.add('is-over'); });
    bin.on(zone, 'dragover', function (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = E.disabled() ? 'none' : 'copy'; });
    bin.on(zone, 'dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) zone.classList.remove('is-over'); });
    bin.on(zone, 'drop', function (e) { e.preventDefault(); depth = 0; zone.classList.remove('is-over'); take(e.dataTransfer && e.dataTransfer.files); });
    var need = o.required || input.required; input.required = false;
    E = S.entry(el, bin, { name: o.upload ? name : '', required: need, disabled: o.disabled || input.disabled, emptyMessage: o.emptyMessage || text.empty,
      validate: function (v) {
        if (items.some(function (it) { return it.state === 'busy'; })) return text.waiting;
        if (items.some(function (it) { return it.state === 'failed'; })) return text.retryFirst;
        return o.validate ? o.validate(v) : '';
      } },
    { read: function () { return items.map(function (it) { return it.file; }); }, form: function () { return items.filter(function (it) { return it.state === 'done'; }).map(function (it) { return it.result; }); },
      restore: function () { items.splice(0).forEach(function (it) { it.drop(); }); store(); }, focus: function () { return input; }, target: function () { return zone; } });
    bin.add(function () { items.splice(0).forEach(function (it) { it.drop(); }); input.required = !!need; if (name) input.name = name; });
    return E.join({ get value() { return items.map(function (it) { return it.file; }); }, add: take, results: function () { return items.map(function (it) { return it.result; }); }, busy: function () { return items.some(function (it) { return it.state === 'busy'; }); } });
  }

  /* magnetic(btn, {strength, radius}): the button drifts toward a nearby pointer and springs home. */
  function magnetic(btn, o) {
    btn = $(btn); o = o || {};
    var bin = S.bin(btn, 'magnetic');
    var strength = o.strength || 0.28, radius = o.radius || 90, cap = o.max || 10, x = 0, y = 0, stop = null, near = false;
    if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return { destroy: function () {} };
    btn.classList.add('tx-btn--magnet');
    function put(nx, ny) { x = nx; y = ny; btn.style.translate = nx.toFixed(2) + 'px ' + ny.toFixed(2) + 'px'; }
    function home() {
      near = false; if (stop) stop(); var sx = x, sy = y;
      stop = S.spring(1, 0, function (t) { put(sx * t, sy * t); }, { k: 300, c: 18 });
    }
    function move(e) {
      if (S.reduced()) return;
      var r = btn.getBoundingClientRect(), cx = r.left + r.width / 2 - x, cy = r.top + r.height / 2 - y;
      var dx = e.clientX - cx, dy = e.clientY - cy;
      var inX = Math.abs(dx) < r.width / 2 + radius, inY = Math.abs(dy) < r.height / 2 + radius;
      if (inX && inY) {
        near = true; if (stop) { stop(); stop = null; }
        put(Math.max(-cap, Math.min(cap, dx * strength)), Math.max(-cap * 0.6, Math.min(cap * 0.6, dy * strength)));
      } else if (near) home();
    }
    bin.on(document, 'pointermove', move);
    bin.on(document, 'pointerleave', function () { if (near) home(); });
    bin.add(function () { if (stop) stop(); put(0, 0); });
    return { destroy: bin.destroy };
  }

  /* hold(btn, {ms, onConfirm, hint}): press and hold to confirm. A fill sweeps across while held;
     letting go early springs it back. Space and Enter work the same way. */
  function hold(btn, o) {
    btn = $(btn); o = o || {};
    var bin = S.bin(btn, 'hold');
    var ms = o.ms || 1500, t = null, busy = false;
    btn.classList.add('tx-btn--hold'); btn.style.setProperty('--hold', ms + 'ms');
    var hint = document.createElement('span'); hint.className = 'tx-sr'; hint.id = id('hold'); hint.textContent = o.hint || 'Press and hold for ' + (ms / 1000) + ' seconds to confirm.';
    btn.appendChild(hint); btn.setAttribute('aria-describedby', hint.id);
    function start(e) {
      if (busy || btn.classList.contains('is-done')) return;
      if (e && e.type === 'pointerdown') { if (e.button !== 0) return; try { btn.setPointerCapture(e.pointerId); } catch (x) {} }
      busy = true; btn.classList.add('is-holding');
      t = setTimeout(function () { busy = false; btn.classList.remove('is-holding'); btn.classList.add('is-done'); if (o.onConfirm) o.onConfirm(btn); }, ms);
    }
    function end() { if (!busy) return; busy = false; clearTimeout(t); btn.classList.remove('is-holding'); }
    bin.on(btn, 'pointerdown', start);
    bin.on(btn, 'pointerup', end); bin.on(btn, 'pointercancel', end); bin.on(btn, 'lostpointercapture', end);
    bin.on(btn, 'keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } else if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); });
    bin.on(btn, 'keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') end(); });
    bin.on(btn, 'blur', end);
    bin.on(btn, 'contextmenu', function (e) { e.preventDefault(); });
    bin.add(function () { clearTimeout(t); hint.remove(); });
    return { destroy: bin.destroy, reset: function () { btn.classList.remove('is-done', 'is-holding'); } };
  }

  /* copyButton(btn, text, {doneLabel, ms}): copies, swaps the icon to a tick and the label to
     "Copied", then returns. Markup: .tx-swap (two svgs) and .tx-swap-label (two spans). */
  function copyButton(btn, text, o) {
    btn = $(btn); o = o || {};
    var bin = S.bin(btn, 'copyButton');
    var back = null, lab = btn.querySelector('.tx-swap-label');
    if (lab && o.doneLabel) lab.lastElementChild.textContent = o.doneLabel;
    bin.on(btn, 'click', function () {
      var val = typeof text === 'function' ? text() : text;
      var p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(val) : Promise.reject();
      p.catch(function () { var ta = document.createElement('textarea'); ta.value = val; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); });
      btn.classList.add('is-swapped'); live(o.said || 'The link has been copied.');
      clearTimeout(back); back = setTimeout(function () { btn.classList.remove('is-swapped'); }, o.ms || 1800);
    });
    return { destroy: bin.destroy };
  }

  /* burst(btn, {count}): a small burst of red and white dots from the middle of an element. */
  function burst(btn, o) {
    btn = $(btn); o = o || {};
    if (S.reduced()) return;
    var r = btn.getBoundingClientRect(), host = document.createElement('span'), n = o.count || 12;
    var at = btn.querySelector('svg') ? btn.querySelector('svg').getBoundingClientRect() : r;
    host.className = 'tx-burst'; host.setAttribute('aria-hidden', 'true');
    host.style.left = (at.left + at.width / 2) + 'px'; host.style.top = (at.top + at.height / 2) + 'px';
    for (var i = 0; i < n; i++) {
      var d = document.createElement('i'), ang = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.4, dist = 22 + Math.random() * 16;
      host.appendChild(d);
      if (d.animate) d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: 'translate(' + (Math.cos(ang) * dist).toFixed(1) + 'px,' + (Math.sin(ang) * dist).toFixed(1) + 'px) scale(0.2)', opacity: 0 }], { duration: 520 + Math.random() * 160, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
    }
    document.body.appendChild(host); setTimeout(function () { host.remove(); }, 800);
  }

  /* scramble(el, {ms, stagger}): letters resolve from random glyphs, left to right. */
  var GLYPHS = { up: 'ABCDEFGHJKLMNPRSTUVXYZ', low: 'abcdeghknopqrsuvxyz', num: '0123456789', sym: '-+=/:' };
  function glyph(ch) { var set = /[A-Z]/.test(ch) ? GLYPHS.up : /[a-z]/.test(ch) ? GLYPHS.low : /\d/.test(ch) ? GLYPHS.num : GLYPHS.sym; return set[(Math.random() * set.length) | 0]; }
  function scramble(el, o) {
    el = $(el); o = o || {};
    var text = el.getAttribute('data-text') || el.textContent.trim();
    el.setAttribute('data-text', text); el.setAttribute('aria-label', text); el.classList.add('tx-scr');
    if (el._txScr) cancelAnimationFrame(el._txScr);
    if (S.reduced()) { el.textContent = text; el.removeAttribute('aria-label'); return { replay: function () {} }; }
    el.innerHTML = '';
    var cells = [];
    text.split(' ').forEach(function (word, wi) {
      if (wi) el.appendChild(document.createTextNode(' '));
      var w = document.createElement('span'); w.className = 'tx-scr__w'; w.setAttribute('aria-hidden', 'true'); el.appendChild(w);
      word.split('').forEach(function (ch) {
        var c = document.createElement('span'); c.className = 'tx-scr__c';
        c.innerHTML = '<span class="tx-scr__f"></span><span class="tx-scr__g"></span>';
        c.firstChild.textContent = ch; c.lastChild.textContent = glyph(ch); w.appendChild(c); cells.push(c);
      });
    });
    var stagger = o.stagger || Math.max(24, Math.min(60, (o.ms || 1100) / cells.length)), t0 = performance.now() + (o.delay || 0), lastSwap = 0;
    function frame(now) {
      var all = true, swap = now - lastSwap > 55; if (swap) lastSwap = now;
      cells.forEach(function (c, i) {
        if (c.classList.contains('is-done')) return;
        if (now - t0 >= 240 + i * stagger) { c.classList.add('is-done'); return; }
        all = false; if (swap) c.lastChild.textContent = glyph(c.firstChild.textContent);
      });
      if (!all) el._txScr = requestAnimationFrame(frame);
    }
    el._txScr = requestAnimationFrame(frame);
    return { replay: function () { el.textContent = text; scramble(el, o); } };
  }

  /* wordRoll(el, words, {ms, cycles}): rotates words in place while the box width springs to
     fit. Stops after a couple of cycles, pauses off screen, and stays still under reduced motion. */
  function wordRoll(el, words, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'wordRoll', true);
    var ms = o.ms || 2400, cycles = o.cycles == null ? 2 : o.cycles, i = 0, steps = 0, timer = null, visible = true;
    el.classList.add('tx-wroll'); el.innerHTML = '';
    var sr = document.createElement('span'); sr.className = 'tx-sr'; sr.textContent = words[0];
    el.parentNode.insertBefore(sr, el); el.setAttribute('aria-hidden', 'true');
    var spans = words.map(function (w, j) { var s = document.createElement('span'); s.textContent = w; if (j === 0) s.className = 'is-in'; el.appendChild(s); return s; });
    function fit() { el.style.width = spans[i].offsetWidth + 'px'; }
    function next() {
      if (!visible || document.hidden) { timer = setTimeout(next, ms); return; }
      var cur = spans[i]; i = (i + 1) % spans.length; steps++;
      cur.classList.remove('is-in'); cur.classList.add('is-out');
      var nx = spans[i]; nx.classList.remove('is-out'); void nx.offsetWidth; nx.classList.add('is-in');
      setTimeout(function () { cur.classList.remove('is-out'); }, 560);
      fit();
      if (cycles && steps >= cycles * spans.length) return;
      timer = setTimeout(next, ms);
    }
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }); io.observe(el); bin.add(function () { io.disconnect(); }); }
    bin.add(function () { clearTimeout(timer); sr.remove(); });
    if (!S.reduced()) timer = setTimeout(next, ms);
    return { destroy: bin.destroy, stop: function () { clearTimeout(timer); }, replay: function () { clearTimeout(timer); steps = 0; if (!S.reduced()) timer = setTimeout(next, 300); } };
  }

  /* odometer(el, value, {from}): formats with commas and rolls each digit column to the value. */
  function odometer(el, value, o) {
    el = $(el); o = o || {};
    var s = Math.round(value).toLocaleString('en-US');
    el.classList.add('tx-odo'); el.setAttribute('aria-label', s); el.setAttribute('role', 'img');
    var shape = s.replace(/\d/g, '0');
    var fresh = el.getAttribute('data-shape') !== shape;
    if (fresh) {
      el.setAttribute('data-shape', shape); el.innerHTML = '';
      var di = 0, digits = s.replace(/\D/g, '').length;
      s.split('').forEach(function (ch) {
        if (/\d/.test(ch)) {
          var dg = document.createElement('span'); dg.className = 'tx-dg'; dg.setAttribute('aria-hidden', 'true'); dg.style.setProperty('--i', digits - 1 - di); di++;
          var col = document.createElement('span'); for (var n = 0; n < 10; n++) { var b = document.createElement('b'); b.textContent = n; col.appendChild(b); }
          col.style.transform = 'translateY(0)'; dg.appendChild(col); el.appendChild(dg);
        } else { var sep = document.createElement('span'); sep.className = 'tx-odo__sep'; sep.setAttribute('aria-hidden', 'true'); sep.textContent = ch; el.appendChild(sep); }
      });
    }
    var cols = $$('.tx-dg > span', el), ds = s.replace(/\D/g, '');
    function go() { cols.forEach(function (c, k) { c.style.transform = 'translateY(-' + ds[k] + 'em)'; }); }
    if (fresh && !S.reduced()) { void el.offsetWidth; requestAnimationFrame(function () { requestAnimationFrame(go); }); } else go();
    return el;
  }

  Object.assign(S, { toggle: toggle, field: field, counter: counter, phone: phone, segmented: segmented, stepper: stepper, slider: slider, rating: rating,
    otp: otp, resend: resend, fileDrop: fileDrop, magnetic: magnetic, hold: hold, copyButton: copyButton, burst: burst,
    scramble: scramble, wordRoll: wordRoll, odometer: odometer });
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

/* Pickers. Every one takes { name, required, disabled, emptyMessage, validate, onChange } and returns
   { value, set, reset, disable, validate, setError, destroy }. With a name, the answer is submitted
   with the form: dates as 2027-04-17 and times as 14:30.
   datePicker(field, {min, max, value, inline, month, placeholder, note})
   dateRangePicker(field, {min, max, value: [from, to], quick, text})   submits name_from and name_to
   timeSlots(el), timeField(el, {step, value})
   select(el)                          built over a native <select>, which keeps the value
   combobox(el, {options, noun, strict})
   tags(el, {options, max, noun, text})   submits one entry per choice */
(function () {
  var S = window.TEDxStage || (window.TEDxStage = {});
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var WD = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  var SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
  var ICON = {
    cal: SVG + '<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
    chev: SVG.replace('aria-hidden', 'class="tx-pk-chev" aria-hidden') + '<path d="M6.5 9.5l5.5 5.5 5.5-5.5"/></svg>',
    left: SVG + '<path d="M14.5 6l-6 6 6 6"/></svg>',
    right: SVG + '<path d="M9.5 6l6 6-6 6"/></svg>',
    check: SVG.replace('aria-hidden', 'class="tx-pk-opt__check" aria-hidden').replace('1.9', '2.4') + '<path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    clock: SVG + '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
    x: SVG.replace('1.9', '2.2') + '<path d="M7.5 7.5l9 9M16.5 7.5l-9 9"/></svg>',
    search: SVG + '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/></svg>'
  };
  var uid = 0;
  function nid(p) { return 'tx-pk-' + p + '-' + (++uid); }
  function $(s, r) { return typeof s === 'string' ? (r || document).querySelector(s) : s; }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function reduced() { return S.reduced ? S.reduced() : false; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function nudge(el) { if (S.nudge && !reduced()) S.nudge(el); }
  function replay(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  /* ── Dates (local calendar days, no time of day) ─────────────────── */
  function d0(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function today() { return d0(new Date()); }
  function parse(v) {
    if (!v) return null; if (v instanceof Date) return d0(v);
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(v); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null;
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function cmp(a, b) { return (a.getFullYear() - b.getFullYear()) * 10000 + (a.getMonth() - b.getMonth()) * 100 + (a.getDate() - b.getDate()); }
  function same(a, b) { return !!(a && b) && cmp(a, b) === 0; }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function som(d) { return new Date(d.getFullYear(), d.getMonth(), 1); }
  function addMonths(d, n) {
    var t = new Date(d.getFullYear(), d.getMonth() + n, 1), last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate();
    return new Date(t.getFullYear(), t.getMonth(), Math.min(d.getDate(), last));
  }
  function fmt(d) { return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function nights(s, e) { return Math.round((new Date(e.getFullYear(), e.getMonth(), e.getDate(), 12) - new Date(s.getFullYear(), s.getMonth(), s.getDate(), 12)) / 864e5); }
  function fmtRange(s, e) {
    var y = s.getFullYear() === e.getFullYear(), m = y && s.getMonth() === e.getMonth();
    var a = m ? s.getDate() : s.getDate() + ' ' + MONTHS[s.getMonth()] + (y ? '' : ' ' + s.getFullYear());
    return a + ' to ' + e.getDate() + ' ' + MONTHS[e.getMonth()] + ' ' + e.getFullYear();
  }

  /* ── Shared: polite live region ──────────────────────────────────── */
  var liveEl, liveT;
  function live(msg) {
    if (!liveEl) { liveEl = document.createElement('div'); liveEl.className = 'tx-sr'; liveEl.id = 'tx-pk-live'; liveEl.setAttribute('aria-live', 'polite'); document.body.appendChild(liveEl); }
    clearTimeout(liveT); liveEl.textContent = ''; liveT = setTimeout(function () { liveEl.textContent = msg; }, 80);
  }

  /* ── Shared: popover. Opens under its anchor in the browser's top layer, so no parent can cut
     it off. It flips up when there is no room, stays inside the window, and becomes a bottom
     sheet under 480px when it has .tx-pk-pop--sheet. ─────────────────── */
  var canPop = 'popover' in HTMLElement.prototype;
  var scrimEl, sheetMQ = window.matchMedia ? window.matchMedia('(max-width: 479.98px)') : { matches: false };
  function lift(el) { if (canPop) { el.setAttribute('popover', 'manual'); try { el.showPopover(); } catch (e) { /* already open */ } } }
  function lower(el) { if (canPop) { try { el.hidePopover(); } catch (e) { /* already closed */ } } }
  function scrim() {
    if (!scrimEl || !scrimEl.isConnected) { scrimEl = document.createElement('div'); scrimEl.className = 'tx-pk-scrim'; scrimEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(scrimEl); }
    return scrimEl;
  }
  function Pop(wrap, pop, o) {
    o = o || {}; var open = false, t = null, queued = 0, anchor = o.anchor || wrap;
    function isSheet() { return pop.classList.contains('tx-pk-pop--sheet') && sheetMQ.matches; }
    function place() {
      var st = pop.style, lst = pop.querySelector('.tx-pk-list');
      st.left = st.top = st.minWidth = ''; pop.removeAttribute('data-side');
      if (isSheet()) return;
      var a = anchor.getBoundingClientRect(), vh = window.innerHeight, vw = document.documentElement.clientWidth, gap = 8, edge = 8;
      if (pop.classList.contains('tx-pk-pop--list')) st.minWidth = Math.min(a.width, vw - edge * 2) + 'px';
      if (lst) lst.style.maxHeight = '';
      var h = pop.offsetHeight, below = vh - a.bottom - gap - edge, above = a.top - gap - edge, up = h > below && above > below, room = up ? above : below;
      if (lst && h > room) { lst.style.maxHeight = Math.max(132, lst.offsetHeight - (h - room)) + 'px'; h = pop.offsetHeight; }
      if (up) pop.setAttribute('data-side', 'top');
      var x = Math.max(edge, Math.min(a.left, vw - pop.offsetWidth - edge)), y = up ? a.top - gap - h : a.bottom + gap;
      st.left = Math.round(x) + 'px'; st.top = Math.round(Math.max(edge, Math.min(y, vh - h - edge))) + 'px';
      st.transformOrigin = Math.round(Math.max(0, a.left - x)) + 'px ' + (up ? '100%' : '0');
    }
    function later(e) { if (e && e.type === 'scroll' && pop.contains(e.target)) return; if (!queued) queued = requestAnimationFrame(function () { queued = 0; if (open) place(); }); }
    function onDown(e) { if (!wrap.contains(e.target) && !pop.contains(e.target)) close(false); }
    function focusables() { return $$('button:not([disabled]), [tabindex="0"], input:not([disabled])', pop).filter(function (x) { return x.tabIndex >= 0 && x.getClientRects().length; }); }
    o.bin.on(pop, 'keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
      if (e.key === 'Tab' && o.trap) {
        var f = focusables(); if (!f.length) return;
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
    function listen(on) {
      var k = on ? 'addEventListener' : 'removeEventListener';
      document[k]('pointerdown', onDown, true); window[k]('resize', later); window[k]('scroll', later, true);
    }
    function show() {
      if (open || (o.off && o.off())) return; open = true; clearTimeout(t);
      if (isSheet()) { var sc = scrim(); sc.classList.remove('is-leaving'); lift(sc); void sc.offsetWidth; sc.classList.add('is-on'); }
      pop.hidden = false; lift(pop); place(); void pop.offsetWidth; pop.classList.add('is-open');
      if (o.trigger) o.trigger.setAttribute('aria-expanded', 'true');
      wrap.classList.add('is-open'); listen(true);
      if (o.onOpen) o.onOpen();
    }
    function close(focus) {
      if (!open) return; open = false;
      pop.classList.remove('is-open'); wrap.classList.remove('is-open');
      if (scrimEl && scrimEl.classList.contains('is-on')) { scrimEl.classList.remove('is-on'); scrimEl.classList.add('is-leaving'); setTimeout(function () { scrimEl.classList.remove('is-leaving'); if (!scrimEl.classList.contains('is-on')) lower(scrimEl); }, 280); }
      if (o.trigger) o.trigger.setAttribute('aria-expanded', 'false');
      listen(false);
      t = setTimeout(function () { if (!open) { lower(pop); pop.hidden = true; } }, 300);
      if (focus && (o.focusBack || o.trigger)) (o.focusBack || o.trigger).focus();
      if (o.onClose) o.onClose();
    }
    o.bin.add(function () { close(false); clearTimeout(t); lower(pop); });
    return { show: show, close: close, isOpen: function () { return open; }, place: place };
  }
  function hhmm(m) { return m == null ? '' : pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
  /* accepts minutes after midnight or "14:30" */
  function toMins(v) { if (v == null || v === '') return null; if (typeof v === 'number') return v; var m = /^(\d{1,2}):(\d{2})$/.exec(v); return m ? +m[1] * 60 + +m[2] : null; }

  /* ── Calendar: one or two months, single day or range ────────────── */
  function Calendar(host, o) {
    o = o || {};
    var min = parse(o.min), max = parse(o.max), t0 = today(), months = 0;
    var st = { value: parse(o.value), start: parse(o.start), end: parse(o.end), hover: null };
    function dis(d) { return !!((min && cmp(d, min) < 0) || (max && cmp(d, max) > 0)); }
    function clampD(d) { return min && cmp(d, min) < 0 ? min : max && cmp(d, max) > 0 ? max : d; }
    st.view = som(parse(o.month) || st.value || st.start || clampD(t0));
    st.focus = st.value || st.start || clampD(t0);
    host.classList.add('tx-pk-cal'); if (o.range) host.classList.add('tx-pk-cal--range');
    host.innerHTML = '<div class="tx-pk-cal__nav"><button type="button" class="tx-pk-icon" data-nav="-1" aria-label="Previous month">' + ICON.left + '</button><button type="button" class="tx-pk-icon" data-nav="1" aria-label="Next month">' + ICON.right + '</button></div><div class="tx-pk-cal__months"></div>';
    var nav = $$('[data-nav]', host), wrapM = host.querySelector('.tx-pk-cal__months');

    function build(n) {
      months = n; wrapM.innerHTML = ''; host.setAttribute('data-months', n);
      for (var i = 0; i < n; i++) {
        var m = document.createElement('div'), tid = nid('t'), wd = '';
        m.className = 'tx-pk-cal__month';
        for (var k = 0; k < 7; k++) wd += '<span role="columnheader"><span aria-hidden="true">' + WD[k] + '</span><span class="tx-sr">' + DAYS[k] + '</span></span>';
        m.innerHTML = '<div class="tx-pk-cal__title" id="' + tid + '"' + (i === 0 ? ' aria-live="polite"' : '') + '></div><div role="grid" class="tx-pk-cal__grid" aria-labelledby="' + tid + '"><div role="row" class="tx-pk-cal__wd">' + wd + '</div><div role="rowgroup" class="tx-pk-cal__body"></div></div>';
        wrapM.appendChild(m);
      }
    }
    function lastVisible() { return new Date(st.view.getFullYear(), st.view.getMonth() + months, 0); }
    function render(dir) {
      $$('.tx-pk-cal__month', wrapM).forEach(function (m, i) {
        var first = new Date(st.view.getFullYear(), st.view.getMonth() + i, 1), title = m.querySelector('.tx-pk-cal__title'), body = m.querySelector('.tx-pk-cal__body');
        title.innerHTML = MONTHS[first.getMonth()] + ' <span>' + first.getFullYear() + '</span>';
        var start = addDays(first, -first.getDay()), html = '';
        for (var r = 0; r < 6; r++) {
          html += '<div role="row" class="tx-pk-cal__row">';
          for (var c = 0; c < 7; c++) {
            var d = addDays(start, r * 7 + c), out = d.getMonth() !== first.getMonth();
            if (out && o.range) { html += '<div role="gridcell" class="tx-pk-cell is-empty"></div>'; continue; }
            var off = dis(d);
            html += '<div role="gridcell" class="tx-pk-cell' + (out ? ' is-out' : '') + '" data-date="' + iso(d) + '" aria-selected="false"><button type="button" tabindex="-1" class="tx-pk-day" data-date="' + iso(d) + '" aria-label="' + fmt(d) + (same(d, t0) ? ', today' : '') + (off ? ', unavailable' : '') + '"' + (same(d, t0) ? ' aria-current="date"' : '') + (off ? ' aria-disabled="true"' : '') + '>' + d.getDate() + '</button></div>';
          }
          html += '</div>';
        }
        body.innerHTML = html;
        if (dir) [title, body].forEach(function (el) { el.style.setProperty('--dir', dir); replay(el, 'is-slide'); });
      });
      nav[0].disabled = !!(min && cmp(addDays(st.view, -1), min) < 0);
      nav[1].disabled = !!(max && cmp(addDays(lastVisible(), 1), max) > 0);
      paint(); rove();
    }
    function paint() {
      var cells = $$('.tx-pk-cell[data-date]', wrapM), s = st.start, e = st.end, pv = false;
      if (o.range && s && !e && st.hover && cmp(st.hover, s) > 0) { e = st.hover; pv = true; }
      cells.forEach(function (cell) {
        var d = parse(cell.getAttribute('data-date')), b = cell.firstChild, sel, isS = false, isE = false, inR = false;
        if (o.range) {
          isS = same(d, s); isE = same(d, e); inR = !!(s && e && cmp(d, s) > 0 && cmp(d, e) < 0);
          sel = isS || (isE && !pv);
        } else sel = same(d, st.value);
        b.classList.toggle('is-sel', !!sel);
        cell.setAttribute('aria-selected', String(!!(sel || (inR && !pv))));
        cell.classList.toggle('is-start', isS && !!e);
        cell.classList.toggle('is-end', isE);
        cell.classList.toggle('in-range', inR);
        cell.classList.toggle('band', (isS && !!e) || isE || inR);
        cell.classList.toggle('is-preview', pv && (isS || isE || inR));
      });
      $$('.tx-pk-cell', wrapM).forEach(function (cell) {
        var band = cell.classList.contains('band'), p = cell.previousElementSibling, n = cell.nextElementSibling;
        cell.classList.toggle('rl', band && !(p && p.classList.contains('band')));
        cell.classList.toggle('rr', band && !(n && n.classList.contains('band')));
      });
    }
    function btnFor(d) { return d ? wrapM.querySelector('.tx-pk-cell:not(.is-out) > .tx-pk-day[data-date="' + iso(d) + '"]') : null; }
    function rove() {
      $$('.tx-pk-day[tabindex="0"]', wrapM).forEach(function (b) { b.tabIndex = -1; });
      var b = btnFor(st.focus) || btnFor(st.value) || btnFor(st.start) || btnFor(t0) || wrapM.querySelector('.tx-pk-cell:not(.is-out) > .tx-pk-day');
      if (b) { b.tabIndex = 0; st.focus = parse(b.getAttribute('data-date')); }
    }
    function go(view, dir) { st.view = som(view); render(reduced() ? 0 : dir); if (reduced() && dir) $$('.tx-pk-cal__title, .tx-pk-cal__body', wrapM).forEach(function (el) { replay(el, 'is-fade'); }); }
    function show(d, animate) {
      if (cmp(d, st.view) < 0) go(som(d), animate ? -1 : 0);
      else if (cmp(d, lastVisible()) > 0) go(new Date(d.getFullYear(), d.getMonth() - (months - 1), 1), animate ? 1 : 0);
    }
    function moveFocus(d) {
      st.focus = d; show(d, true); rove();
      var b = btnFor(d); if (b) b.focus();
      if (o.range && st.start && !st.end) { st.hover = d; paint(); }
    }
    function popIn(d) { var b = btnFor(d); if (b) replay(b, 'is-pop'); }
    function pick(d) {
      if (o.range) {
        if (!st.start || st.end || cmp(d, st.start) <= 0) { st.start = d; st.end = null; } else st.end = d;
        st.hover = null;
      } else st.value = d;
      paint(); popIn(d);
      if (o.onPick) o.onPick(d);
    }
    nav.forEach(function (b) {
      o.bin.on(b, 'click', function () { var dir = +b.getAttribute('data-nav'); go(addMonths(st.view, dir), dir); });
    });
    o.bin.on(wrapM, 'click', function (e) {
      var b = e.target.closest && e.target.closest('.tx-pk-day'); if (!b) return;
      var d = parse(b.getAttribute('data-date'));
      if (b.getAttribute('aria-disabled') === 'true') { nudge(b); return; }
      st.focus = d;
      if (b.parentNode.classList.contains('is-out')) { go(som(d), cmp(d, st.view) < 0 ? -1 : 1); }
      rove(); pick(d);
      var nb = btnFor(d); if (nb && document.activeElement !== nb) nb.focus();
    });
    o.bin.on(wrapM, 'keydown', function (e) {
      var b = e.target.closest && e.target.closest('.tx-pk-day'); if (!b) return;
      var d = parse(b.getAttribute('data-date')), n = null;
      switch (e.key) {
        case 'ArrowLeft': n = addDays(d, -1); break;
        case 'ArrowRight': n = addDays(d, 1); break;
        case 'ArrowUp': n = addDays(d, -7); break;
        case 'ArrowDown': n = addDays(d, 7); break;
        case 'Home': n = addDays(d, -d.getDay()); break;
        case 'End': n = addDays(d, 6 - d.getDay()); break;
        case 'PageUp': n = addMonths(d, e.shiftKey ? -12 : -1); break;
        case 'PageDown': n = addMonths(d, e.shiftKey ? 12 : 1); break;
      }
      if (!n) return; e.preventDefault(); moveFocus(n);
    });
    if (o.range) {
      o.bin.on(wrapM, 'pointerover', function (e) {
        var b = e.target.closest && e.target.closest('.tx-pk-day');
        if (!b || !st.start || st.end || b.getAttribute('aria-disabled') === 'true') return;
        var d = parse(b.getAttribute('data-date')); if (same(d, st.hover)) return;
        st.hover = d; paint();
      });
      o.bin.on(wrapM, 'pointerleave', function () { if (st.hover) { st.hover = null; paint(); } });
    }
    build(o.months || 1); render(0);

    return {
      el: host,
      focus: function () { rove(); var b = wrapM.querySelector('.tx-pk-day[tabindex="0"]'); if (b) b.focus(); },
      setValue: function (d) { st.value = parse(d); if (st.value) { st.focus = st.value; show(st.value, false); } paint(); rove(); },
      setRange: function (s, e, animate) {
        st.start = parse(s); st.end = parse(e); st.hover = null;
        if (st.start) {
          st.focus = st.start;
          var target = som(st.start);
          if (cmp(target, st.view) !== 0) go(target, animate ? (cmp(target, st.view) < 0 ? -1 : 1) : 0);
        }
        paint(); rove();
        if (animate) { popIn(st.start); popIn(st.end); }
      },
      setMonths: function (n) { if (n !== months) { build(n); render(0); } },
      setLimits: function (a, z) { min = parse(a); max = parse(z); render(0); },
      goToday: function () {
        var dir = cmp(t0, st.view) < 0 ? -1 : cmp(t0, lastVisible()) > 0 ? 1 : 0;
        st.focus = t0; if (dir) go(som(t0), dir); rove();
        if (!dis(t0)) pick(t0);
        var b = btnFor(t0); if (b) b.focus();
      },
      todayAllowed: function () { return !dis(t0); },
      state: st
    };
  }

  function labelFor(field, o) {
    var id = o.labelledby || field.getAttribute('aria-labelledby');
    field.removeAttribute('aria-labelledby');
    return id;
  }

  /* ── DatePicker ──────────────────────────────────────────────────── */
  function datePicker(field, o) {
    field = $(field); o = o || {};
    var bin = S.bin(field, 'picker', true), first = parse(o.value), E;
    var labelId = labelFor(field, o), value = parse(o.value), cal;
    if (o.inline) {
      field.classList.add('tx-pk-inline');
      field.setAttribute('role', 'group'); if (labelId) field.setAttribute('aria-labelledby', labelId);
      field.innerHTML = '<div class="tx-pk-cal-host"></div><div class="tx-pk-foot"><p class="tx-pk-foot__msg" aria-live="polite"></p><button type="button" class="tx-btn tx-btn--quiet tx-btn--sm" data-today>Today</button></div>';
      var msg = field.querySelector('.tx-pk-foot__msg');
      var say = function () { msg.innerHTML = value ? 'Selected date: <b>' + fmt(value) + '</b>.' : 'Please select a date.'; };
      cal = Calendar(field.querySelector('.tx-pk-cal-host'), { bin: bin, value: value, min: o.min, max: o.max, month: o.month, onPick: function (d) { value = d; say(); E.changed(); if (o.onChange) o.onChange(d, fmt(d)); } });
      var tbInline = field.querySelector('[data-today]'); tbInline.disabled = !cal.todayAllowed();
      bin.on(tbInline, 'click', function () { cal.goToday(); });
      say();
      var put = function (d) { value = parse(d); cal.setValue(value); say(); };
      E = S.entry(field, bin, o, { read: function () { return value; }, form: function () { return value ? iso(value) : ''; }, restore: function () { put(first); }, message: 'Please select a date.',
        focus: function () { return field.querySelector('.tx-pk-day[tabindex="0"]') || field; }, target: function () { return field.querySelector('.tx-pk-cal-host'); }, controls: function () { return $$('button', field); } });
      return E.join({ get value() { return value; }, set: function (d) { put(d); E.write(); }, setLimits: cal.setLimits });
    }
    var bid = nid('b'), vid = nid('v'), pid = nid('p'), ph = o.placeholder || 'Choose a date';
    field.classList.add('tx-pk-anchor');
    field.innerHTML = '<button type="button" class="tx-pk-trigger" id="' + bid + '" aria-haspopup="dialog" aria-expanded="false" aria-controls="' + pid + '" aria-labelledby="' + (labelId ? labelId + ' ' : '') + vid + '">' + ICON.cal +
      '<span class="tx-pk-trigger__val is-empty" id="' + vid + '">' + esc(ph) + '</span>' + ICON.chev + '</button>' +
      '<div class="tx-pk-pop tx-pk-pop--sheet tx-pk-pop--cal" id="' + pid + '" role="dialog" aria-label="' + esc(o.dialogLabel || 'Choose a date') + '" hidden><div class="tx-pk-grab" aria-hidden="true"></div><div class="tx-pk-cal-host"></div>' +
      '<div class="tx-pk-foot">' + (o.note ? '<p class="tx-pk-foot__msg">' + esc(o.note) + '</p>' : '<span></span>') + '<button type="button" class="tx-btn tx-btn--quiet tx-btn--sm" data-today>Today</button></div></div>';
    var btn = field.querySelector('.tx-pk-trigger'), val = field.querySelector('.tx-pk-trigger__val'), pop = field.querySelector('.tx-pk-pop');
    var P = Pop(field, pop, { bin: bin, trigger: btn, trap: true, onOpen: function () { cal.setValue(value); cal.focus(); } });
    function setVal(d, anim) {
      value = d; val.textContent = d ? fmt(d) : ph; val.classList.toggle('is-empty', !d);
      if (anim) replay(val, 'is-new');
    }
    cal = Calendar(field.querySelector('.tx-pk-cal-host'), {
      bin: bin, value: value, min: o.min, max: o.max, month: o.month,
      onPick: function (d) { setVal(d, true); E.changed(); if (o.onChange) o.onChange(d, fmt(d)); setTimeout(function () { P.close(true); }, reduced() ? 0 : 180); }
    });
    var tb = pop.querySelector('[data-today]'); tb.disabled = !cal.todayAllowed();
    bin.on(tb, 'click', function () { cal.goToday(); });
    bin.on(btn, 'click', function () { if (P.isOpen()) P.close(true); else P.show(); });
    if (labelId && document.getElementById(labelId)) bin.on(document.getElementById(labelId), 'click', function () { btn.focus(); });
    if (value) setVal(value, false);
    E = S.entry(field, bin, o, { read: function () { return value; }, form: function () { return value ? iso(value) : ''; }, restore: function () { setVal(first, false); }, focus: function () { return btn; }, message: 'Please select a date.' });
    return E.join({ get value() { return value; }, set: function (d) { setVal(parse(d), true); E.write(); }, setLimits: function (a, z) { cal.setLimits(a, z); tb.disabled = !cal.todayAllowed(); }, open: P.show, close: P.close });
  }

  /* ── DateRangePicker ─────────────────────────────────────────────── */
  function dateRangePicker(field, o) {
    field = $(field); o = o || {};
    var bin = S.bin(field, 'picker', true), E, first = { s: parse((o.value || [])[0]), e: parse((o.value || [])[1]) };
    var labelId = labelFor(field, o), t0 = today(), committed = { s: first.s, e: first.e }, cal;
    /* Every word shown can be replaced through o.text. unit(n) names the length of the range. */
    var text = Object.assign({ start: 'Please select the first date.', end: 'Please select the last date.', apply: 'Apply dates', clear: 'Clear', quick: 'Quick picks', unit: function (n) { return n + 1 + (n ? ' days' : ' day'); } }, o.text);
    function say(s, e) { return fmtRange(s, e) + ', ' + text.unit(nights(s, e)); }
    var bid = nid('b'), vid = nid('v'), pid = nid('p'), ph = o.placeholder || 'Add your dates';
    var sat = addDays(t0, (6 - t0.getDay() + 7) % 7);
    /* quick: [{ label, from, to }], or false for none */
    var quick = o.quick === false ? [] : (o.quick || [{ label: 'This weekend', from: sat, to: addDays(sat, 1) }, { label: 'Next 7 days', from: t0, to: addDays(t0, 6) }]).map(function (q) { return { label: q.label, s: parse(q.from), e: parse(q.to) }; });
    field.classList.add('tx-pk-anchor');
    field.innerHTML = '<button type="button" class="tx-pk-trigger" id="' + bid + '" aria-haspopup="dialog" aria-expanded="false" aria-controls="' + pid + '" aria-labelledby="' + (labelId ? labelId + ' ' : '') + vid + '">' + ICON.cal +
      '<span class="tx-pk-trigger__val is-empty" id="' + vid + '">' + esc(ph) + '</span>' + ICON.chev + '</button>' +
      '<div class="tx-pk-pop tx-pk-pop--sheet tx-pk-pop--range" id="' + pid + '" role="dialog" aria-label="' + esc(o.dialogLabel || 'Choose your dates') + '" hidden><div class="tx-pk-grab" aria-hidden="true"></div>' +
      (quick.length ? '<div class="tx-pk-chips" role="group" aria-label="' + esc(text.quick) + '">' : '<div hidden>') + quick.map(function (q, i) { return '<button type="button" class="tx-pk-chip" aria-pressed="false" data-q="' + i + '">' + esc(q.label) + '</button>'; }).join('') + '</div>' +
      '<div class="tx-pk-cal-host"></div><div class="tx-pk-foot"><p class="tx-pk-foot__msg" aria-live="polite"></p><div class="tx-pk-foot__act"><button type="button" class="tx-btn tx-btn--quiet tx-btn--sm" data-clear>' + esc(text.clear) + '</button><button type="button" class="tx-btn tx-btn--primary tx-btn--sm" data-apply>' + esc(text.apply) + '</button></div></div></div>';
    var btn = field.querySelector('.tx-pk-trigger'), val = field.querySelector('.tx-pk-trigger__val'), pop = field.querySelector('.tx-pk-pop');
    var msg = pop.querySelector('.tx-pk-foot__msg'), apply = pop.querySelector('[data-apply]'), clear = pop.querySelector('[data-clear]'), chips = $$('.tx-pk-chip', pop);
    function monthsFor() { return window.innerWidth >= 660 ? 2 : 1; }
    function update() {
      var s = cal.state.start, e = cal.state.end;
      if (!s) msg.textContent = text.start;
      else if (!e) msg.textContent = text.end;
      else msg.textContent = text.unit(nights(s, e)) + ' selected';
      apply.disabled = !(s && e); clear.disabled = !s;
      chips.forEach(function (c, i) { c.setAttribute('aria-pressed', String(same(quick[i].s, s) && same(quick[i].e, e))); });
    }
    var P = Pop(field, pop, {
      bin: bin, trigger: btn, trap: true,
      onOpen: function () { cal.setMonths(monthsFor()); cal.setRange(committed.s, committed.e, false); update(); cal.focus(); }
    });
    cal = Calendar(pop.querySelector('.tx-pk-cal-host'), { bin: bin, range: true, months: monthsFor(), min: o.min || t0, max: o.max, month: o.month, onPick: update });
    chips.forEach(function (c, i) { bin.on(c, 'click', function () { cal.setRange(quick[i].s, quick[i].e, true); update(); live(quick[i].label + ': ' + say(quick[i].s, quick[i].e) + '.'); }); });
    bin.on(clear, 'click', function () { cal.setRange(null, null, false); update(); cal.focus(); });
    bin.on(apply, 'click', function () {
      committed = { s: cal.state.start, e: cal.state.end };
      paint(true); P.close(true); E.changed();
      if (o.onChange) o.onChange(committed.s, committed.e, nights(committed.s, committed.e));
    });
    bin.on(btn, 'click', function () { if (P.isOpen()) P.close(true); else P.show(); });
    if (labelId && document.getElementById(labelId)) bin.on(document.getElementById(labelId), 'click', function () { btn.focus(); });
    bin.on(window, 'resize', function () { if (P.isOpen()) { cal.setMonths(monthsFor()); P.place(); } });
    function paint(anim) {
      var s = committed.s, e = committed.e; val.textContent = s && e ? say(s, e) : ph; val.classList.toggle('is-empty', !(s && e)); if (anim) replay(val, 'is-new');
    }
    E = S.entry(field, bin, o, { read: function () { return committed.s && committed.e ? committed : null; }, form: function () { return { from: committed.s ? iso(committed.s) : '', to: committed.e ? iso(committed.e) : '' }; },
      restore: function () { committed = { s: first.s, e: first.e }; paint(false); }, focus: function () { return btn; }, message: 'Please select both dates.' });
    update(); paint(false);
    return E.join({ get value() { return { from: committed.s, to: committed.e }; }, set: function (s, e) { committed = { s: parse(s), e: parse(e) }; paint(true); E.write(); }, open: P.show, close: P.close });
  }

  /* ── TimeSlots: a radio group of pills with a sliding selection ───── */
  function timeSlots(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'picker', true), E;
    el.classList.add('tx-pk-slots');
    var slots = $$('[role="radio"]', el), placed = false;
    var thumb = document.createElement('span'); thumb.className = 'tx-pk-slots__thumb'; thumb.setAttribute('aria-hidden', 'true'); el.insertBefore(thumb, el.firstChild);
    function off(s) { return E && E.disabled() || s.getAttribute('aria-disabled') === 'true'; }
    function cur() { return slots.filter(function (s) { return s.getAttribute('aria-checked') === 'true'; })[0]; }
    function move() {
      var c = cur(); thumb.style.opacity = c ? 1 : 0; if (!c) return;
      if (!placed) thumb.style.transition = 'none';
      thumb.style.width = c.offsetWidth + 'px'; thumb.style.height = c.offsetHeight + 'px';
      thumb.style.transform = 'translate(' + c.offsetLeft + 'px,' + c.offsetTop + 'px)';
      if (!placed) { void thumb.offsetWidth; thumb.style.transition = ''; placed = true; }
    }
    function rove() { var c = cur() || slots.filter(function (s) { return !off(s); })[0]; slots.forEach(function (s) { s.tabIndex = s === c ? 0 : -1; }); }
    function select(s, focus) {
      if (off(s)) { nudge(s); return; }
      var was = cur();
      slots.forEach(function (x) { x.setAttribute('aria-checked', String(x === s)); });
      rove(); move(); if (focus) s.focus();
      if (was !== s) { replay(s, 'is-pick'); E.changed(); if (o.onChange) o.onChange(s.getAttribute('data-value'), s); }
    }
    slots.forEach(function (s) {
      bin.on(s, 'click', function () { select(s); });
      bin.on(s, 'keydown', function (e) {
        var k = e.key, en = slots.filter(function (x) { return !off(x) || x === s; }), i = en.indexOf(s), n = null;
        if (k === 'ArrowRight') n = en[(i + 1) % en.length];
        else if (k === 'ArrowLeft') n = en[(i - 1 + en.length) % en.length];
        else if (k === 'ArrowDown' || k === 'ArrowUp') {
          var down = k === 'ArrowDown', col = s.offsetLeft, cand = slots.filter(function (x) { return !off(x) && Math.abs(x.offsetLeft - col) < 4 && (down ? x.offsetTop > s.offsetTop : x.offsetTop < s.offsetTop); });
          n = down ? cand[0] : cand[cand.length - 1];
          if (!n) n = en[(i + (down ? 1 : -1) + en.length) % en.length];
        }
        else if (k === 'Home') n = en[0]; else if (k === 'End') n = en[en.length - 1];
        else if (k === ' ' || k === 'Enter') { e.preventDefault(); select(s); return; }
        if (!n) return; e.preventDefault(); select(n, true);
      });
    });
    rove(); move();
    if ('ResizeObserver' in window) { var ro = new ResizeObserver(function () { placed = false; move(); }); ro.observe(el); bin.add(function () { ro.disconnect(); }); }
    function val() { var c = cur(); return c ? c.getAttribute('data-value') : null; }
    function put(v) { slots.forEach(function (x) { x.setAttribute('aria-checked', String(v != null && x.getAttribute('data-value') === String(v))); }); rove(); move(); }
    var first = val();
    E = S.entry(el, bin, o, { read: val, form: val, restore: function () { put(first); }, controls: function () { return []; }, message: 'Please select a time.',
      focus: function () { return slots.filter(function (s) { return s.tabIndex === 0; })[0] || slots[0]; }, target: function () { return el; } });
    return E.join({ get value() { return val(); }, set: function (v) { put(v); E.write(); }, select: select });
  }

  /* ── Time helpers ────────────────────────────────────────────────── */
  function fmtTime(mins) { var h = Math.floor(mins / 60) % 24, m = mins % 60; return ((h % 12) || 12) + ':' + pad(m) + ' ' + (h >= 12 ? 'PM' : 'AM'); }

  /* list keyboard + scrolling shared by time list, select, combobox, tags */
  function scrollIntoList(list, opt, center) {
    if (!opt) return;
    if (center) { list.scrollTop = opt.offsetTop - list.clientHeight / 2 + opt.offsetHeight / 2; return; }
    var top = opt.offsetTop, bot = top + opt.offsetHeight;
    if (top < list.scrollTop + 4) list.scrollTop = top - 4;
    else if (bot > list.scrollTop + list.clientHeight - 4) list.scrollTop = bot - list.clientHeight + 4;
  }

  /* ── TimeField: hour, minute, AM/PM spinbuttons plus a 15-minute list ─ */
  function timeField(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'picker', true), E, first = toMins(o.value), ready = false;
    var step = o.step || 15, labelId = labelFor(el, o), v = { h: null, m: null, p: null }, buf = '', bufT = null;
    var lid = nid('l');
    el.classList.add('tx-pk-tf', 'tx-pk-anchor'); el.setAttribute('role', 'group'); if (labelId) el.setAttribute('aria-labelledby', labelId);
    var segHtml = function (k, label, mn, mx) { return '<span class="tx-pk-seg is-empty" role="spinbutton" tabindex="0" data-k="' + k + '" aria-label="' + label + '" aria-valuemin="' + mn + '" aria-valuemax="' + mx + '" aria-valuetext="Empty"><span>--</span></span>'; };
    el.innerHTML = '<div class="tx-pk-tf__box">' + segHtml('h', 'Hour', 1, 12) + '<span class="tx-pk-tf__sep" aria-hidden="true">:</span>' + segHtml('m', 'Minute', 0, 59) + segHtml('p', 'AM or PM', 0, 1) +
      '<button type="button" class="tx-pk-icon tx-pk-tf__btn" aria-label="Show times" aria-haspopup="listbox" aria-expanded="false" aria-controls="' + lid + '">' + ICON.clock + '</button></div>' +
      '<div class="tx-pk-pop tx-pk-pop--list" hidden><div class="tx-pk-list" role="listbox" tabindex="-1" id="' + lid + '" aria-label="Times, every ' + step + ' minutes"></div></div>';
    var segs = $$('.tx-pk-seg', el), btn = el.querySelector('.tx-pk-tf__btn'), pop = el.querySelector('.tx-pk-pop'), list = el.querySelector('.tx-pk-list');
    var html = '';
    for (var t = 0; t < 1440; t += step) html += '<div class="tx-pk-opt tx-pk-opt--time" role="option" id="' + lid + '-' + t + '" data-t="' + t + '" aria-selected="false"><span class="tx-pk-opt__name">' + fmtTime(t) + '</span>' + ICON.check + '</div>';
    list.innerHTML = html;
    var opts = $$('.tx-pk-opt', list), active = -1;
    var P = Pop(el, pop, { bin: bin, anchor: el.querySelector('.tx-pk-tf__box'), off: function () { return E.disabled(); }, trigger: btn, focusBack: btn, onOpen: openList });
    function mins() { return v.h == null || v.m == null || v.p == null ? null : ((v.h % 12) + (v.p ? 12 : 0)) * 60 + v.m; }
    function seg(k) { return segs.filter(function (s) { return s.getAttribute('data-k') === k; })[0]; }
    function paint(k, dir) {
      var s = seg(k), x = v[k], txt = x == null ? '--' : k === 'h' ? String(x) : k === 'm' ? pad(x) : (x ? 'PM' : 'AM');
      var sp = s.firstChild; if (sp.textContent !== txt) { sp.textContent = txt; if (dir) { s.style.setProperty('--dir', dir); replay(sp, 'is-tick'); } }
      s.classList.toggle('is-empty', x == null);
      if (x == null) s.removeAttribute('aria-valuenow'); else s.setAttribute('aria-valuenow', x);
      s.setAttribute('aria-valuetext', x == null ? 'Empty' : txt);
    }
    function all() { paint('h'); paint('m'); paint('p'); }
    function changed() {
      var m = mins();
      opts.forEach(function (op) { op.setAttribute('aria-selected', String(+op.getAttribute('data-t') === m)); });
      if (!ready) return;
      E.changed(); if (m != null && o.onChange) o.onChange(m, fmtTime(m));
    }
    function setK(k, x, dir) { v[k] = x; paint(k, dir); changed(); }
    function bump(k, d) {
      if (k === 'h') setK('h', v.h == null ? (d > 0 ? 1 : 12) : ((v.h - 1 + d + 12) % 12) + 1, d);
      else if (k === 'm') {
        var nm = v.m == null ? 0 : d > 0 ? (Math.floor(v.m / step) + 1) * step : (Math.ceil(v.m / step) - 1) * step;
        setK('m', (nm + 60) % 60, d);
      } else setK('p', v.p == null ? (d > 0 ? 0 : 1) : 1 - v.p, d);
    }
    function nextSeg(s, d) { var i = segs.indexOf(s) + d; if (segs[i]) segs[i].focus(); }
    function type(s, k, n) {
      clearTimeout(bufT); bufT = setTimeout(function () { buf = ''; }, 1200);
      if (k === 'h') {
        if (buf === '1' && n <= 2) { setK('h', 10 + n, 1); buf = ''; nextSeg(s, 1); return; }
        if (n === 0) { buf = '1'; setK('h', 12, 1); return; }
        if (n === 1) { buf = '1'; setK('h', 1, 1); return; }
        buf = ''; setK('h', n, 1); nextSeg(s, 1);
      } else if (k === 'm') {
        if (buf !== '') { setK('m', +buf * 10 + n, 1); buf = ''; nextSeg(s, 1); return; }
        if (n > 5) { setK('m', n, 1); nextSeg(s, 1); return; }
        buf = String(n); setK('m', n, 1);
      }
    }
    segs.forEach(function (s) {
      var k = s.getAttribute('data-k');
      bin.on(s, 'focus', function () { buf = ''; });
      bin.on(s, 'keydown', function (e) {
        var key = e.key; if (E.disabled()) return;
        if (key === 'ArrowUp' || key === 'ArrowDown') { e.preventDefault(); bump(k, key === 'ArrowUp' ? 1 : -1); return; }
        if (key === 'ArrowLeft' || key === 'ArrowRight') { e.preventDefault(); nextSeg(s, key === 'ArrowLeft' ? -1 : 1); return; }
        if (key === 'Home' || key === 'End') { e.preventDefault(); setK(k, key === 'Home' ? (k === 'h' ? 1 : 0) : (k === 'h' ? 12 : k === 'm' ? 59 : 1)); return; }
        if (key === 'Backspace' || key === 'Delete') { e.preventDefault(); buf = ''; v[k] = null; paint(k); changed(); return; }
        if (/^[aApP]$/.test(key)) { e.preventDefault(); setK('p', /[pP]/.test(key) ? 1 : 0, 1); if (k === 'p') btn.focus(); return; }
        if (/^[0-9]$/.test(key) && k !== 'p') { e.preventDefault(); type(s, k, +key); return; }
        if (e.altKey && key === 'ArrowDown') { e.preventDefault(); P.show(); }
      });
      bin.on(s, 'click', function () { s.focus(); });
    });
    bin.on(el.querySelector('.tx-pk-tf__box'), 'click', function (e) { if (e.target === this) segs[0].focus(); });
    function setActive(i, center) {
      if (i < 0 || i >= opts.length) return;
      if (opts[active]) opts[active].classList.remove('is-active');
      active = i; opts[i].classList.add('is-active'); list.setAttribute('aria-activedescendant', opts[i].id);
      scrollIntoList(list, opts[i], center);
    }
    function openList() {
      var m = mins(), i;
      if (m != null) { i = Math.round(m / step); } else i = Math.round(13 * 60 / step);
      if (i >= opts.length) i = opts.length - 1;
      setActive(i, true); list.focus();
    }
    function choose(i) {
      var t2 = +opts[i].getAttribute('data-t'), h24 = Math.floor(t2 / 60);
      v.h = (h24 % 12) || 12; v.m = t2 % 60; v.p = h24 >= 12 ? 1 : 0; all(); changed();
      segs.forEach(function (s) { replay(s.firstChild, 'is-tick'); });
      P.close(true); live('Set to ' + fmtTime(t2) + '.');
    }
    bin.on(list, 'keydown', function (e) {
      var k = e.key, per = Math.round(60 / step);
      if (k === 'ArrowDown') setActive(Math.min(opts.length - 1, active + 1));
      else if (k === 'ArrowUp') setActive(Math.max(0, active - 1));
      else if (k === 'PageDown') setActive(Math.min(opts.length - 1, active + per));
      else if (k === 'PageUp') setActive(Math.max(0, active - per));
      else if (k === 'Home') setActive(0);
      else if (k === 'End') setActive(opts.length - 1);
      else if (k === 'Enter' || k === ' ') choose(active);
      else if (k === 'Tab') { P.close(false); return; }
      else return;
      e.preventDefault();
    });
    bin.on(list, 'click', function (e) { var op = e.target.closest('.tx-pk-opt'); if (op) choose(opts.indexOf(op)); });
    bin.on(list, 'pointermove', function (e) { var op = e.target.closest('.tx-pk-opt'); if (op && opts.indexOf(op) !== active) { if (opts[active]) opts[active].classList.remove('is-active'); active = opts.indexOf(op); op.classList.add('is-active'); list.setAttribute('aria-activedescendant', op.id); } });
    bin.on(btn, 'click', function () { if (P.isOpen()) P.close(true); else P.show(); });
    if (labelId && document.getElementById(labelId)) bin.on(document.getElementById(labelId), 'click', function () { segs[0].focus(); });
    function put(mv) { v.h = mv == null ? null : (Math.floor(mv / 60) % 12) || 12; v.m = mv == null ? null : mv % 60; v.p = mv == null ? null : mv >= 720 ? 1 : 0; ready = false; all(); changed(); ready = true; }
    E = S.entry(el, bin, o, { read: mins, form: function () { return hhmm(mins()); }, restore: function () { put(first); }, message: 'Please enter the hour, the minute, and AM or PM.',
      focus: function () { return segs.filter(function (s) { return v[s.getAttribute('data-k')] == null; })[0] || segs[0]; }, target: function () { return el.querySelector('.tx-pk-tf__box'); }, controls: function () { return segs.concat(btn); } });
    put(first);
    return E.join({ get value() { return mins(); }, get label() { var m = mins(); return m == null ? '' : fmtTime(m); }, set: function (x) { put(toMins(x)); E.write(); }, open: P.show, close: P.close });
  }

  /* ── Shared listbox logic for select, combobox and tags ──────────── */
  function norm(s) { return s.split('').map(function (c) { var n = c.normalize ? c.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : c; return (n || c).toLowerCase().charAt(0) || c; }).join(''); }
  function highlight(text, q) {
    if (!q) return esc(text);
    var i = norm(text).indexOf(norm(q)); if (i < 0) return '<span class="tx-pk-dim">' + esc(text) + '</span>';
    return '<span class="tx-pk-dim">' + esc(text.slice(0, i)) + '</span><mark class="tx-pk-hl">' + esc(text.slice(i, i + q.length)) + '</mark><span class="tx-pk-dim">' + esc(text.slice(i + q.length)) + '</span>';
  }
  function rank(options, q) {
    if (!q) return options.slice();
    var nq = norm(q), a = [], b = [];
    options.forEach(function (t) { var n = norm(t), i = n.indexOf(nq); if (i === 0 || (i > 0 && n.charAt(i - 1) === ' ')) a.push(t); else if (i > 0) b.push(t); });
    return a.concat(b);
  }

  /* ── Select: a select-only combobox built over a native <select> ─── */
  function select(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'picker', true), E, native = el.querySelector('select'), lid = nid('l'), vid = nid('v');
    var label = native && native.id ? document.querySelector('label[for="' + native.id + '"]') : null;
    var labelId = label ? (label.id || (label.id = nid('lab'))) : (o.labelledby || '');
    var items = [];
    function readItems() { items = $$('option', native).filter(function (x) { return x.value !== ''; }).map(function (x) { return { value: x.value, text: x.textContent.trim(), desc: x.getAttribute('data-desc') || '', off: x.disabled, group: x.parentNode.nodeName === 'OPTGROUP' ? x.parentNode.label : '' }; }); }
    readItems(); if (o.name) native.name = o.name;
    var phOpt = native.querySelector('option[value=""]'), ph = phOpt ? phOpt.textContent : 'Choose one';
    var sel = items.map(function (x) { return x.value; }).indexOf(native.value), active = -1, typed = '', typedT = null;
    native.hidden = true; native.tabIndex = -1; native.setAttribute('aria-hidden', 'true');
    el.classList.add('tx-pk-anchor', 'tx-pk-sel');
    var cb = document.createElement('div');
    cb.className = 'tx-pk-trigger'; cb.setAttribute('role', 'combobox'); cb.tabIndex = 0;
    cb.setAttribute('aria-haspopup', 'listbox'); cb.setAttribute('aria-expanded', 'false'); cb.setAttribute('aria-controls', lid);
    cb.setAttribute('aria-labelledby', (labelId ? labelId + ' ' : '') + vid);
    cb.innerHTML = '<span class="tx-pk-trigger__val is-empty" id="' + vid + '">' + esc(ph) + '</span>' + ICON.chev;
    var pop = document.createElement('div'); pop.className = 'tx-pk-pop tx-pk-pop--list'; pop.hidden = true;
    pop.innerHTML = '<div class="tx-pk-list" role="listbox" id="' + lid + '"' + (labelId ? ' aria-labelledby="' + labelId + '"' : '') + ' tabindex="-1"></div>';
    function drawItems() { return items.map(function (x, i) {
      return (x.group && (!i || items[i - 1].group !== x.group) ? '<div class="tx-pk-group" role="presentation">' + esc(x.group) + '</div>' : '') + '<div class="tx-pk-opt" role="option" id="' + lid + '-' + i + '" aria-selected="false"' + (x.off ? ' aria-disabled="true"' : '') + '><span class="tx-pk-opt__text"><span class="tx-pk-opt__name">' + esc(x.text) + '</span>' + (x.desc ? '<small>' + esc(x.desc) + '</small>' : '') + '</span>' + ICON.check + '</div>';
    }).join(''); }
    el.appendChild(cb); el.appendChild(pop);
    var list = pop.firstChild, opts = [], val = cb.firstChild;
    var P = Pop(el, pop, { bin: bin, anchor: cb, off: function () { return E.disabled() || !opts.length; }, trigger: cb, onClose: function () { cb.removeAttribute('aria-activedescendant'); } });
    bin.on(pop, 'mousedown', function (e) { e.preventDefault(); });
    function setActive(i, dir) {
      i = Math.max(0, Math.min(opts.length - 1, i));
      while (items[i] && items[i].off && items[i + (dir || 1)]) i += dir || 1; /* step over unavailable options */
      opts.forEach(function (x, j) { x.classList.toggle('is-active', j === i); });
      active = i; cb.setAttribute('aria-activedescendant', opts[i].id); scrollIntoList(list, opts[i]);
    }
    function paintSel(anim) {
      opts.forEach(function (x, j) { x.setAttribute('aria-selected', String(j === sel)); });
      val.textContent = sel >= 0 ? items[sel].text : ph; val.classList.toggle('is-empty', sel < 0);
      if (anim) replay(val, 'is-new');
    }
    function choose(i) {
      if (!items[i] || items[i].off) return;
      var changedNow = i !== sel; sel = i; paintSel(changedNow); P.close(false);
      if (changedNow) { native.value = items[i].value; mute = true; native.dispatchEvent(new Event('change', { bubbles: true })); mute = false; E.changed(true); if (o.onChange) o.onChange(items[i].value, items[i].text); }
    }
    function open(i) { P.show(); if (P.isOpen()) setActive(i == null ? (sel >= 0 ? sel : 0) : i); }
    function typeahead(ch) {
      clearTimeout(typedT); typedT = setTimeout(function () { typed = ''; }, 600);
      typed += ch.toLowerCase();
      var startAt = typed.length === 1 ? active + 1 : active, n = items.length;
      for (var k = 0; k < n; k++) { var j = (startAt + k + n) % n; if (!items[j].off && items[j].text.toLowerCase().indexOf(typed) === 0) return j; }
      return -1;
    }
    bin.on(cb, 'keydown', function (e) {
      var k = e.key, isOpen = P.isOpen(); if (E.disabled()) return;
      if (!isOpen) {
        if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') { e.preventDefault(); open(); return; }
        if (k === 'Home') { e.preventDefault(); open(0); return; }
        if (k === 'End') { e.preventDefault(); open(opts.length - 1); return; }
        if (k.length === 1 && /\S/.test(k) && !e.metaKey && !e.ctrlKey) { var j0 = typeahead(k); open(j0 >= 0 ? j0 : null); return; }
        return;
      }
      if (k === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); if (e.altKey) choose(active); else setActive(active - 1, -1); }
      else if (k === 'Home') { e.preventDefault(); setActive(0); }
      else if (k === 'End') { e.preventDefault(); setActive(opts.length - 1, -1); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); choose(active); }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); P.close(false); }
      else if (k === 'Tab') { choose(active); }
      else if (k.length === 1 && /\S/.test(k) && !e.metaKey && !e.ctrlKey) { var j = typeahead(k); if (j >= 0) setActive(j); }
    });
    bin.on(cb, 'click', function () { if (P.isOpen()) P.close(false); else open(); });
    bin.on(cb, 'blur', function () { if (P.isOpen()) P.close(false); });
    bin.on(list, 'click', function (e) { var op = e.target.closest('.tx-pk-opt'); if (op) choose(opts.indexOf(op)); });
    bin.on(list, 'pointermove', function (e) { var op = e.target.closest('.tx-pk-opt'); if (op && opts.indexOf(op) !== active) { opts.forEach(function (x) { x.classList.toggle('is-active', x === op); }); active = opts.indexOf(op); cb.setAttribute('aria-activedescendant', op.id); } });
    if (label) bin.on(label, 'click', function (e) { e.preventDefault(); cb.focus(); });
    /* The native select stays the source of truth: its value, options and disabled state can change at any time. */
    var mute = false;
    function sync() { sel = items.map(function (x) { return x.value; }).indexOf(native.value); paintSel(false); }
    function rebuild() { readItems(); list.innerHTML = drawItems(); opts = $$('.tx-pk-opt', list); sync(); }
    rebuild(); bin.on(native, 'change', function () { if (!mute) { sync(); E.changed(true); } });
    var need = o.required || native.required; native.required = false; /* a hidden required field would block the form without saying why */
    E = S.entry(el, bin, { required: need, disabled: o.disabled || native.disabled, emptyMessage: o.emptyMessage, validate: o.validate }, { read: function () { return native.value; }, form: function () { return ''; }, restore: function () { native.selectedIndex = firstIx; sync(); }, focus: function () { return cb; }, controls: function () { return [cb]; }, message: 'Please select an option.' });
    var firstIx = Math.max(0, $$('option', native).findIndex(function (x) { return x.defaultSelected; }));
    var api = E.join({ get value() { return native.value; }, set: function (v) { native.value = v; sync(); } }), off = native.disabled;
    /* disable() also switches the native select, so that it is left out of the form in the same way. */
    var dis = api.disable; api.disable = function (x) { off = x !== false; native.disabled = off; dis(off); };
    api.refresh = rebuild; bin.add(function () { native.required = !!need; });
    if ('MutationObserver' in window) { var mo = new MutationObserver(function (m) { if (m.some(function (x) { return x.type === 'childList'; })) rebuild(); if (native.disabled !== off) { off = native.disabled; dis(off); } }); mo.observe(native, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] }); bin.add(function () { mo.disconnect(); }); }
    return api;
  }

  /* ── Combobox: type to filter, matches highlighted ───────────────── */
  function combobox(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'picker', true), E, input = el.querySelector('input'), first = input.value, options = o.options || [], lid = nid('l'), matches = [], active = -1, chosen = null, liveT2 = null;
    var noun = o.noun || ['option', 'options'];
    el.classList.add('tx-pk-anchor', 'tx-pk-cbx');
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', lid); input.setAttribute('autocomplete', 'off'); input.setAttribute('spellcheck', 'false');
    var icon = document.createElement('span'); icon.className = 'tx-pk-cbx__icon'; icon.innerHTML = ICON.search; el.insertBefore(icon, input);
    var pop = document.createElement('div'); pop.className = 'tx-pk-pop tx-pk-pop--list'; pop.hidden = true;
    pop.innerHTML = '<div class="tx-pk-list" role="listbox" id="' + lid + '" tabindex="-1"' + (input.labels && input.labels[0] ? ' aria-label="' + esc(input.labels[0].textContent) + '"' : '') + '></div><p class="tx-pk-empty" hidden></p>';
    el.appendChild(pop);
    var list = pop.firstChild, empty = pop.lastChild;
    var P = Pop(el, pop, { bin: bin, anchor: input, off: function () { return E.disabled(); }, trigger: input, onClose: function () { input.removeAttribute('aria-activedescendant'); } });
    bin.on(pop, 'mousedown', function (e) { e.preventDefault(); });
    function render() {
      var q = input.value.trim(); matches = rank(options, q);
      list.innerHTML = matches.map(function (t, i) { return '<div class="tx-pk-opt" role="option" id="' + lid + '-' + i + '" aria-selected="' + (t === chosen) + '"><span class="tx-pk-opt__name">' + highlight(t, q) + '</span>' + ICON.check + '</div>'; }).join('');
      empty.hidden = matches.length > 0; list.hidden = !matches.length;
      if (!matches.length) empty.textContent = 'No ' + noun[0] + ' matches "' + q + '"' + (o.strict ? ', so please try another word.' : ', so please try a shorter part of the name, or keep the name as you typed it.');
      active = -1; input.removeAttribute('aria-activedescendant');
      clearTimeout(liveT2);
      if (q) liveT2 = setTimeout(function () { live(matches.length ? matches.length + ' ' + (matches.length === 1 ? noun[0] + ' matches' : noun[1] + ' match') + '.' : empty.textContent); }, 450);
      if (P.isOpen()) P.place();
    }
    function setActive(i) {
      var opts = $$('.tx-pk-opt', list); if (!opts.length) return;
      i = (i + opts.length) % opts.length;
      opts.forEach(function (x, j) { x.classList.toggle('is-active', j === i); });
      active = i; input.setAttribute('aria-activedescendant', opts[i].id); scrollIntoList(list, opts[i]);
    }
    function choose(i) {
      chosen = matches[i]; input.value = chosen; P.close(false); E.changed();
      if (o.onChange) o.onChange(chosen);
      replay(input, 'is-new');
    }
    function open() { render(); P.show(); }
    bin.on(input, 'input', function () { chosen = null; render(); if (!P.isOpen()) P.show(); });
    bin.on(input, 'click', function () { if (!P.isOpen()) open(); });
    bin.on(input, 'keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowDown') { e.preventDefault(); if (!P.isOpen()) { open(); setActive(0); } else setActive(active + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); if (!P.isOpen()) { open(); setActive(-1); } else setActive(active - 1); }
      else if (k === 'Enter') { if (P.isOpen() && active >= 0) { e.preventDefault(); choose(active); } }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); if (P.isOpen()) P.close(false); else { input.value = ''; chosen = null; } }
      else if (k === 'Tab') { if (P.isOpen()) P.close(false); }
    });
    bin.on(input, 'blur', function () { if (P.isOpen()) P.close(false); E.changed(true); });
    bin.on(list, 'click', function (e) { var op = e.target.closest('.tx-pk-opt'); if (op) choose($$('.tx-pk-opt', list).indexOf(op)); });
    bin.on(list, 'pointermove', function (e) { var op = e.target.closest('.tx-pk-opt'); if (!op) return; var opts = $$('.tx-pk-opt', list), i = opts.indexOf(op); if (i !== active) { opts.forEach(function (x) { x.classList.toggle('is-active', x === op); }); active = i; input.setAttribute('aria-activedescendant', op.id); } });
    if (o.name) input.name = o.name;
    var need = o.required || input.required; input.required = false;
    E = S.entry(el, bin, { required: need, disabled: o.disabled || input.disabled, emptyMessage: o.emptyMessage,
      validate: function (v) { return o.validate && o.validate(v) || (o.strict && v && options.indexOf(v) < 0 ? 'Please select one of the ' + noun[1] + ' in the list.' : ''); } },
    { read: function () { return input.value.trim(); }, form: function () { return ''; }, restore: function () { input.value = first; chosen = null; }, focus: function () { return input; }, message: 'Please enter or select an option.' });
    bin.add(function () { input.required = !!need; });
    return E.join({ get value() { return input.value; }, set: function (v) { input.value = v || ''; chosen = options.indexOf(v) >= 0 ? v : null; }, setOptions: function (list2) { options = list2 || []; if (P.isOpen()) render(); } });
  }

  /* ── Tags: multi-select with removable chips and a limit ─────────── */
  function tags(el, o) {
    el = $(el); o = o || {};
    var noun = o.noun || ['option', 'options'];
    /* Every word shown can be replaced through o.text. */
    var text = Object.assign({ count: function (n, m) { return n + ' of ' + m + ' selected'; }, full: 'All ' + (o.max || 3) + ' selected', more: 'Add another ' + noun[0], search: 'Search the ' + noun[1],
      none: function (q) { return 'No ' + noun[0] + ' matches "' + q + '", so please try another word.'; }, limit: function (m) { return 'You have already selected ' + m + ' ' + noun[1] + ', so please remove one before you add another.'; } }, o.text);
    var bin = S.bin(el, 'picker', true), E, input = el.querySelector('input'), options = o.options || [], max = o.max || 3, chosen = [], lid = nid('l'), cid = nid('c'), matches = [], active = -1;
    el.classList.add('tx-pk-anchor', 'tx-pk-tags');
    var box = document.createElement('div'); box.className = 'tx-pk-tags__box';
    var ul = document.createElement('ul'); ul.className = 'tx-pk-tags__list'; ul.setAttribute('aria-label', o.listLabel || 'Your selection');
    input.parentNode.insertBefore(box, input); box.appendChild(ul); box.appendChild(input);
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', lid); input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-describedby', ((input.getAttribute('aria-describedby') || '') + ' ' + cid).trim());
    var meta = document.createElement('div'); meta.className = 'tx-pk-tags__meta';
    meta.innerHTML = '<span class="tx-pk-tags__count" id="' + cid + '"></span>';
    var pop = document.createElement('div'); pop.className = 'tx-pk-pop tx-pk-pop--list'; pop.hidden = true;
    pop.innerHTML = '<div class="tx-pk-list" role="listbox" id="' + lid + '" aria-multiselectable="true" tabindex="-1" aria-label="' + esc(o.listboxLabel || noun[1].charAt(0).toUpperCase() + noun[1].slice(1)) + '"></div><p class="tx-pk-empty" hidden></p>';
    box.parentNode.insertBefore(pop, box.nextSibling);
    el.appendChild(meta);
    var list = pop.firstChild, empty = pop.lastChild, count = meta.firstChild;
    var P = Pop(el, pop, { bin: bin, anchor: box, off: function () { return E.disabled(); }, trigger: input, onClose: function () { input.removeAttribute('aria-activedescendant'); } });
    bin.on(pop, 'mousedown', function (e) { e.preventDefault(); });
    function full() { return chosen.length >= max; }
    function paintMeta() {
      count.textContent = text.count(chosen.length, max);
      count.classList.toggle('is-full', full());
      input.placeholder = full() ? text.full : chosen.length ? text.more : (o.placeholder || text.search);
    }
    function render(keep) {
      var q = input.value.trim(); matches = rank(options, q);
      list.innerHTML = matches.map(function (t, i) {
        var on = chosen.indexOf(t) >= 0, dis = !on && full();
        return '<div class="tx-pk-opt" role="option" id="' + lid + '-' + i + '" aria-selected="' + on + '"' + (dis ? ' aria-disabled="true"' : '') + '><span class="tx-pk-opt__name">' + highlight(t, q) + '</span>' + ICON.check + '</div>';
      }).join('');
      empty.hidden = matches.length > 0; list.hidden = !matches.length;
      if (!matches.length) empty.textContent = text.none(q);
      if (keep && active >= 0 && active < matches.length) setActive(active); else { active = -1; input.removeAttribute('aria-activedescendant'); }
      if (P.isOpen()) P.place();
    }
    function setActive(i) {
      var opts = $$('.tx-pk-opt', list); if (!opts.length) return;
      i = (i + opts.length) % opts.length;
      opts.forEach(function (x, j) { x.classList.toggle('is-active', j === i); });
      active = i; input.setAttribute('aria-activedescendant', opts[i].id); scrollIntoList(list, opts[i]);
    }
    function chip(t) {
      var li = document.createElement('li'); li.className = 'tx-pk-tag';
      li.innerHTML = '<span>' + esc(t) + '</span><button type="button" aria-label="Remove ' + esc(t) + '">' + ICON.x + '</button>';
      li.querySelector('button').addEventListener('click', function () { if (E.disabled()) return; remove(t); input.focus(); });
      li.setAttribute('data-t', t);
      return li;
    }
    function add(t) {
      if (chosen.indexOf(t) >= 0) return;
      if (full()) { nudge(box); live(text.limit(max)); return; }
      chosen.push(t); ul.appendChild(chip(t)); paintMeta();
      var left = max - chosen.length;
      live('Added ' + t + '. ' + (left ? 'You may select ' + left + ' more.' : 'You have reached the limit of ' + max + '.'));
      E.changed(); if (o.onChange) o.onChange(chosen.slice());
    }
    function remove(t) {
      var i = chosen.indexOf(t); if (i < 0) return;
      chosen.splice(i, 1);
      var li = $$('.tx-pk-tag', ul).filter(function (x) { return x.getAttribute('data-t') === t && !x.classList.contains('is-leaving'); })[0];
      if (li) {
        if (reduced()) li.remove();
        else { li.style.maxWidth = li.offsetWidth + 'px'; void li.offsetWidth; li.classList.add('is-leaving'); setTimeout(function () { li.remove(); }, 220); }
      }
      paintMeta(); if (P.isOpen()) render(true);
      live('Removed ' + t + '. ' + text.count(chosen.length, max) + '.');
      E.changed(); if (o.onChange) o.onChange(chosen.slice());
    }
    function toggle(i) {
      var t = matches[i]; if (!t) return;
      if (chosen.indexOf(t) >= 0) remove(t); else add(t);
      input.value = ''; render(false); setActive(Math.min(i, matches.length - 1));
    }
    bin.on(input, 'input', function () { render(false); if (!P.isOpen()) P.show(); });
    bin.on(input, 'click', function () { if (!P.isOpen()) { render(false); P.show(); } });
    bin.on(input, 'keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowDown') { e.preventDefault(); if (!P.isOpen()) { render(false); P.show(); setActive(0); } else setActive(active + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); if (P.isOpen()) setActive(active - 1); }
      else if (k === 'Enter') { if (P.isOpen() && active >= 0) { e.preventDefault(); toggle(active); } }
      else if (k === 'Escape') { if (P.isOpen()) { e.preventDefault(); e.stopPropagation(); P.close(false); } }
      else if (k === 'Backspace' && input.value === '' && chosen.length) { e.preventDefault(); remove(chosen[chosen.length - 1]); }
      else if (k === 'Tab') { if (P.isOpen()) P.close(false); }
    });
    bin.on(input, 'blur', function () { if (P.isOpen()) P.close(false); });
    bin.on(box, 'click', function (e) { if (e.target === box || e.target === ul) input.focus(); });
    bin.on(list, 'click', function (e) {
      var op = e.target.closest('.tx-pk-opt'); if (!op) return;
      var i = $$('.tx-pk-opt', list).indexOf(op);
      if (op.getAttribute('aria-disabled') === 'true') { nudge(box); live(text.limit(max)); return; }
      toggle(i);
    });
    bin.on(list, 'pointermove', function (e) { var op = e.target.closest('.tx-pk-opt'); if (!op) return; var opts = $$('.tx-pk-opt', list), i = opts.indexOf(op); if (i !== active) { opts.forEach(function (x) { x.classList.toggle('is-active', x === op); }); active = i; input.setAttribute('aria-activedescendant', op.id); } });
    function put(v) { chosen = []; ul.textContent = ''; (v || []).forEach(function (t) { if (options.indexOf(t) >= 0 && chosen.length < max && chosen.indexOf(t) < 0) { chosen.push(t); ul.appendChild(chip(t)); } }); paintMeta(); }
    var need = o.required || input.required; input.required = false; bin.add(function () { input.required = !!need; });
    E = S.entry(el, bin, Object.assign({}, o, { required: need }), { read: function () { return chosen; }, form: function () { return chosen.slice(); }, restore: function () { input.value = ''; put(o.value); }, focus: function () { return input; }, target: function () { return box; },
      controls: function () { return [input].concat($$('button', ul)); }, message: 'Please select at least one ' + noun[0] + '.' });
    put(o.value);
    return E.join({ get value() { return chosen.slice(); }, set: function (v) { put(v); E.write(); }, add: add, remove: remove });
  }

  Object.assign(S, { datePicker: datePicker, dateRangePicker: dateRangePicker, timeSlots: timeSlots, timeField: timeField, select: select, combobox: combobox, tags: tags,
    formatDate: fmt });
})();

/* Scenes: seven larger moments for the event site, written for this book with no dependencies.
   litText(el)                       words brighten as the passage is scrolled through
   lineUp(el, {onChange})            portraits as tabs, the chosen one widens
   tearTicket(el, {button, onTear})  returns { tear(), reset() }
   widePicture(el)                   a photograph grows to full width on scroll
   board(el, {cols, lines})          split-flap text, returns { set(text) }
   sessionStack(el)                  session cards pin and stack
   sectionIndex(nav)                 numbered page index that follows the reader
   The scrolling ones follow the nearest scrolling ancestor and return a function or { destroy }. */
(function () {
  var S = window.TEDxStage;
  function $(q, r) { return typeof q === 'string' ? (r || document).querySelector(q) : q; }
  function $$(q, r) { return Array.prototype.slice.call(r.querySelectorAll(q)); }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function scroller(el) {
    for (var p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement)
      if (/(auto|scroll)/.test(getComputedStyle(p).overflowY)) return p;
    return null;
  }
  /* calls fn({ top, height, end }) on scroll and resize, once a frame, only while el is near the view */
  function follow(el, fn) {
    var box = scroller(el), target = box || window, queued = 0;
    function run() {
      queued = 0;
      var r = box && box.getBoundingClientRect(), d = document.documentElement;
      var y = box ? box.scrollTop : window.scrollY, h = box ? box.clientHeight : window.innerHeight, full = box ? box.scrollHeight : d.scrollHeight;
      fn({ top: box ? r.top + box.clientTop : 0, height: h, end: full > h + 1 && y + h >= full - 2, box: box });
    }
    function ask() { if (!queued) queued = requestAnimationFrame(run); }
    target.addEventListener('scroll', ask, { passive: true }); window.addEventListener('resize', ask);
    var ro = 'ResizeObserver' in window ? new ResizeObserver(ask) : null; if (ro) ro.observe(el);
    var quiet = S.onReduced(ask); run();
    return function () { quiet(); target.removeEventListener('scroll', ask); window.removeEventListener('resize', ask); if (ro) ro.disconnect(); cancelAnimationFrame(queued); };
  }

  /* what the scrolling scenes return: a function that stops them, which is also their destroy() */
  function stopper(bin, stop) { bin.add(stop); var f = function () { bin.destroy(); }; f.destroy = f; return f; }

  function litText(el) {
    
    el = $(el); if (!el) return function () {};
    var bin = S.bin(el, 'litText', true);
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [], ws = [], best = 0;
    while (walk.nextNode()) nodes.push(walk.currentNode);
    nodes.forEach(function (n) {
      var f = document.createDocumentFragment();
      n.nodeValue.split(/(\s+)/).forEach(function (t) {
        if (!t) return;
        if (/^\s+$/.test(t)) { f.appendChild(document.createTextNode(' ')); return; }
        var s = document.createElement('span'); s.className = 'tx-lit__w'; s.textContent = t; f.appendChild(s); ws.push(s);
      });
      n.parentNode.replaceChild(f, n);
    });
    el.classList.add('is-lit-on');
    return stopper(bin, follow(el, function (v) {
      var r = el.getBoundingClientRect(), H = r.height;
      var p = S.reduced() || v.end ? 1 : clamp((v.top + v.height * 0.85 - r.top) / (v.height * 0.35 + H / 2)) /* done once the passage is centred */;
      if (p > best) best = p; /* a word that has been lit stays lit */
      ws.forEach(function (w, i) { w.style.setProperty('--l', clamp((best * (ws.length + 4) - i) / 4).toFixed(3)); });
    }));
  }

  function lineUp(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'lineUp');
    var strip = $('.tx-lineup__strip', el), tabs = $$('.tx-lineup__p', el), at = -1, wait = 0;
    var panels = tabs.map(function (t) { return document.getElementById(t.getAttribute('aria-controls')); });
    function show(i, focus) {
      if (i === at) return; at = i;
      tabs.forEach(function (t, n) {
        t.setAttribute('aria-selected', String(n === i)); t.tabIndex = n === i ? 0 : -1;
        if (panels[n]) { panels[n].classList.toggle('is-on', n === i); }
      });
      if (focus) tabs[i].focus({ preventScroll: true });
      if (strip.scrollWidth > strip.clientWidth + 12) strip.scrollTo({ left: tabs[i].offsetLeft - strip.offsetLeft - 40, behavior: S.reduced() ? 'auto' : 'smooth' });
      if (o.onChange) o.onChange(i);
    }
    tabs.forEach(function (t, i) {
      bin.on(t, 'click', function () { clearTimeout(wait); show(i); });
      bin.on(t, 'pointerenter', function (e) { if (e.pointerType === 'mouse') { clearTimeout(wait); wait = setTimeout(function () { show(i); }, 90); } });
      bin.on(t, 'pointerleave', function () { clearTimeout(wait); });
      bin.on(t, 'keydown', function (e) {
        var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (n == null) return; e.preventDefault(); show((n + tabs.length) % tabs.length, true);
      });
    });
    show(Math.max(0, tabs.findIndex(function (t) { return t.getAttribute('aria-selected') === 'true'; })));
    bin.add(function () { clearTimeout(wait); });
    return { show: show, destroy: bin.destroy };
  }

  function tearTicket(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'tearTicket', true);
    var stub = $('.tx-ticket__stub', el), btn = o.button && $(o.button), x0 = null, t = 0;
    el.classList.add('tx-ticket--tear');
    function put(v) { t = v; stub.style.setProperty('--t', v.toFixed(3)); }
    function let_go() { x0 = null; stub.classList.remove('is-held'); }
    function tear() {
      if (el.hasAttribute('data-torn')) return;
      let_go(); put(1); el.setAttribute('data-torn', ''); if (btn) btn.setAttribute('aria-disabled', 'true'); /* it keeps the keyboard focus */
      if (navigator.vibrate && !S.reduced()) navigator.vibrate(12);
      if (o.onTear) o.onTear();
    }
    bin.on(stub, 'pointerdown', function (e) {
      if (e.button || el.hasAttribute('data-torn')) return;
      x0 = e.clientX; stub.classList.add('is-held'); stub.setPointerCapture(e.pointerId);
    });
    bin.on(stub, 'pointermove', function (e) { if (x0 == null) return; put(clamp((e.clientX - x0) / 72)); if (t >= 1) tear(); });
    ['pointerup', 'pointercancel'].forEach(function (n) { bin.on(stub, n, function () { if (x0 != null) { let_go(); put(0); } }); });
    if (btn) bin.on(btn, 'click', tear);
    return { tear: tear, reset: function () { el.removeAttribute('data-torn'); put(0); if (btn) btn.removeAttribute('aria-disabled'); }, destroy: bin.destroy };
  }

  function widePicture(el) {
    el = $(el); var ph = $('.tx-wide__photo', el);
    return stopper(S.bin(el, 'widePicture'), follow(ph, function (v) {
      var r = ph.getBoundingClientRect(), a = v.top + v.height * 0.95, b = v.top + Math.max(v.height * 0.12, (v.height - r.height) / 2);
      var p = S.reduced() || v.end ? 1 : clamp((a - r.top) / (a - b));
      ph.style.setProperty('--c', (1 - Math.pow(1 - p, 2)).toFixed(4));
    }));
  }

  var FLAPS = 'abcdefghijklmnoprstuvwyz0123456789';
  function board(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'board', true);
    var text = el.textContent.trim(), max = o.cols || 20, lines = o.lines || 1, cols = 0, cells = [], run = 0;
    var said = document.createElement('span'), face = document.createElement('div');
    said.className = 'tx-sr'; face.className = 'tx-flap'; face.setAttribute('aria-hidden', 'true');
    el.textContent = ''; el.appendChild(said); el.appendChild(face);
    function wrap(s) {
      var out = [''];
      s.split(/\s+/).forEach(function (w) {
        var l = out[out.length - 1], j = l ? l + ' ' + w : w;
        if (j.length <= cols) out[out.length - 1] = j; else if (l) out.push(w); else out[out.length - 1] = w;
      });
      return out;
    }
    function build() {
      var w = el.clientWidth || 320, c = Math.max(Math.min(8, max), Math.min(max, Math.floor((w + 2) / ((o.min || 17) + 2))));
      /* a word longer than the row needs a row that fits it */
      c = Math.max(c, Math.min(max, Math.max.apply(null, text.split(/\s+/).map(function (x) { return x.length; }))));
      face.style.setProperty('--cell', Math.min(26, (w + 2) / c - 2).toFixed(2) + 'px');
      if (c === cols) return false;
      cols = c; face.style.setProperty('--cols', c); return true;
    }
    function rows(n) {
      while (face.children.length > n) { face.lastChild.remove(); cells.length -= cells.length ? cells.perRow : 0; }
    }
    function half(k, ch) { var i = document.createElement('i'); i.className = k; i.textContent = ch; return i; }
    function grid(n) {
      if (cells.perRow !== cols) { face.textContent = ''; cells = []; cells.perRow = cols; }
      rows(n);
      while (face.children.length < n) {
        var row = document.createElement('div'); row.className = 'tx-flap__line';
        for (var i = 0; i < cols; i++) {
          var c = document.createElement('span'); c.className = 'tx-flap__c';
          c.appendChild(half('t', '')); c.appendChild(half('b', '')); row.appendChild(c); cells.push({ el: c, ch: '' });
        }
        face.appendChild(row);
      }
    }
    function put(c, ch) { c.ch = ch; c.el.children[0].textContent = ch; c.el.children[1].textContent = ch; }
    function flip(c, ch, ms) {
      var old = c.ch, top = half('t', old), low = half('b', ch);
      c.el.children[0].textContent = ch; c.ch = ch;
      c.el.appendChild(top); c.el.appendChild(low);
      top.animate([{ transform: 'rotateX(0)', filter: 'brightness(1)' }, { transform: 'rotateX(-90deg)', filter: 'brightness(0.45)' }], { duration: ms / 2, easing: 'ease-in', fill: 'forwards' });
      var a = low.animate([{ transform: 'rotateX(90deg)', filter: 'brightness(1.7)' }, { transform: 'rotateX(0)', filter: 'brightness(1)' }], { duration: ms / 2, delay: ms / 2, easing: 'ease-out', fill: 'both' });
      return a.finished.then(function () { c.el.children[1].textContent = ch; top.remove(); low.remove(); }, function () {});
    }
    function clean() { cells.forEach(function (c) { while (c.el.children.length > 2) c.el.lastChild.remove(); put(c, c.ch); }); }
    function paint(still) {
      var id = ++run; clean();
      var ls = wrap(text), n = Math.max(lines, ls.length); grid(n);
      var want = []; for (var r = 0; r < n; r++) for (var i = 0; i < cols; i++) want.push((ls[r] || '')[i] || '');
      if (still || S.reduced()) {
        cells.forEach(function (c, k) { put(c, want[k]); });
        if (!still) { face.classList.remove('is-swap'); void face.offsetWidth; face.classList.add('is-swap'); }
        return;
      }
      cells.forEach(function (c, k) {
        if (c.ch === want[k]) return;
        var left = want[k] ? 3 + (k * 7) % 4 : 1;
        setTimeout(function step() {
          if (id !== run) return;
          left--; flip(c, left > 0 ? FLAPS[(k * 11 + left * 5) % FLAPS.length] : want[k], left > 0 ? 80 : 150).then(function () { if (left > 0) step(); });
        }, (k % cols) * 28 + Math.floor(k / cols) * 90);
      });
    }
    said.textContent = text; build(); paint(true);
    var ro = 'ResizeObserver' in window ? new ResizeObserver(function () { if (build()) paint(true); }) : null; if (ro) ro.observe(el);
    bin.add(function () { run++; if (ro) ro.disconnect(); });
    return { destroy: bin.destroy, set: function (s) { text = String(s).trim(); said.textContent = text; build(); paint(false); } };
  }

  function sessionStack(el) {
    el = $(el);
    var bin = S.bin(el, 'sessionStack'); var cards = $$(':scope > li', el), peek, from, on = false;
    cards.forEach(function (c, i) { c.style.setProperty('--n', i); /* matching margins let the whole stack leave together */
      c.style.setProperty('--mb', cards.length - 1 - i); if (i) c.style.setProperty('--mt', cards.length - i); });
    var stop = follow(el, function (v) {
      var cs = getComputedStyle(el); peek = parseFloat(cs.getPropertyValue('--peek')); from = parseFloat(cs.getPropertyValue('--from'));
      /* a card taller than the space left would hide its own ending, so the list stays plain then */
      on = !S.reduced() && cards.every(function (c, i) { return from + i * peek + c.offsetHeight <= v.height - 8; });
      el.classList.toggle('is-pinned', on);
      var tops = cards.map(function (c) { return c.getBoundingClientRect().top; });
      cards.forEach(function (c, i) {
        var next = tops[i + 1], h = c.offsetHeight;
        c.style.setProperty('--k', on && next != null ? clamp(1 - (next - tops[i] - peek) / Math.max(1, h - peek)).toFixed(3) : 0);
      });
    });
    /* keyboard focus inside a covered card scrolls back to it */
    bin.on(el, 'focusin', function (e) {
      var i = cards.findIndex(function (c) { return c.contains(e.target); });
      if (!on || i < 0 || i === cards.length - 1 || parseFloat(cards[i].style.getPropertyValue('--k')) < 0.15) return;
      var gap = parseFloat(getComputedStyle(el).rowGap) || 0, box = scroller(el), y = 0;
      for (var n = 0; n < i; n++) y += cards[n].offsetHeight + gap;
      var top = el.getBoundingClientRect().top - (box ? box.getBoundingClientRect().top : 0) + y - from - i * peek;
      (box || window).scrollBy({ top: top });
    });
    return stopper(bin, stop);
  }

  function sectionIndex(nav) {
    nav = $(nav);
    var bin = S.bin(nav, 'sectionIndex'); var links = $$('a[href^="#"]', nav);
    var secs = links.map(function (a) { return document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); });
    var first = secs.filter(Boolean)[0], stop = function () {};
    function near(e) {
      links.forEach(function (a) {
        var r = a.getBoundingClientRect(), d = e ? Math.abs(e.clientY - r.top - r.height / 2) : 1e4;
        a.style.setProperty('--near', S.reduced() ? 0 : Math.pow(clamp(1 - d / 110), 1.5).toFixed(3));
      });
    }
    bin.on(nav, 'pointermove', near); bin.on(nav, 'pointerleave', function () { near(null); });
    if (first) stop = follow(first, function (v) {
      var at = 0;
      secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top <= v.top + v.height * 0.35) at = i; });
      if (v.end) at = links.length - 1;
      links.forEach(function (a, i) { if (i === at) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    });
    return stopper(bin, stop);
  }

  Object.assign(S, { litText: litText, lineUp: lineUp, tearTicket: tearTicket, widePicture: widePicture, board: board, sessionStack: sessionStack, sectionIndex: sectionIndex });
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

/* shake(el): a clear side-to-side shake for a field that is wrong, plus a short buzz on
   phones that support it. Under reduced motion the outline pulses instead of moving.
   validateForm(form, {fields, groups, summary, noun}): checks a whole form on submit. */
(function () {
  var S = window.TEDxStage;
  var ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.3v.2"/></svg>';
  var seq = 0;
  function $(x) { return typeof x === 'string' ? document.querySelector(x) : x; }

  function shake(el) {
    el = $(el); if (!el) return;
    el.classList.remove('tx-shake'); void el.offsetWidth; el.classList.add('tx-shake');
    el.addEventListener('animationend', function done() { el.classList.remove('tx-shake'); el.removeEventListener('animationend', done); });
    if (!S.reduced() && navigator.vibrate && window.matchMedia && matchMedia('(pointer: coarse)').matches) { try { navigator.vibrate([18, 40, 18]); } catch (e) { /* not allowed here */ } }
  }

  /* Error line under a group (radio cards, a consent box, a select). */
  function groupError(host, focusEl, msg) {
    /* A checkbox row is a flex label, so its error goes underneath it rather than inside. */
    var after = host.matches('label'), nx = host.nextElementSibling;
    var old = after ? (nx && nx.classList.contains('tx-err') ? nx : null) : host.querySelector(':scope > .tx-err');
    if (!msg) { if (old) old.remove(); host.removeAttribute('data-invalid'); if (focusEl) { focusEl.removeAttribute('aria-invalid'); if (old) { var left = (focusEl.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (x) { return x && x !== old.id; }).join(' '); if (left) focusEl.setAttribute('aria-describedby', left); else focusEl.removeAttribute('aria-describedby'); } } return false; }
    if (!old) { old = document.createElement('p'); old.className = 'tx-err'; old.id = 'tx-gerr-' + (++seq); old.innerHTML = ALERT + '<span></span>'; if (after) host.insertAdjacentElement('afterend', old); else host.appendChild(old); }
    old.querySelector('span').textContent = msg;
    host.setAttribute('data-invalid', '');
    if (focusEl) { focusEl.setAttribute('aria-invalid', 'true'); var d = focusEl.getAttribute('aria-describedby') || ''; if (d.indexOf(old.id) < 0) focusEl.setAttribute('aria-describedby', (d + ' ' + old.id).trim()); }
    return true;
  }

  /* fields: what field(), a picker, guestRows() or fileDrop() returned.
     groups: [{ el, message, check(el) -> bool, focus(el) -> element, shake(el) -> element }]
     Built-in kinds by markup: anything enhanced by this library, a fieldset of radios, a required
     checkbox, or a wrapper around a native control. Pickers marked required are found by themselves. */
  function kindOf(g) {
    var el = $(g.el), E = el._txEntry;
    /* Every picker, stepper, code field and file drop from this library brings its own check. */
    if (E) return { el: el, entry: E, ok: function () { return !E.message(g.must); }, get focus() { return E.focus(); }, get target() { return E.target(); }, get text() { return g.message && E.message(true) ? g.message : E.message(g.must); } };
    if (g.check) return { el: el, ok: function () { return g.check(el); }, focus: g.focus ? g.focus(el) : el, target: g.shake ? g.shake(el) : el };
    if (el.querySelector('input[type="radio"]')) return { el: el, ok: function () { return !!el.querySelector('input:checked'); }, focus: el.querySelector('input'), target: el.querySelector('.tx-rcards') || el };
    if (el.matches('.tx-check') || el.querySelector('input[type="checkbox"]')) { var cb = el.querySelector('input[type="checkbox"]'); return { el: el, ok: function () { return cb.checked; }, focus: cb, target: el.querySelector('.tx-check__box') || el }; }
    var native = el.matches('select, input, textarea') ? el : el.querySelector('select, input:not([type="hidden"]), textarea');
    if (!native) throw new Error('validateForm: this group has no control to check, so please give it a check(el) function.');
    return { el: el, ok: function () { return !!native.value; }, focus: el.querySelector('[role="combobox"]') || native, target: el.querySelector('.tx-pk-trigger') || native };
  }

  function validateForm(form, o) {
    form = $(form); o = o || {};
    var bin = S.bin(form, 'validateForm'), listed = (o.groups || []).map(function (g) { return Object.assign({ must: true }, g); }), own = [], people = [];
    (o.fields || []).forEach(function (f) { if (f.rows) people.push(f); else if (f.input) own.push(f); else listed.push({ el: f.el, must: false }); });
    [].forEach.call(form.querySelectorAll('*'), function (n) { if (n._txEntry && n._txEntry.required() && !listed.some(function (g) { return $(g.el) === n; })) listed.push({ el: n }); });
    var groups = listed.map(function (g) { var k = kindOf(g); k.message = g.message; k.label = g.label; return k; });
    /* guestRows() can gain and lose fields, so its list is read again each time. */
    function every() { return people.reduce(function (a, g) { return a.concat(g.rows()); }, own); }
    function order(a, b) { return a === b ? 0 : a.compareDocumentPosition(b) & 4 ? -1 : 1; }
    var sum = o.summary ? $(o.summary) : null, tried = false;
    function check(g) { var m = g.ok() ? '' : g.text || g.message; if (g.entry) return g.entry.setError(m); return groupError(g.el, g.focus, m); }
    /* Once someone has tried to submit, each group clears its error the moment it is fixed. */
    groups.forEach(function (g) {
      ['change', 'click', 'keyup'].forEach(function (ev) { bin.on(g.el, ev, function () { if (tried) setTimeout(function () { check(g); update(); }, 0); }); });
    });
    /* Fields clear their own error a moment after a change or blur, so the summary waits for them. */
    ['focusout', 'input', 'change'].forEach(function (ev) { bin.on(form, ev, function () { if (tried) setTimeout(update, 150); }); });
    /* A reset clears every message as well as every answer. */
    bin.onReset(form, function () { tried = false; groups.forEach(function (g) { if (g.entry) g.entry.setError(''); else groupError(g.el, g.focus, ''); }); update(); });
    function problems() {
      var out = [];
      every().forEach(function (f) { var w = f.input.closest('.tx-tf'); if (w && w.hasAttribute('data-invalid')) out.push({ el: f.input, text: labelOf(w) }); });
      groups.forEach(function (g) { if (g.el.hasAttribute('data-invalid')) out.push({ el: g.focus, text: g.label || labelOf(g.el) }); });
      return out.sort(function (a, b) { return order(a.el, b.el); });
    }
    /* The summary names each field by its label, so it stays short on a phone. */
    function labelOf(el) {
      var by = (el.getAttribute('aria-labelledby') || '').split(' ')[0];
      var l = el.querySelector('.tx-tf__label') || (by && document.getElementById(by)) || el.querySelector(':scope > legend');
      if (!l) { var s = el.querySelector('select, input'); l = s && s.id ? document.querySelector('label[for="' + s.id + '"]') : null; }
      if (!l && el.closest('.tx-field')) l = el.closest('.tx-field').querySelector('label, .tx-label');
      return l ? l.textContent.trim() : 'This field';
    }
    function update() {
      if (!sum) return;
      var p = problems();
      if (!p.length) { sum.hidden = true; return; }
      var n = p.length;
      sum.innerHTML = ALERT + '<div><b>' + (n === 1 ? 'One field requires' : n + ' fields require') + ' attention</b> before we can ' + (o.noun || 'send this') + '. Please review the following:<ul>' +
        p.map(function (x, i) { return '<li><a href="#" data-i="' + i + '"></a></li>'; }).join('') + '</ul></div>';
      Array.prototype.forEach.call(sum.querySelectorAll('a'), function (a, i) {
        a.textContent = p[i].text || 'This field';
        a.onclick = function (e) { e.preventDefault(); p[i].el.focus(); };
      });
      sum.hidden = false;
    }
    return {
      /* Returns true when everything is fine. Otherwise it shakes every broken control,
         shows the summary and moves focus to the first problem. */
      check: function () {
        tried = true;
        var bad = [];
        every().forEach(function (f) { if (!f.validate()) bad.push({ focus: f.input, target: f.input.closest('.tx-tf') ? f.input.closest('.tx-tf').querySelector('.tx-tf__box') : f.input }); });
        groups.forEach(function (g) { if (check(g)) bad.push({ focus: g.focus, target: g.target }); });
        if (o.extra) o.extra().forEach(function (x) { bad.push(x); });
        update(); bad.sort(function (a, b) { return order(a.focus || a.target, b.focus || b.target); });
        if (!bad.length) return true;
        bad.forEach(function (b, i) { setTimeout(function () { shake(b.target); }, i * 40); });
        if (bad[0].focus) bad[0].focus.focus({ preventScroll: false });
        return false;
      },
      update: update, destroy: bin.destroy
    };
  }

  Object.assign(S, { shake: shake, validateForm: validateForm, groupError: groupError });
})();

/* timeWheel(el, {step, value, name, required, onChange}): hour, minute and AM/PM wheels. value is
   minutes after midnight or "14:30". Returns { value, get, set, reset, disable, validate, destroy }. */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function timeWheel(el, o) {
    el = $(el); o = o || {};
    /* A wheel always shows a time, so a required one counts as answered only once it has been moved. */
    var bin = S.bin(el, 'picker', true), E, touched = o.value != null;
    function mins(x) { if (x == null || x === '') return null; if (typeof x === 'number') return x; var p = /^(\d{1,2}):(\d{2})$/.exec(x); return p ? +p[1] * 60 + +p[2] : null; }
    var step = o.step || 5, ROW = 44, ms = [], v = mins(o.value) == null ? 540 : mins(o.value), start = v, was = touched, said = null;
    for (var m = 0; m < 60; m += step) ms.push(m);
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    var defs = [
      { name: 'Hour', items: [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(String) },
      { name: 'Minute', items: ms.map(pad) },
      { name: 'AM or PM', items: ['AM', 'PM'] }
    ];
    el.classList.add('tx-wheel'); el.setAttribute('role', 'group'); el.textContent = '';
    var cols = defs.map(function (d, i) {
      if (i === 1) { var s = document.createElement('span'); s.className = 'tx-wheel__sep'; s.setAttribute('aria-hidden', 'true'); s.textContent = ':'; el.appendChild(s); }
      var cell = document.createElement('div'), c = document.createElement('div');
      cell.className = 'tx-wheel__cell'; c.className = 'tx-wheel__col'; c.tabIndex = 0;
      c.setAttribute('role', 'spinbutton'); c.setAttribute('aria-label', d.name); c.setAttribute('aria-valuemin', 0); c.setAttribute('aria-valuemax', d.items.length - 1);
      c.innerHTML = d.items.map(function (t) { return '<span aria-hidden="true"><b>' + t + '</b></span>'; }).join('');
      cell.appendChild(c); el.appendChild(cell);
      var api = { el: c, at: 0, n: d.items.length, go: null }, typed = '', typedT = 0, idle = 0;
      function draw() {
        var y = c.scrollTop / ROW, at = Math.max(0, Math.min(api.n - 1, Math.round(y)));
        for (var k = 0; k < api.n; k++) {
          var q = k - y, b = c.children[k].firstChild, a = Math.min(3, Math.abs(q));
          b.style.setProperty('--r', (-q * 20).toFixed(1) + 'deg'); b.style.setProperty('--o', (1 - a * 0.3).toFixed(2)); b.style.setProperty('--s', (1 - a * 0.07).toFixed(3));
        }
        if (at !== api.at) { api.at = at; label(); }
      }
      function label() { c.setAttribute('aria-valuenow', api.at); c.setAttribute('aria-valuetext', d.items[api.at]); }
      api.go = function (k, still) {
        k = Math.max(0, Math.min(api.n - 1, k)); api.at = k; label();
        c.scrollTo({ top: k * ROW, behavior: still || S.reduced() ? 'auto' : 'smooth' }); if (still) draw(); settle();
      };
      function settle() { clearTimeout(idle); idle = setTimeout(tell, 140); }
      bin.on(c, 'scroll', function () { requestAnimationFrame(draw); settle(); }, { passive: true });
      bin.on(c, 'click', function (e) { var s = e.target.closest('span'); if (s && !E.disabled()) api.go(Array.prototype.indexOf.call(c.children, s)); });
      bin.on(c, 'keydown', function (e) {
        if (E.disabled()) return;
        /* Up moves to the later value, as a spinbutton does */
        var k = { ArrowUp: api.at + 1, ArrowDown: api.at - 1, PageUp: api.at + 3, PageDown: api.at - 3, Home: 0, End: api.n - 1 }[e.key];
        if (k != null) { e.preventDefault(); api.go(k); return; }
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var to = cols[i + (e.key === 'ArrowRight' ? 1 : -1)]; if (to) { e.preventDefault(); to.el.focus(); } return; }
        if (!/^[0-9apAP]$/.test(e.key) || e.metaKey || e.ctrlKey) return;
        clearTimeout(typedT); typed += e.key.toLowerCase(); typedT = setTimeout(function () { typed = ''; }, 900);
        var hit = d.items.findIndex(function (t) { return i === 1 && typed.length > 1 ? t === typed : i === 0 ? t === typed : t.toLowerCase().indexOf(typed) === 0; });
        if (hit >= 0) { e.preventDefault(); api.go(hit); }
      });
      api.stop = function () { clearTimeout(idle); clearTimeout(typedT); }; api.draw = draw; return api;
    });
    function get() { return (cols[2].at * 12 + cols[0].at) * 60 + ms[cols[1].at]; }
    function text(t) { var h = Math.floor(t / 60); return ((h % 12) || 12) + ':' + pad(t % 60) + ' ' + (h >= 12 ? 'PM' : 'AM'); }
    function tell() { var t = get(); if (t === said) return; var first = said == null; said = t; if (first) return; touched = true; E.changed(); if (o.onChange) o.onChange(t, text(t)); }
    function set(t, still) { cols[0].go(Math.floor(t / 60) % 12, still); cols[1].go(Math.round((t % 60) / step), still); cols[2].go(t >= 720 ? 1 : 0, still); }
    set(v, true); said = get();
    bin.add(function () { cols.forEach(function (c) { c.stop(); }); });
    /* a wheel built inside a closed dialog has no height yet, so place it again once it appears */
    if ('IntersectionObserver' in window) { var seen = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { seen.disconnect(); cols.forEach(function (c) { c.go(c.at, true); }); } }); seen.observe(el); bin.add(function () { seen.disconnect(); }); }
    E = S.entry(el, bin, o, { read: function () { return touched ? get() : null; }, form: function () { var t = get(); return touched ? pad(Math.floor(t / 60)) + ':' + pad(t % 60) : ''; }, message: 'Please choose a time.',
      restore: function () { touched = was; said = start; set(start, true); }, focus: function () { return cols[0].el; }, target: function () { return el; }, controls: function () { return cols.map(function (c) { return c.el; }); } });
    return E.join({ get value() { return touched ? get() : null; }, get: get, set: function (t) { said = mins(t); touched = true; set(said); E.write(); } });
  }

  S.timeWheel = timeWheel;
})();
