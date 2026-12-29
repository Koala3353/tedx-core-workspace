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

  window.TEDxStage = { version: '6.2.0', reduced: reduced, onReduced: onReduced,
    countdown: countdown, rollDigits: rollDigits, tabs: tabs, accordion: accordion, morph: morph, nudge: nudge, celebrate: celebrate, drawArt: drawArt, spring: spring,
    timeLeft: timeLeft, destroy: destroy, bin: bin, entry: entry };
})();
/* calendarFile(event), calendarLinks(event) and addToCalendar(button, event).
   event: { title, start (ISO), end (ISO), where, note } */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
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

  Object.assign(S, { calendarFile: calendarFile, calendarLinks: calendarLinks, addToCalendar: addToCalendar });
})();

/* Dashboard helpers.
   chart(el)                       draws the bars in once, and swaps the picture for its table
   columns(el, { label, series, points })   a column chart inside a .tx-chart; points: [{ label, values: [n, n] }]
   checklist(el, { onChange })     keeps the count and the bar in step with the boxes
   saveBar(bar, form, { onSave })  appears when an answer changes; onSave returns a promise
   multiChoice(el, { empty, onChange })     a dropdown of checkboxes that states what is chosen */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function all(q, r) { return [].slice.call(r.querySelectorAll(q)); }
  function add(to, tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; to.appendChild(n); return n; }

  function chart(el) {
    el = $(el);
    var bin = S.bin(el, 'chart'), btn = el.querySelector('.tx-chart__swap'), plot = el.querySelector('.tx-chart__plot'), table = el.querySelector('.tx-table'), word = btn && btn.textContent;
    function show(asTable) { plot.hidden = asTable; table.hidden = !asTable; btn.setAttribute('aria-pressed', String(asTable)); }
    if (btn && plot && table) { show(false); bin.on(btn, 'click', function () { show(table.hidden); }); btn.textContent = word; }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { el.classList.add('is-drawn'); io.disconnect(); } }, { threshold: 0.2 });
      io.observe(el); bin.add(function () { io.disconnect(); });
    }
    bin.add(function () { el.classList.remove('is-drawn'); });
    return { showTable: function (on) { show(on !== false); }, destroy: bin.destroy };
  }

  function columns(el, o) {
    el = $(el);
    var bin = S.bin(el, 'columns', true), top = Math.max.apply(null, o.points.map(function (p) { return Math.max.apply(null, p.values); }).concat(1));
    var step = Math.pow(10, Math.floor(Math.log(top) / Math.LN10)), max = [1, 2, 4, 5, 10].map(function (k) { return k * step; }).filter(function (m) { return m >= top; })[0];
    if (max < 2) max = 2;
    el.textContent = ''; el.className = 'tx-cols'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', o.label);
    var y = add(el, 'div', 'tx-cols__y'); y.setAttribute('aria-hidden', 'true');
    [max, max / 2, 0].forEach(function (n) { add(y, 'span', '', n); });
    var p = add(el, 'div', 'tx-cols__p'), x = add(el, 'div', 'tx-cols__x'); x.setAttribute('aria-hidden', 'true');
    o.points.forEach(function (pt, i) {
      var said = pt.label + ': ' + pt.values.map(function (v, k) { return v + ' ' + o.series[k].toLowerCase(); }).join(', ');
      var g = add(p, 'div', 'tx-cols__g'); g.tabIndex = 0; g.setAttribute('role', 'img'); g.setAttribute('aria-label', said); g.setAttribute('data-tip', said);
      pt.values.forEach(function (v, k) { var b = add(g, 'i'); b.style.cssText = '--c:var(--c' + (k + 1) + ');--v:' + v / max * 100 + '%;--i:' + i; });
      add(x, 'span', '', pt.label);
    });
    var tip = S.tooltip(el); bin.add(tip.destroy);
    return { destroy: bin.destroy };
  }

  function checklist(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'checklist'), say = el.querySelector('[data-count]'), bar = el.querySelector('.tx-todo__bar i');
    function paint() {
      var boxes = all('input[type=checkbox]', el), done = boxes.filter(function (b) { return b.checked; }).length;
      if (say) say.textContent = done + ' of ' + boxes.length + ' done';
      if (bar) bar.style.setProperty('--v', boxes.length ? done / boxes.length : 0);
      return { done: done, total: boxes.length };
    }
    bin.on(el, 'change', function (e) { var c = paint(); if (o.onChange) o.onChange(e.target, c); });
    bin.onReset(el, paint); paint();
    return { refresh: paint, destroy: bin.destroy };
  }

  function saveBar(bar, form, o) {
    bar = $(bar); form = $(form); o = o || {};
    var bin = S.bin(bar, 'saveBar'), save = bar.querySelector('[data-save]'), undo = bar.querySelector('[data-discard]'), msg = bar.querySelector('p'), was = msg.textContent, busy = false, first = read();
    function read() { return JSON.stringify(Array.from(new FormData(form)).map(function (x) { return [x[0], x[1] && x[1].name || String(x[1])]; })); }
    function dirty() { return read() !== first; }
    function paint() { var on = dirty() || busy; if (on) bar.setAttribute('data-open', ''); else bar.removeAttribute('data-open'); if (!busy) msg.textContent = was; }
    function run() {
      if (busy || !dirty()) return; busy = true; var sent = read();
      S.morph(save, Promise.resolve(o.onSave ? o.onSave(new FormData(form)) : null), { doneLabel: 'Saved' }).then(function () { first = sent; busy = false; paint(); }, function () { busy = false; paint(); msg.textContent = o.failed || 'Your changes were not saved. Please try again.'; });
    }
    ['input', 'change'].forEach(function (n) { bin.on(form, n, function () { setTimeout(paint, 0); }); });
    bin.on(form, 'submit', function (e) { e.preventDefault(); run(); });
    bin.on(save, 'click', run); if (undo) bin.on(undo, 'click', function () { form.reset(); });
    bin.onReset(form, paint);
    bin.on(window, 'beforeunload', function (e) { if (dirty()) e.preventDefault(); });
    paint();
    return { dirty: dirty, save: run, destroy: bin.destroy };
  }

  function multiChoice(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'multiChoice'), btn = el.querySelector('button'), list = el.querySelector('.tx-multi__list'), val = el.querySelector('.tx-pk-trigger__val');
    function chosen() { return all('input:checked', list).map(function (i) { return i.value; }); }
    function paint() {
      var n = all('input', list), on = n.filter(function (i) { return i.checked; }).map(function (i) { return i.closest('label').textContent.trim(); });
      val.textContent = !on.length ? (o.empty || 'None') : on.length === n.length && o.all ? o.all : on.join(', ');
      val.classList.toggle('is-empty', !on.length);
    }
    var pop = S.popover(btn, list, { placement: 'bottom-start' }); bin.add(pop.destroy);
    bin.on(btn, 'click', function () { list.style.width = Math.max(220, btn.offsetWidth) + 'px'; });
    bin.on(list, 'change', function () { paint(); if (o.onChange) o.onChange(chosen()); });
    bin.onReset(el, paint); paint();
    return { get value() { return chosen(); }, open: pop.open, close: pop.close, destroy: bin.destroy };
  }

  Object.assign(S, { chart: chart, columns: columns, checklist: checklist, saveBar: saveBar, multiChoice: multiChoice });
})();

