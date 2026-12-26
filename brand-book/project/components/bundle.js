/* TEDxAteneodeManilaU Stage: behaviour and motion. One classic script, no dependencies.
   Everything is on window.TEDxStage, and stage.d.ts lists every helper with its options.
   Every helper respects prefers-reduced-motion: things land where they end, nothing loops.
   Every helper that keeps running can be undone: call destroy() on what it returns, or TEDxStage.destroy(root)
   to undo everything inside an element, for example when a React component unmounts. */
(function () {
  /* The stage pictures sit in a folder named stage, next to this script. */
  var ME = document.currentScript && document.currentScript.src, ASSETS = ME ? new URL('stage/', ME).href : 'stage/';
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

  /* reveal(root): elements with data-tx-reveal="rise|focus|wipe|curtain|spot" get .is-in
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

  /* stageLight(container, {haze, swing, dim, breathe, rig, pool, follow}) builds the light
     inside a .tx-stage container, pauses it off screen, and keeps the pool's swing reach in step. */
  function stageLight(host, o) {
    host = $(host); o = o || {};
    var b = bin(host, 'stageLight'), moving = o.swing || o.follow;
    var L = document.createElement('div');
    L.className = 'tx-light' + (o.dim ? ' tx-light--dim' : '') + (o.breathe ? ' tx-light--breathe' : '') + (o.strike ? ' tx-light--strike' : '');
    if (o.scene) L.dataset.scene = o.scene;
    L.setAttribute('aria-hidden', 'true');
    L.innerHTML = '<div class="tx-light__off"></div><div class="tx-light__lit"></div>' + (o.veil ? '<div class="tx-light__veil"></div>' : '');
    host.insertBefore(L, host.firstChild);
    var seen = true, raf = 0, wake = null;
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (e) {
      seen = e[e.length - 1].isIntersecting; L.classList.toggle('is-paused', !seen); if (seen && wake) wake();
    }) : null;
    if (io) io.observe(L);
    /* The moving lamp is thirteen rendered pictures, from stage right to stage left, and the canvas mixes the two nearest. */
    if (moving && !reduced()) {
      var N = 13, img = new Image(), cv = document.createElement('canvas'), g = cv.getContext('2d'), at = 6, to = 6, t0 = performance.now(), last = t0;
      cv.width = 960; cv.height = 540; img.src = ASSETS + 'beams.webp';
      var draw = function () {
        var i = Math.min(N - 2, Math.floor(at)), f = at - i;
        g.globalAlpha = 1; g.drawImage(img, 0, i * 540, 960, 540, 0, 0, 960, 540);
        g.globalAlpha = f; g.drawImage(img, 0, (i + 1) * 540, 960, 540, 0, 0, 960, 540);
      };
      var frame = function (now) {
        raf = 0; var dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (o.swing) at = 6 + 5.2 * Math.sin((now - t0) / 2100); else at += (to - at) * (1 - Math.exp(-dt * 5));
        draw();
        if (seen && !document.hidden && (o.swing || Math.abs(to - at) > 0.004)) raf = requestAnimationFrame(frame);
      };
      wake = function () { if (!raf && img.complete && img.naturalWidth) { last = performance.now(); raf = requestAnimationFrame(frame); } };
      img.onload = function () { draw(); L.insertBefore(cv, L.querySelector('.tx-light__veil')); wake(); };
      if (o.follow) b.on(host, 'pointermove', function (ev) { var r = host.getBoundingClientRect(); to = Math.max(0, Math.min(12, ((ev.clientX - r.left) / r.width) * 12)); wake(); });
      b.on(document, 'visibilitychange', wake);
    }
    b.add(function () { cancelAnimationFrame(raf); wake = null; if (io) io.disconnect(); L.remove(); });
    return { el: L, destroy: b.destroy,
      strike: function () { L.classList.remove('tx-light--strike'); void L.offsetWidth; L.classList.add('tx-light--strike'); } };
  }

  /* boot(host, {mode: 'full'|'short', logo}) plays the title sequence: shutter bars part,
     the light strikes, the logo focuses and wipes on, the bloom breathes behind the x. */
  function boot(host, o) {
    host = $(host); o = o || {};
    var b = bin(host, 'boot', true);
    host.classList.add('tx-boot'); if (o.mode === 'short') host.classList.add('tx-boot--short');
    host.innerHTML = '<span class="tx-boot__stage"></span>' +
      '<span class="tx-boot__bar tx-boot__bar--top"></span><span class="tx-boot__bar tx-boot__bar--bottom"></span>' +
      '<span class="tx-boot__mark" role="img" aria-label="TEDxAteneodeManilaU, x = independently organized TED event"><img alt="" width="2087" height="322" src="' + (o.logo || '/_blob/abc10a5df8b03ed8197d6ffad0e1e175') + '"><span class="tx-boot__glint"></span></span>';
    var img = host.querySelector('img');
    function go() { host.classList.remove('is-on'); void host.offsetWidth; host.classList.add('is-on'); }
    (img.decode ? img.decode().catch(function () {}) : Promise.resolve()).then(go);
    b.on(document, 'visibilitychange', function () { host.classList.toggle('is-paused', document.hidden); });
    return { replay: go, destroy: b.destroy };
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

  /* celebrate(fromEl, {count}): red, white and grey confetti from an element. Skipped under reduced motion. */
  function celebrate(from, o) {
    o = o || {}; if (reduced()) return;
    var light = document.documentElement.getAttribute('data-theme') === 'light';
    var pal = light ? ['#eb0028', '#eb0028', '#eb0028', '#111111', '#5f605c', '#b8b9b4'] : ['#eb0028', '#eb0028', '#eb0028', '#ffffff', '#d8dad3', '#8a8b86'];
    var c = document.createElement('canvas'); c.className = 'tx-confetti'; document.body.appendChild(c);
    var dpr = Math.min(2, window.devicePixelRatio || 1), W = innerWidth, H = innerHeight; c.width = W * dpr; c.height = H * dpr;
    var ctx = c.getContext('2d'); ctx.scale(dpr, dpr);
    var r = (from ? $(from).getBoundingClientRect() : { left: W / 2, top: H / 2, width: 0, height: 0 }), ox = r.left + r.width / 2, oy = r.top + r.height / 2;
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

  window.TEDxStage = { version: '{{VERSION}}', reduced: reduced, onReduced: onReduced, reveal: reveal, words: words, stageLight: stageLight, boot: boot,
    countdown: countdown, rollDigits: rollDigits, tabs: tabs, accordion: accordion, morph: morph, nudge: nudge, celebrate: celebrate, drawArt: drawArt, spring: spring,
    timeLeft: timeLeft, destroy: destroy, bin: bin, entry: entry };
})();