/* loader(el, { label, short }): the loading logo. The whole logo stays still above a row of dots and one line of text.
   Returns { say(text), replay(), progress(0 to 1), done(), destroy() }. Call progress() only with a real figure. */
(function () {
  var S = window.TEDxStage;
  /* The logo file sits next to stage.js (see Get started), so resolve it from this script's own URL. */
  var me = document.currentScript && document.currentScript.src;
  var LOGO_SRC = me ? new URL('tedx-logo-on-dark.png', me).href : 'tedx-logo-on-dark.png';
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function picture(src) { return '<img alt="" width="2087" height="322" draggable="false" src="' + src + '">'; }
  var DOTS = '<span class="tx-dots" aria-hidden="true"></span>';
  function shown(img, fn) { if (img && img.decode) img.decode().then(fn, fn); else fn(); }

  function loader(el, o) {
    el = $(el); o = o || {};
    var said = o.label || 'Loading';
    if (!el.querySelector('.tx-loader__set')) {
      var own = el.querySelector('.tx-logo');
      el.innerHTML = '<span class="tx-loader__set"><span class="tx-loader__mark" aria-hidden="true">' + (own ? '' : picture(LOGO_SRC)) + '</span>' + DOTS + (o.label === false ? '' : '<span class="tx-loader__label"></span>') + '</span>';
      if (own) el.querySelector('.tx-loader__mark').appendChild(own);
    }
    var lab = el.querySelector('.tx-loader__label'), dots = el.querySelector('.tx-dots'), leaving;
    function tell(text) { said = text; if (lab) lab.textContent = text; el.setAttribute('aria-label', text); }
    if (lab) lab.textContent = said;
    el.classList.add('tx-loader'); if (o.short) el.classList.add('tx-loader--short');
    el.setAttribute('role', 'status'); el.setAttribute('aria-label', said);
    function replay() { el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on'); }
    function progress(p) {
      p = Math.max(0, Math.min(1, +p || 0)); var pct = Math.round(p * 100);
      el.setAttribute('role', 'progressbar'); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', 100); el.setAttribute('aria-valuenow', pct);
      el.classList.add('is-measured'); dots.style.setProperty('--p', p);
      if (lab) lab.textContent = said + ', ' + pct + '%';
    }
    function done() {
      if (leaving) return leaving;
      el.dataset.leaving = ''; el.removeAttribute('role');
      if (S.reduced() || !el.animate) { el.remove(); return (leaving = Promise.resolve()); }
      return (leaving = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-out', fill: 'forwards' }).finished.then(function () { el.remove(); }));
    }
    shown(el.querySelector('img'), replay);
    var bin = S.bin(el, 'loader'); bin.add(function () { el.classList.remove('is-on'); el.textContent = ''; });
    return { say: tell, replay: replay, progress: progress, done: done, destroy: bin.destroy };
  }

  S.loader = loader;
})();

/* skeleton(el, { delay, min }): holds a skeleton back for 300ms so quick loads never flash,
   keeps it for at least 500ms once shown, then done(content) swaps the real content in. */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }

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
  Object.assign(S, { skeleton: skeleton });
})();

/* notice(el, {id, onClose}): one line above the page. Returns { close(), show(), destroy() }. */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }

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

  Object.assign(S, { notice: notice });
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

/* Red particles, exactly as in the core team dashboard.
   particles(el, { label }): a turning ring of dots inside an element.
   pageLoader({ label, within, icon }): the same ring over a page, shown only when the wait is noticeable.
   sectionLoader(el, { rows, label }): the ring, or a short wave of dots, in the space a list will fill.
   dotShape(el, { picture, motion }): dots that form an icon, a ring or the finished check, and fly between them.
   slide(el, { action, onConfirm, onDone, doneLabel }): slide to confirm, for the few actions that are final.
   finish(el, { label }): the particles that settle into a red circle with a check. slide() plays it for you. */
(function () {
  var S = window.TEDxStage, TAU = Math.PI * 2, GOLDEN = Math.PI * (3 - Math.sqrt(5)), EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function rand(a, b) { return a + Math.random() * (b - a); }
  function clamp(x) { return Math.max(0, Math.min(1, x)); }
  function ramp(a, b, x) { var t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }
  function token(el, name, fallback) { return getComputedStyle(el).getPropertyValue(name).trim() || fallback; }
  function rgb(el, name, fallback) {
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(token(el, name, '')); if (!m) return fallback;
    var h = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    return [0, 2, 4].map(function (i) { return parseInt(h.slice(i, i + 2), 16); });
  }
  function say(text) {
    var d = document.getElementById('tx-live');
    if (!d) { d = document.createElement('div'); d.id = 'tx-live'; d.className = 'tx-sr'; d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); }
    d.textContent = ''; setTimeout(function () { d.textContent = text; }, 40);
  }

  /* ---------- the ring ---------- */
  /* mood: 'turning' while something opens. 'broken' and 'lost' are for error pages, where the ring came apart or misses a piece. */
  function ring(canvas, mood) {
    mood = mood || 'turning'; var moving = mood === 'turning';
    var ctx = canvas.getContext('2d'), side = canvas.clientWidth, id = 0, began = performance.now(), dots = [], n, off;
    if (!ctx || !side) return function () {};
    var ratio = Math.min(window.devicePixelRatio || 1, 2), mid = side / 2, radius = side * 0.29, unit = Math.max(0.42, side / 132);
    canvas.width = canvas.height = Math.round(side * ratio); ctx.scale(ratio, ratio);
    n = side < 70 ? 42 : 84;
    for (var i = 0; i < n; i++) {
      var angle = i / n * TAU, gap = !moving && angle > TAU * 0.8 && angle < TAU * 0.97;
      if (gap && mood === 'lost') continue;
      dots.push({
        angle: angle, gap: gap, far: radius * (gap ? rand(1.2, 1.5) : i % 6 ? rand(0.94, 1.08) : rand(1.14, 1.44)),
        size: rand(0.9, 2.1) * unit, start: rand(0.5, 1.6), sway: rand(0, TAU), red: i % 7
      });
    }
    function draw(now) {
      var still = S.reduced(), t = still ? 1 : (now - began) / 1000, gather = 1 - Math.pow(1 - Math.min(1, t / 0.5), 3);
      var red = token(canvas, '--accent', '#eb0028'), ink = token(canvas, '--ink', '#f5f5f2');
      ctx.clearRect(0, 0, side, side);
      dots.forEach(function (d) {
        /* A bright arc runs round the ring, so it reads as moving even at a glance. */
        var turn = still || mood === 'broken' ? 0 : t * (moving ? 1.5 : 0.5), lead = still ? 1 : !moving ? 0.6 : (((d.angle - t * 2.6) / TAU) % 1 + 1) % 1;
        var r = d.far * (1 + d.start * (1 - gather)) + (still ? 0 : Math.sin(t * (moving ? 3 : 1.2) + d.sway) * 1.6 * unit);
        ctx.globalAlpha = gather * (moving ? 0.28 + 0.72 * lead * lead : d.gap ? 0.5 : 0.9); ctx.fillStyle = d.red ? red : ink;
        ctx.beginPath(); ctx.arc(mid + Math.cos(d.angle + turn) * r, mid + Math.sin(d.angle + turn) * r, d.size * (0.75 + 0.6 * lead), 0, TAU); ctx.fill();
      });
      id = still ? 0 : requestAnimationFrame(draw);
    }
    id = requestAnimationFrame(draw);
    off = S.onReduced(function () { cancelAnimationFrame(id); began = performance.now(); id = requestAnimationFrame(draw); });
    return function () { cancelAnimationFrame(id); off(); };
  }

  function particles(el, o) {
    el = $(el); o = o || {};
    var b = S.bin(el, 'particles', true), gone;
    el.classList.add('tx-ptc'); el.setAttribute('role', 'status');
    el.innerHTML = '<canvas aria-hidden="true"></canvas><span class="' + (o.label === false ? 'tx-sr' : 'tx-ptc__label') + '"></span>';
    el.lastChild.textContent = o.label || 'Loading';
    b.add(ring(el.firstChild, o.mood));
    b.add(function () { el.classList.remove('tx-ptc', 'is-leaving'); el.removeAttribute('role'); });
    return {
      destroy: b.destroy,
      /* Fades the ring out and then removes what the helper added. */
      done: function () { return gone || (gone = new Promise(function (ok) { el.classList.add('is-leaving'); setTimeout(function () { b.destroy(); ok(); }, S.reduced() ? 0 : 220); })); }
    };
  }

  /* ---------- the pictures ---------- */
  /* Points along the strokes of an icon, two dots wide, in its own 24 by 24 units. */
  function strokePoints(svg, gap) {
    var out = [];
    svg.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse').forEach(function (line) {
      var length = line.getTotalLength(), steps = Math.max(1, Math.round(length / gap)), side = gap * 0.42;
      for (var i = 0; i <= steps; i++) {
        var at = i / steps * length, p = line.getPointAtLength(at), a = line.getPointAtLength(Math.max(0, at - 0.1)), c = line.getPointAtLength(Math.min(length, at + 0.1));
        var dx = c.x - a.x, dy = c.y - a.y, long = Math.hypot(dx, dy) || 1;
        out.push([p.x - dy / long * side, p.y + dx / long * side], [p.x + dy / long * side, p.y - dx / long * side]);
      }
    });
    return out;
  }

  /* picture: 'ring', 'done', or a 24 by 24 line icon (an <svg>, a selector or its markup).
     motion: 'breathe', 'swing', 'float' or 'none'. enter: 'gather' or 'rise'. rest: seconds until it stands still. */
  function dotShape(el, o) {
    el = $(el); o = o || {};
    var b = S.bin(el, 'dotShape', true), count = o.dots || 340, LOOSE = 22, plan = { kind: 'ring', points: [], since: 0, motion: 'breathe' };
    var added = !el.classList.contains('tx-dotpic');
    el.classList.add('tx-dotpic'); el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<canvas></canvas><span class="tx-dotpic__plan"></span><svg class="tx-dotpic__check" viewBox="0 0 24 24"><path d="M6.5 12.5 10.3 16.2 17.5 8.6"/></svg>';
    var canvas = el.children[0], holder = el.children[1], ctx = canvas.getContext('2d');
    var side = el.clientWidth || 112, size = side * 1.7, mid = size / 2, R = side * 0.4, gap = R * Math.sqrt(Math.PI / count), scale = Math.max(0.75, Math.min(1.5, side / 120));
    var ratio = Math.min(window.devicePixelRatio || 1, 2), id = 0, began = performance.now(), last = began, awake = began, clock = 0, wave = -9, dots = [];
    canvas.width = canvas.height = Math.round(size * ratio);
    for (var i = 0; i < count; i++) {
      var seed = Math.random(), a = i / count * TAU + seed, far = mid * (0.7 + seed * 0.3), rise = o.enter === 'rise';
      dots.push({ seed: seed, vx: 0, vy: 0, r: 1, a: 0, gx: mid, gy: mid, gr: 1, ga: 0,
        x: rise ? mid + (seed - 0.5) * side * 1.3 : mid + Math.cos(a) * far, y: rise ? size + seed * side * 0.4 : mid + Math.sin(a) * far });
    }
    function aim(d, i, t) {
      var age = t - plan.since, wait = i / count * 0.22 + d.seed * 0.08, x = 0, y = 0, tone = 1, r = 1;
      if (plan.since && age < wait) return;
      if (plan.kind === 'ring') {
        var a = i / count * TAU, lead = (((a - t * 2.6) / TAU) % 1 + 1) % 1, far = R * (i % 6 ? 0.94 + d.seed * 0.13 : 1.1 + d.seed * 0.24);
        x = Math.cos(a + t * 1.5) * far; y = Math.sin(a + t * 1.5) * far; tone = 0.28 + 0.72 * lead * lead; r = (0.9 + d.seed * 1.1) * scale * (0.75 + 0.6 * lead);
      } else if (plan.kind === 'done') {
        var ur = Math.sqrt((i + 0.5) / count);
        x = Math.cos(i * GOLDEN) * ur * R; y = Math.sin(i * GOLDEN) * ur * R; r = gap * (ur > 0.66 ? 1.05 - (ur - 0.66) * 2.1 : 1.05);
      } else if (plan.points.length) {
        var p = plan.points[Math.floor(i / (count - LOOSE) * plan.points.length) % plan.points.length];
        x = (p[0] - 12) / 24 * side * 0.84; y = (p[1] - 12) / 24 * side * 0.84; r = (0.95 + d.seed * 0.5) * scale;
        if (i >= count - LOOSE) { var o2 = i * 2.4 + t * (0.25 + d.seed * 0.3), f = side * (0.55 + d.seed * 0.12); x = Math.cos(o2) * f; y = Math.sin(o2) * f; tone = 0.5; r = 0.9 * scale; }
        else if (plan.motion === 'swing') {
          var top = -side * 0.36, g = Math.sin(t * 5.2) * 0.17 * Math.max(0, Math.sin(t * 0.9)), c = Math.cos(g), s = Math.sin(g), yy = y - top, xx = x;
          x = xx * c - yy * s; y = top + xx * s + yy * c;
        } else if (plan.motion === 'float') y += Math.sin(t * 1.5) * side * 0.03;
        else if (plan.motion === 'breathe') { var k = 1 + Math.sin(t * 1.7) * 0.025; x *= k; y *= k; }
      }
      if (t - wave < 1.1) { var push = Math.exp(-Math.pow((Math.hypot(x, y) - (t - wave) * side * 1.5) / (side * 0.1), 2)) * 0.22; x *= 1 + push; y *= 1 + push; r *= 1 + push * 3; }
      d.gx = mid + x; d.gy = mid + y; d.gr = r; d.ga = tone; d.light = plan.kind !== 'done' && i % 7 === 0;
      d.pull = plan.kind === 'ring' ? 130 : 150; d.drag = plan.kind === 'done' ? 22 : 17;
      /* On the way to the next picture the dots lean into a turn. */
      if (plan.since && age < wait + 0.3) { var ex = d.x - mid, ey = d.y - mid; d.vx += -ey * 0.55; d.vy += ex * 0.55; }
    }
    function draw(now) {
      var calm = S.reduced(), dt = Math.min((now - last) / 1000, 1 / 30), t = clock = calm ? 99 : (now - began) / 1000; last = now;
      var red = token(canvas, '--accent', '#eb0028'), ink = token(canvas, '--ink', '#f5f5f2');
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, size, size);
      dots.forEach(function (d, i) {
        if (calm) plan.since = 0;
        aim(d, i, t);
        if (calm) { d.x = d.gx; d.y = d.gy; d.r = d.gr; d.a = d.ga; d.vx = d.vy = 0; }
        else {
          d.vx += (-d.pull * (d.x - d.gx) - d.drag * d.vx) * dt || 0; d.vy += (-d.pull * (d.y - d.gy) - d.drag * d.vy) * dt || 0; d.x += d.vx * dt; d.y += d.vy * dt;
          var ease = Math.min(1, dt * 9); d.r += (d.gr - d.r) * ease; d.a += (d.ga - d.a) * ease;
        }
        if (d.a < 0.01) return;
        ctx.globalAlpha = Math.min(1, d.a); ctx.fillStyle = d.light ? ink : red;
        ctx.beginPath(); ctx.arc(d.x, d.y, Math.max(0.1, d.r), 0, TAU); ctx.fill();
      });
      id = calm || (o.rest && now - awake > o.rest * 1000) ? 0 : requestAnimationFrame(draw);
    }
    function wake() { awake = performance.now(); if (!id) { last = awake; id = requestAnimationFrame(draw); } }
    function show(picture, motion) {
      var kind = picture === 'ring' || picture === 'done' ? picture : 'icon', svg;
      if (kind === 'icon') {
        holder.innerHTML = typeof picture === 'string' && picture.trim()[0] === '<' ? picture : $(picture).outerHTML; svg = holder.querySelector('svg');
        plan.points = strokePoints(svg, 24 * Math.max(2.9, side / 38) / side); holder.textContent = '';
      }
      plan.kind = kind; plan.motion = motion || o.motion || 'breathe'; plan.since = clock;
      el.toggleAttribute('data-done', kind === 'done'); wake();
    }
    show(o.picture || 'ring');
    b.add(S.onReduced(function () { cancelAnimationFrame(id); id = 0; began = performance.now(); wake(); }));
    b.add(function () { cancelAnimationFrame(id); el.textContent = ''; el.removeAttribute('data-done'); if (added) el.classList.remove('tx-dotpic'); });
    return { show: show, pulse: function () { wave = clock; wake(); }, destroy: b.destroy };
  }

  /* The ring becomes the icon of the page that is opening, then a ring again, until the page is ready. */
  function turns(el, icon) {
    var shape = dotShape(el, { picture: 'ring', dots: 200 }), on = false, t = setInterval(function () { on = !on; shape.show(on ? icon : 'ring'); }, 1300);
    return function () { clearInterval(t); shape.destroy(); };
  }

  /* For a list or a section. Three rows or more get the ring and hold their space open, and one or two get a short wave. */
  function sectionLoader(el, o) {
    el = $(el); o = o || {};
    var b = S.bin(el, 'sectionLoader', true), rows = o.rows == null ? 3 : o.rows, label = o.label || 'Loading', t, old = el.style.minHeight;
    el.classList.add('tx-secload'); el.setAttribute('role', 'status'); el.setAttribute('aria-busy', 'true');
    el.style.minHeight = Math.min(320, rows * 64) + 'px';
    el.innerHTML = '<span class="tx-sr"></span>'; el.firstChild.textContent = label;
    t = setTimeout(function () {
      el.innerHTML = (rows > 2 ? '<canvas aria-hidden="true"></canvas>' : '<span class="tx-dotwave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>') + '<span class="tx-ptc__label"></span>';
      el.lastChild.textContent = label; if (rows > 2) b.add(ring(el.firstChild));
    }, o.wait == null ? 300 : o.wait);
    b.add(function () { clearTimeout(t); el.classList.remove('tx-secload'); el.removeAttribute('role'); el.removeAttribute('aria-busy'); el.style.minHeight = old; el.textContent = ''; });
    return { destroy: b.destroy, done: b.destroy };
  }

  /* start() when a page change begins and stop() when the new page is ready. A page that opens within 180ms
     never shows the ring, and once it shows it stays for 360ms, so it never flickers. Taps still pass through. */
  function pageLoader(o) {
    o = o || {};
    var host = o.within ? $(o.within) : document.body, wait = o.wait == null ? 180 : o.wait, stay = o.stay == null ? 360 : o.stay;
    var box, stopRing, shown = 0, t;
    function drop() { clearTimeout(t); if (stopRing) stopRing(); if (box) box.remove(); box = stopRing = null; shown = 0; }
    function show() {
      box = document.createElement('div'); box.className = 'tx-ptc-page' + (o.within ? ' tx-ptc-page--in' : '');
      box.innerHTML = o.icon ? '<span></span>' : '<canvas aria-hidden="true"></canvas>'; host.appendChild(box);
      shown = performance.now(); stopRing = o.icon ? turns(box.firstChild, o.icon) : ring(box.firstChild); say(o.label || 'Opening the page');
    }
    return {
      start: function () { clearTimeout(t); if (box) { box.classList.remove('is-leaving'); return; } t = setTimeout(show, wait); },
      stop: function () {
        clearTimeout(t); if (!box) return;
        t = setTimeout(function () { if (box) box.classList.add('is-leaving'); t = setTimeout(drop, 240); }, Math.max(0, stay - (performance.now() - shown)));
      },
      destroy: drop
    };
  }

  /* ---------- the finish ---------- */
  var DOTS = 620, LANDED = 0.78;
  function finish(host, o) {
    host = $(host); o = o || {};
    var near = o.cover ? $(o.cover) : host.closest('.tx-dlg__panel, [data-finish], .tx-card, .tx-next');
    function surface() {
      if (!near) return { left: 0, top: 0, width: innerWidth, height: innerHeight, radius: '0px' };
      var r = near.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, radius: getComputedStyle(near).borderTopLeftRadius };
    }
    var stage = document.createElement('div'); stage.className = 'tx-finish'; stage.setAttribute('aria-hidden', 'true');
    stage.innerHTML = '<canvas></canvas><div class="tx-finish__mark"><svg viewBox="0 0 24 24"><path d="M5.5 12.6l4.3 4.3L18.5 8"/></svg></div><p class="tx-finish__words"></p>';
    var canvas = stage.children[0], mark = stage.children[1], words = stage.children[2]; words.textContent = o.label || 'Done';
    var themed = host.closest('[data-theme]'); if (themed) stage.dataset.theme = themed.dataset.theme;
    document.body.appendChild(stage);
    /* The top layer keeps it above an open dialog. */
    if (stage.showPopover) { stage.setAttribute('popover', 'manual'); try { stage.showPopover(); } catch (e) { /* The z-index covers it. */ } }

    var box = surface(), bar = host.getBoundingClientRect(), w = box.width, h = box.height;
    function place() { if (host.isConnected) box = surface(); stage.style.transform = 'translate(' + box.left + 'px,' + box.top + 'px)'; }
    stage.style.width = w + 'px'; stage.style.height = h + 'px'; stage.style.borderRadius = box.radius; place();
    var ratio = Math.min(window.devicePixelRatio || 1, w * h > 700000 ? 1.5 : 2), ctx = canvas.getContext('2d');
    canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
    var R = Math.max(34, Math.min(92, Math.min(w, h) * 0.2)), gap = R * Math.sqrt(Math.PI / DOTS), cx = w / 2, cy = h / 2 - Math.min(30, h * 0.08);
    mark.style.left = words.style.left = cx + 'px'; mark.style.top = cy + 'px'; mark.style.width = mark.style.height = R * 1.16 + 'px';
    words.style.top = cy + R + Math.min(26, h * 0.07) + 'px';

    /* It opens out of the slider itself. */
    var fl = bar.left - box.left, ft = bar.top - box.top;
    var closed = 'inset(' + ft + 'px ' + (w - fl - bar.width) + 'px ' + (h - ft - bar.height) + 'px ' + fl + 'px round 16px)', open = 'inset(0px 0px 0px 0px round ' + box.radius + ')';
    stage.animate([{ clipPath: closed }, { clipPath: open }], { duration: 460, easing: EASE });

    var red = rgb(stage, '--accent', [235, 0, 40]), ink = rgb(stage, '--ink', [245, 245, 242]), dots = [];
    for (var i = 0; i < DOTS; i++) {
      var ur = Math.sqrt((i + 0.5) / DOTS), ua = i * GOLDEN, x = fl + rand(4, bar.width - 4), light = Math.random() < 0.16;
      dots.push({
        x: x, y: ft + rand(4, bar.height - 4), vx: rand(-40, 40), vy: rand(-60, 20), turn: rand(2.4, 2.9),
        /* The bar curls up into the ring: its middle stays at the foot and its two ends meet at the top. */
        angle: Math.PI / 2 - ((x - fl) / bar.width - 0.5) * TAU + rand(-0.08, 0.08),
        orbit: R * (Math.random() < 0.8 ? rand(1.02, 1.2) : rand(1.2, 1.75)), wobble: rand(0, TAU),
        tx: Math.cos(ua) * ur * R, ty: Math.sin(ua) * ur * R, far: ur, size: rand(0.7, light ? 1.7 : 2), end: gap * (1.02 - 0.72 * ramp(0.66, 1, ur)),
        wait: ur * 0.2 + rand(0, 0.05), from: light ? ink : red
      });
    }
    var mode = 'circle', since = 0, all = 0, last = performance.now(), id = 0, over = false, landed = null;
    function land() { if (landed) landed(); landed = null; }
    function remove() {
      if (over) return; over = true; cancelAnimationFrame(id);
      try { if (stage.matches(':popover-open')) stage.hidePopover(); } catch (e) { /* Already hidden. */ }
      stage.remove(); land();
    }
    function draw(now) {
      if (over) return;
      var dt = Math.min((now - last) / 1000, 1 / 30); last = now; since += dt; all += dt;
      if (mode === 'circle' && !host.isConnected) { remove(); return; }
      place();
      if (ctx) {
        ctx.setTransform(ratio, 0, 0, ratio, 0, 0); ctx.clearRect(0, 0, w, h);
        /* One soft ripple runs through the disc as the check lands. */
        var wave = mode === 'gather' ? (since - LANDED + 0.12) / 0.5 : -1;
        dots.forEach(function (d) {
          var gx, gy, k, c, size = d.size, mix = 0;
          if (mode === 'gather' && since > d.wait) {
            var push = wave > 0 && wave < 1.4 ? 1 + 0.13 * Math.exp(-Math.pow((d.far - wave * 1.3) / 0.22, 2)) : 1;
            gx = cx + d.tx * push; gy = cy + d.ty * push; k = 190; c = 24; mix = ramp(0, 0.36, since - d.wait); size += (d.end - size) * mix;
          } else if (mode === 'back') {
            gx = fl + bar.width / 2 + d.tx / R * bar.width * 0.46; gy = ft + bar.height / 2 + d.ty / R * bar.height * 0.4; k = 170; c = 22;
          } else {
            d.angle += d.turn * ramp(0.1, 0.6, all) * dt;
            var r = d.orbit + Math.sin(all * 3 + d.wobble) * R * 0.05;
            gx = cx + Math.cos(d.angle) * r; gy = cy + Math.sin(d.angle) * r; k = 40 + 90 * ramp(0, 0.4, all); c = 10 + 9 * ramp(0, 0.4, all);
          }
          d.vx += (-k * (d.x - gx) - c * d.vx) * dt; d.vy += (-k * (d.y - gy) - c * d.vy) * dt; d.x += d.vx * dt; d.y += d.vy * dt;
          ctx.fillStyle = 'rgb(' + d.from.map(function (v, j) { return Math.round(v + (red[j] - v) * mix); }).join(',') + ')';
          ctx.beginPath(); ctx.arc(d.x, d.y, Math.max(0.1, size), 0, TAU); ctx.fill();
        });
      }
      if (mode === 'gather' && since > LANDED - 0.22) stage.dataset.check = '';
      if (mode === 'gather' && since > LANDED) land();
      id = requestAnimationFrame(mode === 'gather' && since > LANDED + 1 ? follow : draw);
    }
    function follow() { if (over) return; place(); id = requestAnimationFrame(follow); }
    id = requestAnimationFrame(draw);
    function away(frames, ms) { stage.animate(frames, { duration: ms, easing: EASE, fill: 'forwards' }); setTimeout(remove, ms); }
    return {
      /* The work is saved: settle into the circle. Resolves once the check has landed. */
      gather: function () {
        return new Promise(function (ok) {
          if (over) { ok(); return; }
          mode = 'gather'; since = 0; landed = ok;
          /* A tab in the background receives no frames, so never wait on them alone. */
          setTimeout(function () { stage.dataset.check = ''; land(); }, 1500);
        });
      },
      /* The work was not saved: run back into the slider. */
      back: function () { mode = 'back'; since = 0; away([{ clipPath: open, opacity: 1 }, { clipPath: closed, opacity: 1, offset: 0.8 }, { clipPath: closed, opacity: 0 }], 420); },
      leave: function () { away([{ opacity: 1 }, { opacity: 0 }], 260); },
      destroy: remove
    };
  }

  /* ---------- slide to confirm ---------- */
  var ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
  function slide(el, o) {
    el = $(el); o = o || {};
    var b = S.bin(el, 'slide', true), action = o.action || 'confirm', done = o.doneLabel || 'Done', phase = 'idle', x = 0, drag = null, swallow = false, arm = 0, stop = null, stage = null, dead = false;
    el.classList.add('tx-slide'); el.setAttribute('type', 'button');
    el.innerHTML = '<span class="tx-slide__fill" aria-hidden="true"></span><span class="tx-slide__label" aria-hidden="true"></span><span class="tx-slide__knob" aria-hidden="true">' + ARROW + '</span><span class="tx-slide__saving" aria-hidden="true">Saving</span><span class="tx-slide__done" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 12.75l4.5 4.5L19 7.5"/></svg><span></span></span>';
    el.querySelector('.tx-slide__done > span').textContent = done;
    function put(v) { x = v; el.style.setProperty('--slide', String(clamp(v))); }
    function to(v) { if (stop) stop(); stop = S.spring(x, v, put, { k: 420, c: 34 }); }
    function go(p) {
      phase = p; el.dataset.phase = p;
      el.querySelector('.tx-slide__label').textContent = (p === 'armed' ? 'Tap again to ' : 'Slide to ') + action;
      el.setAttribute('aria-label', p === 'pending' ? 'Saving' : p === 'success' ? done : (p === 'armed' ? 'Tap again to ' : 'Slide to ') + action);
      var busy = p === 'pending' || p === 'success';
      if (busy) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled');
      if (p === 'pending') el.setAttribute('aria-busy', 'true'); else el.removeAttribute('aria-busy');
    }
    function busy() { return el.disabled || phase === 'pending' || phase === 'success'; }
    function reset() { clearTimeout(arm); drag = null; go('idle'); to(0); }
    function confirm() {
      if (busy()) return;
      clearTimeout(arm); drag = null; to(1); go('pending');
      var calm = S.reduced(), t0 = performance.now(), work;
      if (!calm && navigator.vibrate) { try { navigator.vibrate(12); } catch (e) { /* Not every phone has it. */ } }
      stage = calm ? null : finish(el, { label: done, cover: o.cover });
      function back() { if (stage) stage.back(); stage = null; if (!dead) reset(); }
      try { work = Promise.resolve(o.onConfirm ? o.onConfirm() : undefined); } catch (e) { work = Promise.reject(e); }
      work.then(function (ok) {
        if (ok === false) { back(); return; }
        /* The particles need a moment to be seen, even when the server answers at once. */
        return new Promise(function (r) { setTimeout(r, calm ? 0 : Math.max(0, 760 - (performance.now() - t0))); })
          .then(function () { return stage && stage.gather(); })
          .then(function () { if (dead) return; go('success'); say(done); return new Promise(function (r) { setTimeout(r, 760); }); })
          .then(function () { if (dead) return; if (o.onDone) o.onDone(); if (stage) stage.leave(); stage = null; });
      }, function (e) { back(); if (o.onError) o.onError(e); });
    }
    b.on(el, 'click', function () {
      if (swallow) { swallow = false; return; }
      if (busy()) return;
      if (phase === 'armed') { confirm(); return; }
      go('armed'); say('Press again to ' + action + '.');
      if (!S.reduced()) { put(0.12); to(0); }
      clearTimeout(arm); arm = setTimeout(function () { if (phase === 'armed') go('idle'); }, 4000);
    });
    b.on(el, 'pointerdown', function (e) { swallow = false; if (busy() || e.button !== 0) return; drag = { id: e.pointerId, start: e.clientX, from: x, moved: false }; });
    b.on(el, 'pointermove', function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      var dx = e.clientX - drag.start;
      if (!drag.moved) { if (Math.abs(dx) < 6) return; drag.moved = true; el.setPointerCapture(e.pointerId); if (stop) stop(); if (phase === 'armed') go('idle'); }
      put(clamp(drag.from + dx / Math.max(1, el.clientWidth - 64)));
    });
    b.on(el, 'pointerup', function (e) {
      if (!drag || drag.id !== e.pointerId) return; var moved = drag.moved; drag = null; if (!moved) return;
      /* The browser sends a click after a drag, and that one is not a tap. */
      swallow = true; setTimeout(function () { swallow = false; }, 60);
      if (x >= 0.82) confirm(); else to(0);
    });
    b.on(el, 'pointercancel', function () { if (drag) { drag = null; to(0); } });
    b.add(function () { dead = true; clearTimeout(arm); if (stop) stop(); if (stage) stage.destroy(); ['tx-slide'].forEach(function (c) { el.classList.remove(c); }); ['aria-label', 'aria-disabled', 'aria-busy', 'data-phase'].forEach(function (a) { el.removeAttribute(a); }); el.style.removeProperty('--slide'); });
    go('idle'); put(0);
    return { reset: reset, confirm: confirm, destroy: b.destroy };
  }

  Object.assign(S, { particles: particles, pageLoader: pageLoader, sectionLoader: sectionLoader, dotShape: dotShape, finish: finish, slide: slide });
})();
