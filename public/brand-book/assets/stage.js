/* TEDxAteneodeManilaU Stage: motion helpers. One classic script, no dependencies.
   window.TEDxStage = { reduced, onReduced, reveal, words, stageLight, boot,
   countdown, rollDigits, tabs, accordion, morph, nudge, toast, celebrate, drawArt, spring }
   Every helper respects prefers-reduced-motion: things land where they end, nothing loops. */
(function () {
  var LOGO = document.currentScript && document.currentScript.src ? new URL('tedx-logo-on-dark.png', document.currentScript.src).href : 'tedx-logo-on-dark.png';
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false, addEventListener: function () {} };
  function reduced() { return !!mq.matches; }
  function onReduced(fn) { if (mq.addEventListener) mq.addEventListener('change', function () { fn(mq.matches); }); }
  function $(sel, root) { return typeof sel === 'string' ? (root || document).querySelector(sel) : sel; }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* reveal(root): elements with data-tx-reveal="rise|focus|wipe|curtain|spot" get .is-in
     when 15% visible. Set style="--i:N" for a stagger. once=false replays on re-entry. */
  function reveal(root, opts) {
    opts = opts || {};
    var els = $$('[data-tx-reveal], .tx-words', root);
    if (reduced() || !('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('is-in'); }); return function () {}; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); if (opts.once !== false) io.unobserve(en.target); }
        else if (opts.once === false) en.target.classList.remove('is-in');
      });
    }, { threshold: opts.threshold || 0.15, rootMargin: opts.rootMargin || '0px 0px -5% 0px' });
    els.forEach(function (e) { io.observe(e); });
    return function () { io.disconnect(); };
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
    var L = document.createElement('div');
    L.className = 'tx-light' + (o.swing ? ' tx-light--swing' : '') + (o.dim ? ' tx-light--dim' : '') + (o.breathe ? ' tx-light--breathe' : '') + (o.follow ? ' tx-light--follow' : '');
    L.setAttribute('aria-hidden', 'true');
    var html = '<div class="tx-light__carpet"></div>' + (o.pool === false ? '' : '<div class="tx-light__pool"></div>') + '<div class="tx-light__beam"></div><div class="tx-light__haze">';
    var seed = 7; function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    for (var i = 0; i < (o.haze == null ? 8 : o.haze); i++) {
      html += '<i style="left:' + (40 + rnd() * 20).toFixed(1) + '%;top:' + (18 + rnd() * 62).toFixed(1) + '%;--s:' + (2 + rnd() * 2.5).toFixed(1) + 'px;--d:' + (11 + rnd() * 9).toFixed(1) + 's;--dl:' + (-rnd() * 18).toFixed(1) + 's;--dx:' + (rnd() * 24 - 12).toFixed(1) + 'px;--o:' + (0.25 + rnd() * 0.35).toFixed(2) + '"></i>';
    }
    html += '</div><div class="tx-light__vig"></div>' + (o.rig ? '<div class="tx-light__rig"></div><div class="tx-light__lamp"></div>' : '');
    L.innerHTML = html; host.insertBefore(L, host.firstChild);
    function fit() { L.style.setProperty('--reach', (Math.tan(17 * Math.PI / 180) * L.offsetHeight * 0.86).toFixed(1) + 'px'); }
    fit();
    var ro = 'ResizeObserver' in window ? new ResizeObserver(fit) : null; if (ro) ro.observe(L);
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (e) { L.classList.toggle('is-paused', !e.some(function (x) { return x.isIntersecting; })); }) : null;
    if (io) io.observe(L);
    var move = null;
    if (o.follow) {
      move = function (ev) {
        if (reduced()) return;
        var r = host.getBoundingClientRect();
        var x = Math.max(15, Math.min(85, ((ev.clientX - r.left) / r.width) * 100));
        L.style.setProperty('--x', x.toFixed(1) + '%');
      };
      host.addEventListener('pointermove', move);
    }
    return { el: L, destroy: function () { if (ro) ro.disconnect(); if (io) io.disconnect(); if (move) host.removeEventListener('pointermove', move); L.remove(); } };
  }

  /* boot(host, {mode: 'full'|'short', logo}) plays the title sequence: shutter bars part,
     the light strikes, the logo focuses and wipes on, the bloom breathes behind the x. */
  function boot(host, o) {
    host = $(host); o = o || {};
    host.classList.add('tx-boot'); if (o.mode === 'short') host.classList.add('tx-boot--short');
    host.innerHTML = '<span class="tx-boot__beam"></span><span class="tx-boot__pool"></span><span class="tx-boot__vig"></span>' +
      '<span class="tx-boot__bar tx-boot__bar--top"></span><span class="tx-boot__bar tx-boot__bar--bottom"></span>' +
      '<span class="tx-boot__mark" role="img" aria-label="TEDxAteneodeManilaU, x = independently organized TED event"><span class="tx-boot__bloom"></span><img alt="" width="2087" height="322" src="' + (o.logo || LOGO) + '"><span class="tx-boot__glint"></span></span>';
    var img = host.querySelector('img');
    function go() { host.classList.remove('is-on'); void host.offsetWidth; host.classList.add('is-on'); }
    (img.decode ? img.decode().catch(function () {}) : Promise.resolve()).then(go);
    document.addEventListener('visibilitychange', function () { host.classList.toggle('is-paused', document.hidden); });
    return { replay: go };
  }

  /* countdown(el, iso): fills [data-d],[data-h],[data-m],[data-s] (plain text or rolling digits). */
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
    el.setAttribute('aria-label', s);
    var cols = el.querySelectorAll('.tx-dg > span');
    for (var j = 0; j < s.length; j++) cols[j].style.transform = 'translateY(-' + s[j] + 'em)';
  }
  function countdown(root, iso, o) {
    root = $(root); o = o || {};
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
    }
    tick(); timer = setInterval(function () { if (!document.hidden) tick(); }, 1000);
    return { stop: function () { clearInterval(timer); } };
  }

  /* tabs(root): segmented tabs with a sliding pill, or underline tabs. Arrow/Home/End keys. */
  function tabs(root, onChange) {
    root = $(root); var list = $$('[role="tab"]', root), pill = root.querySelector('.tx-tabs__pill'), placed = false;
    function select(t, focus) {
      list.forEach(function (x) { var on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1;
        var p = x.getAttribute('aria-controls') && document.getElementById(x.getAttribute('aria-controls')); if (p) { p.hidden = !on; if (on) { p.classList.remove('tx-panel'); void p.offsetWidth; p.classList.add('tx-panel'); } } });
      if (pill) { if (!placed) pill.style.transition = 'none'; pill.style.width = t.offsetWidth + 'px'; pill.style.transform = 'translateX(' + t.offsetLeft + 'px)'; if (!placed) { void pill.offsetWidth; pill.style.transition = ''; placed = true; } }
      if (focus) t.focus(); if (onChange) onChange(t);
    }
    list.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var k = e.key, n = k === 'ArrowRight' ? i + 1 : k === 'ArrowLeft' ? i - 1 : k === 'Home' ? 0 : k === 'End' ? list.length - 1 : null;
        if (n === null) return; e.preventDefault(); select(list[(n + list.length) % list.length], true);
      });
    });
    select(list.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0] || list[0]);
    window.addEventListener('resize', function () { var cur = list.filter(function (t) { return t.getAttribute('aria-selected') === 'true'; })[0]; if (cur && pill) { pill.style.width = cur.offsetWidth + 'px'; pill.style.transform = 'translateX(' + cur.offsetLeft + 'px)'; } });
  }

  /* accordion(root, {single}): toggles aria-expanded; closed bodies are inert. */
  function accordion(root, o) {
    root = $(root); o = o || {};
    var btns = $$('.tx-acc__btn', root);
    function set(b, open) { b.setAttribute('aria-expanded', open); var body = b.nextElementSibling; if (body) { if (open) body.removeAttribute('inert'); else body.setAttribute('inert', ''); } }
    btns.forEach(function (b) {
      set(b, b.getAttribute('aria-expanded') === 'true');
      b.addEventListener('click', function () { var open = b.getAttribute('aria-expanded') !== 'true'; if (o.single && open) btns.forEach(function (x) { if (x !== b) set(x, false); }); set(b, open); });
    });
  }

  /* morph(button, promise, {doneLabel, hold}): pending collapses the pill to a circle with a
     spinner; success springs back out to a green "tick + label"; failure nudges. */
  function morph(btn, work, o) {
    btn = $(btn); o = o || {};
    if (!btn.querySelector('.tx-btn__label')) {
      btn.innerHTML = '<span class="tx-btn__label">' + btn.innerHTML + '</span><span class="tx-btn__spin" aria-hidden="true"><i></i></span><span class="tx-btn__done" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg><span></span></span>';
    }
    var w = btn.offsetWidth, h = btn.offsetHeight;
    btn.style.width = w + 'px'; void btn.offsetWidth;
    btn.dataset.state = 'pending'; btn.setAttribute('aria-busy', 'true'); btn.disabled = true;
    if (!btn.classList.contains('tx-btn--block')) btn.style.width = h + 'px';
    return Promise.resolve(work).then(function () {
      var done = btn.querySelector('.tx-btn__done span'); done.textContent = o.doneLabel || 'Done';
      btn.style.width = ''; var natural = Math.max(w, done.offsetWidth + 64);
      btn.style.width = natural + 'px'; btn.dataset.state = 'done'; btn.removeAttribute('aria-busy');
      var live = document.getElementById('tx-live') || (function () { var d = document.createElement('div'); d.id = 'tx-live'; d.className = 'tx-sr'; d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); return d; })();
      live.textContent = o.doneLabel || 'Done';
      return new Promise(function (r) { setTimeout(function () { btn.style.width = w + 'px'; delete btn.dataset.state; btn.disabled = false; setTimeout(function () { btn.style.width = ''; }, 500); r(); }, o.hold || 1400); });
    }, function (err) {
      btn.style.width = w + 'px'; btn.dataset.state = 'error'; btn.removeAttribute('aria-busy'); btn.disabled = false;
      setTimeout(function () { delete btn.dataset.state; btn.style.width = ''; }, 260); throw err;
    });
  }
  function nudge(el) { el = $(el); el.classList.remove('tx-nudge'); void el.offsetWidth; el.classList.add('tx-nudge'); }

  /* toast(message, {action, onAction, ms}) */
  function toast(msg, o) {
    o = o || {};
    var host = document.querySelector('.tx-toaster') || (function () { var d = document.createElement('div'); d.className = 'tx-toaster'; d.setAttribute('role', 'status'); d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); return d; })();
    var t = document.createElement('div'); t.className = 'tx-toast';
    t.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.6"/></svg><span class="tx-toast__msg"></span>' + (o.action ? '<button class="tx-toast__act" type="button"></button>' : '');
    t.querySelector('.tx-toast__msg').textContent = msg;
    if (o.action) { var a = t.querySelector('.tx-toast__act'); a.textContent = o.action; a.onclick = function () { if (o.onAction) o.onAction(); close(); }; }
    host.appendChild(t);
    function close() { t.dataset.leaving = ''; setTimeout(function () { t.remove(); }, 200); }
    setTimeout(close, o.ms || 4000);
    return close;
  }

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
    svg = $(svg); if (reduced() || !('IntersectionObserver' in window)) { svg.classList.remove('is-pre'); return; }
    svg.classList.add('is-pre');
    var done = false, io = new IntersectionObserver(function (e) { if (e[0].isIntersecting && !done) { done = true; requestAnimationFrame(function () { svg.classList.remove('is-pre'); }); io.disconnect(); } }, { threshold: 0.35 });
    io.observe(svg); setTimeout(function () { if (!done) { svg.classList.remove('is-pre'); io.disconnect(); } }, 1200);
    return { replay: function () { svg.classList.add('is-pre'); void svg.getBoundingClientRect(); requestAnimationFrame(function () { requestAnimationFrame(function () { svg.classList.remove('is-pre'); }); }); } };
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

  window.TEDxStage = { reduced: reduced, onReduced: onReduced, reveal: reveal, words: words, stageLight: stageLight, boot: boot,
    countdown: countdown, rollDigits: rollDigits, tabs: tabs, accordion: accordion, morph: morph, nudge: nudge, toast: toast, celebrate: celebrate, drawArt: drawArt, spring: spring };
})();

/* reserve(form, work, opts): the whole ending of a registration.
   The submit button works while `work` (a promise) is pending. When it resolves with
   { name, email, seat, reference }, the form gives way to the confirmation. When it
   rejects, the form comes back exactly as it was, with a message.
   opts: { when, where, start (ISO), title, more: { label, href }, preview }
   Resolves with { panel, replay(), reset() }.
   calendarFile({ title, start, where, note }) downloads an .ics file. */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function calendarFile(o) {
    function stamp(d) { return new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, ''); }
    function safe(t) { return String(t || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'); }
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TEDxAteneodeManilaU//Registration//EN', 'BEGIN:VEVENT',
      'UID:' + stamp(o.start) + '-' + Math.random().toString(36).slice(2) + '@tedxateneodemanilau', 'DTSTAMP:' + stamp(Date.now()), 'DTSTART:' + stamp(o.start),
      'SUMMARY:' + safe(o.title), 'LOCATION:' + safe(o.where), 'DESCRIPTION:' + safe(o.note), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var a = el('a'), url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.href = url; a.download = 'tedxateneodemanilau.ics'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function build(d, o) {
    var p = el('section', 'tx-stage tx-final'), box = el('div', 'tx-final__in');
    var tick = el('span', 'tx-final__tick'); tick.setAttribute('aria-hidden', 'true');
    tick.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    var first = (d.name || '').trim().split(/\s+/)[0];
    var h = el('h2', '', 'Your seat is reserved' + (first ? ', ' + first : '')); h.tabIndex = -1;
    var msg = el('p', 'tx-final__msg', d.email ? 'Your ticket and QR code have been sent to ' + d.email + '. Please present the code at registration.' : 'Your ticket and QR code have been sent by email.');
    var tk = el('div', 'tx-final__ticket'), t = el('div', 'tx-ticket'), m = el('div', 'tx-ticket__main'), stub = el('div', 'tx-ticket__stub');
    [['tx-cap', d.reference ? 'Reference ' + d.reference : 'Admit one'], ['tx-ticket__name', d.name], ['tx-ticket__when', o.when], ['tx-ticket__where', o.where]].forEach(function (r, i) {
      if (!r[1]) return; var x = el('span', r[0], r[1]); x.style.setProperty('--i', i); m.appendChild(x);
    });
    var st = el('span'); st.appendChild(el('small', '', d.seat ? 'SEAT' : 'ADMIT')); st.appendChild(el('b', '', d.seat || 'ONE')); stub.appendChild(st);
    var glint = el('span', 'tx-final__glint'); glint.setAttribute('aria-hidden', 'true');
    t.append(m, stub, glint); tk.appendChild(t);
    var acts = el('div', 'tx-final__acts');
    if (o.start) {
      var cal = el('button', 'tx-btn tx-btn--inverse', 'Add to calendar'); cal.type = 'button';
      cal.onclick = function () { calendarFile({ title: o.title || 'TEDxAteneodeManilaU', start: o.start, where: o.where, note: d.reference ? 'Registration reference: ' + d.reference : '' }); };
      acts.appendChild(cal);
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
        var light = S.stageLight(p, { haze: 10 });
        if (!S.reduced() && p.animate) p.animate([{ height: h0 + 'px', opacity: 0 }, { opacity: 1, offset: 0.35 }, { height: p.offsetHeight + 'px', opacity: 1 }], { duration: 800, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
        function play() {
          timers.forEach(clearTimeout); p.classList.remove('is-on'); void p.offsetWidth; p.classList.add('is-on');
          timers = [setTimeout(function () { S.celebrate(b.ticket, { count: 110, spread: 80 }); }, 1780)];
        }
        play();
        b.heading.focus({ preventScroll: true });
        if (!o.preview) setTimeout(function () { p.scrollIntoView({ block: 'center', behavior: S.reduced() ? 'auto' : 'smooth' }); }, 60);
        return {
          panel: p, replay: play,
          reset: function () { timers.forEach(clearTimeout); if (light && light.destroy) light.destroy(); p.remove(); form.style.display = display; }
        };
      });
    }, function (err) {
      S.toaster.error(o.failMessage || 'Your registration could not be sent. Your answers are still here, so please check your connection and try again.');
      throw err;
    });
  }
  Object.assign(S, { reserve: reserve, calendarFile: calendarFile });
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
    var input = wrap.querySelector('.tx-tf__input'), box = wrap.querySelector('.tx-tf__box');
    var clear = wrap.querySelector('.tx-tf__clear'), show = wrap.querySelector('.tx-tf__show');
    var hint = wrap.querySelector('.tx-hint'), touched = false;
    if (hint) { if (!hint.id) hint.id = id('hint'); wrap.setAttribute('data-hint-id', hint.id); input.setAttribute('aria-describedby', hint.id); }
    if (!input.placeholder) input.placeholder = ' ';
    var name = (wrap.querySelector('.tx-tf__label') || {}).textContent || 'field';
    if (clear) clear.setAttribute('aria-label', 'Clear ' + name.toLowerCase());
    function check() {
      var v = input.value.trim(), msg = '';
      if (o.validate) msg = o.validate(v) || '';
      else if (!v && (o.required || input.required)) msg = o.emptyMessage || 'Please complete this field to continue your registration.';
      else if (v && input.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) msg = 'Please enter a complete email address, such as name@example.com.';
      return msg;
    }
    function sync() {
      var has = input.value.length > 0;
      wrap.classList.toggle('is-float', has || wrap.hasAttribute('data-float'));
      if (clear) clear.hidden = !has;
      if (input.type === 'email' || wrap.hasAttribute('data-tick')) {
        var good = has && !check();
        if (good !== wrap.hasAttribute('data-valid')) { if (good) { wrap.setAttribute('data-valid', ''); live('The email address is valid.'); } else wrap.removeAttribute('data-valid'); }
      }
      if (touched) setError(wrap, input, check(), false);
    }
    input.addEventListener('input', sync);
    wrap.addEventListener('focusout', function (e) {
      if (e.relatedTarget && wrap.contains(e.relatedTarget)) return;
      if (!input.value && !touched && !(o.required || input.required)) return;
      setTimeout(function () {
        if (wrap.contains(document.activeElement)) return;
        touched = true; var msg = check(); var had = wrap.hasAttribute('data-invalid');
        setError(wrap, input, msg, !!msg && !had);
      }, 0);
    });
    if (clear) clear.addEventListener('click', function () { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); });
    if (show) {
      show.setAttribute('aria-pressed', 'false');
      show.addEventListener('click', function () {
        var on = input.type === 'password'; input.type = on ? 'text' : 'password';
        show.setAttribute('aria-pressed', on); show.textContent = on ? 'Hide' : 'Show'; input.focus();
      });
    }
    if (box) box.addEventListener('pointerdown', function (e) { if (e.target === box) { e.preventDefault(); input.focus(); } });
    sync();
    return { input: input, validate: function () { touched = true; var m = check(); setError(wrap, input, m, !!m); return !m; }, reset: function () { touched = false; input.value = ''; sync(); setError(wrap, input, '', false); } };
  }

  /* counter(textarea, {max}): a live "n of max" count that turns amber near the limit,
     nudges when you go over, and grows the textarea with its content. */
  function counter(ta, o) {
    ta = $(ta); o = o || {};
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
      if (band !== lastBand) { sr.textContent = band === 3 ? 'You are ' + Math.abs(left) + ' letters over the limit.' : band ? left + ' letters left.' : ''; lastBand = band; }
      if (left < 0 && !wasOver) S.nudge(c);
      wasOver = left < 0;
      grow();
    }
    ta.addEventListener('input', upd); window.addEventListener('resize', grow);
    upd();
    return { over: function () { return ta.value.length > max; } };
  }

  /* phone(input): formats a Philippine mobile number as "917 123 4567" while you type. */
  function phone(input, o) {
    input = $(input); o = o || {};
    input.setAttribute('inputmode', 'numeric'); input.setAttribute('autocomplete', 'tel-national');
    function fmt(d) { return d.length > 6 ? d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6) : d.length > 3 ? d.slice(0, 3) + ' ' + d.slice(3) : d; }
    input.addEventListener('input', function () {
      var pos = input.selectionStart || 0, before = input.value.slice(0, pos).replace(/\D/g, '').length;
      var d = input.value.replace(/\D/g, '');
      if (d.indexOf('63') === 0 && d.length > 10) d = d.slice(2);
      if (d.charAt(0) === '0') d = d.slice(1);
      d = d.slice(0, 10);
      var out = fmt(d); input.value = out;
      var i = 0, seen = 0; while (i < out.length && seen < before) { if (/\d/.test(out[i])) seen++; i++; }
      try { input.setSelectionRange(i, i); } catch (e) {}
    });
    return {
      digits: function () { return input.value.replace(/\D/g, ''); },
      check: function (v) { var d = (v == null ? input.value : v).replace(/\D/g, ''); if (!d) return 'Please enter your mobile number, which is used only on the event day.'; return /^9\d{9}$/.test(d) ? '' : 'Please enter all 10 digits after +63, such as 917 123 4567.'; }
    };
  }

  /* segmented(fieldset): radios drawn as a segmented control with a sliding pill. */
  function segmented(root) {
    root = $(root); var pill = root.querySelector('.tx-seg__pill'), placed = false;
    if (!pill) { pill = document.createElement('span'); pill.className = 'tx-seg__pill'; pill.setAttribute('aria-hidden', 'true'); root.insertBefore(pill, root.firstChild); }
    function place() {
      var on = root.querySelector('input:checked'); if (!on) { pill.style.opacity = '0'; return; }
      var l = on.closest('label'); pill.style.opacity = '1';
      if (!placed) pill.style.transition = 'none';
      pill.style.width = l.offsetWidth + 'px'; pill.style.transform = 'translateX(' + l.offsetLeft + 'px)';
      if (!placed) { void pill.offsetWidth; pill.style.transition = ''; placed = true; }
    }
    root.addEventListener('change', place); window.addEventListener('resize', place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { placed = false; place(); });
    place();
  }

  /* stepper(el, {min, max, value, onChange}): minus, a spinbutton value with rolling digits, plus. */
  function stepper(el, o) {
    el = $(el); o = o || {};
    var min = o.min == null ? 0 : o.min, max = o.max == null ? 9 : o.max;
    var val = el.querySelector('.tx-step__val'), minus = el.querySelector('[data-step="-1"]'), plus = el.querySelector('[data-step="1"]');
    var v = o.value == null ? +(val.getAttribute('aria-valuenow') || min) : o.value;
    val.setAttribute('role', 'spinbutton'); val.tabIndex = 0;
    val.setAttribute('aria-valuemin', min); val.setAttribute('aria-valuemax', max);
    var out = document.createElement('span'); val.textContent = ''; val.appendChild(out);
    function set(n, from) {
      if (n < min || n > max) { S.nudge(val); live(n < min ? 'The smallest number is ' + min + '.' : 'The largest number is ' + max + '.'); return; }
      v = n; S.rollDigits(out, v, 1); out.removeAttribute('aria-label');
      val.setAttribute('aria-valuenow', v); val.setAttribute('aria-valuetext', o.text ? o.text(v) : String(v));
      minus.setAttribute('aria-disabled', v <= min); plus.setAttribute('aria-disabled', v >= max);
      if (from && o.onChange) o.onChange(v);
    }
    minus.addEventListener('click', function () { set(v - 1, true); });
    plus.addEventListener('click', function () { set(v + 1, true); });
    val.addEventListener('keydown', function (e) {
      var k = e.key, n = k === 'ArrowUp' || k === 'ArrowRight' ? v + 1 : k === 'ArrowDown' || k === 'ArrowLeft' ? v - 1 : k === 'Home' ? min : k === 'End' ? max : null;
      if (n === null) return; e.preventDefault(); if (n !== v) set(n, true); else S.nudge(val);
    });
    set(v, false);
    return { get: function () { return v; }, set: function (n) { set(n, true); } };
  }

  /* slider(el, {format(value)}): one or two native range inputs, a filled track and a value
     bubble that follows the thumb on a spring. Two inputs make a range with a minimum gap. */
  function slider(el, o) {
    el = $(el); o = o || {};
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
      inp.addEventListener('input', function () {
        if (dual) {
          var lo = ins[0], hi = ins[1];
          if (+lo.value > +hi.value - gap) { if (idx === 0) lo.value = +hi.value - gap; else hi.value = +lo.value + gap; }
          ins.forEach(function (x) { x.style.zIndex = x === inp ? 2 : 1; });
        }
        upd();
      });
      inp.addEventListener('pointerdown', function () { el.classList.add('is-drag'); });
      inp.addEventListener('focus', function () { if (dual) ins.forEach(function (x) { x.style.zIndex = x === inp ? 2 : 1; }); });
    });
    window.addEventListener('pointerup', function () { el.classList.remove('is-drag'); });
    window.addEventListener('resize', function () { first = true; upd(); });
    upd();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { first = true; upd(); });
    return { update: upd };
  }

  /* rating(el, {labels, onChange}): five native radios drawn as stars. Arrow keys move,
     hover previews, and the chosen stars fill on a spring with a short label. */
  function rating(el, o) {
    el = $(el); o = o || {};
    var labels = o.labels || ['Not for me', 'It was fine', 'Good', 'Really good', 'Loved it'];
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
      inp.addEventListener('change', function () { if (!inp.checked) return; cur = i + 1; paint(cur, true); sayIt(cur); if (o.onChange) o.onChange(cur, labels[i]); });
      s.addEventListener('pointerenter', function (e) { if (e.pointerType !== 'mouse') return; el.classList.add('is-preview'); stars.forEach(function (x, j) { x.classList.toggle('is-hover', j <= i); }); sayIt(i + 1); });
    });
    var row = el.querySelector('.tx-rate__stars');
    row.addEventListener('pointerleave', function () { el.classList.remove('is-preview'); stars.forEach(function (x) { x.classList.remove('is-hover'); }); sayIt(cur); });
    var pre = el.querySelector('input:checked'); if (pre) { cur = stars.indexOf(pre.closest('.tx-rate__star')) + 1; paint(cur, false); sayIt(cur); }
    return { get: function () { return cur; } };
  }

  /* otp(el, {length, onComplete(code) -> boolean | Promise<boolean>, errorMessage}):
     one digit per box, auto-advance, paste fills every box, Backspace moves back.
     Right: the boxes fold into a green "Verified" pill. Wrong: an amber shake and a sentence. */
  function otp(el, o) {
    el = $(el); o = o || {};
    var n = o.length || 6, wrap = el.querySelector('.tx-otp__boxes');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'tx-otp__boxes'; el.insertBefore(wrap, el.firstChild); }
    wrap.setAttribute('role', 'group'); if (!wrap.getAttribute('aria-label')) wrap.setAttribute('aria-label', 'Verification code, ' + n + ' digits');
    wrap.innerHTML = '';
    var boxes = [];
    for (var i = 0; i < n; i++) {
      var b = document.createElement('input'); b.className = 'tx-otp__box'; b.type = 'text'; b.inputMode = 'numeric'; b.maxLength = n; b.style.setProperty('--i', i);
      b.setAttribute('autocomplete', i === 0 ? 'one-time-code' : 'off'); b.setAttribute('aria-label', 'Digit ' + (i + 1) + ' of ' + n); b.setAttribute('pattern', '[0-9]*');
      wrap.appendChild(b); boxes.push(b);
    }
    var done = el.querySelector('.tx-otp__done');
    if (!done) { done = document.createElement('div'); done.className = 'tx-otp__done'; done.setAttribute('aria-hidden', 'true'); done.innerHTML = ICON_TICK.replace('pathLength="18"', 'pathLength="22"') + '<span>Verified</span>'; wrap.appendChild(done); }
    var msg = el.querySelector('.tx-otp__msg');
    function code() { return boxes.map(function (b) { return b.value; }).join(''); }
    function fill(from, digits) {
      for (var j = 0; j < digits.length && from + j < n; j++) { boxes[from + j].value = digits[j]; boxes[from + j].classList.add('is-set'); }
      var next = Math.min(n - 1, from + digits.length); boxes[next].focus(); boxes[next].select();
      if (code().length === n) submit();
    }
    function clearErr() { if (el.getAttribute('data-state') === 'error') { el.removeAttribute('data-state'); if (msg) msg.hidden = true; boxes.forEach(function (b) { b.removeAttribute('aria-invalid'); }); } }
    function submit() {
      var c = code(); el.setAttribute('data-state', 'busy'); boxes.forEach(function (b) { b.readOnly = true; });
      Promise.resolve(o.onComplete ? o.onComplete(c) : true).then(function (ok) {
        boxes.forEach(function (b) { b.readOnly = false; });
        if (ok) {
          var r = wrap.getBoundingClientRect(), mid = r.left + r.width / 2;
          boxes.forEach(function (b) { var br = b.getBoundingClientRect(); b.style.setProperty('--dx', (mid - (br.left + br.width / 2)) + 'px'); b.tabIndex = -1; b.blur(); });
          el.setAttribute('data-state', 'ok'); live('Your email is verified.');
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
      b.addEventListener('input', function () {
        clearErr();
        var d = b.value.replace(/\D/g, '');
        if (!d) { b.value = ''; b.classList.remove('is-set'); return; }
        if (d.length > 1) { b.value = ''; fill(idx, d.slice(0, n - idx)); return; }
        b.value = d; b.classList.add('is-set');
        if (idx < n - 1) { boxes[idx + 1].focus(); boxes[idx + 1].select(); }
        if (code().length === n) submit();
      });
      b.addEventListener('paste', function (e) {
        var t = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '');
        if (!t) return; e.preventDefault(); clearErr(); fill(t.length >= n ? 0 : idx, t.slice(0, n));
      });
      b.addEventListener('keydown', function (e) {
        if (e.key === 'Backspace' && !b.value && idx > 0) { e.preventDefault(); var p = boxes[idx - 1]; p.value = ''; p.classList.remove('is-set'); p.focus(); }
        else if (e.key === 'ArrowLeft' && idx > 0) { e.preventDefault(); boxes[idx - 1].focus(); boxes[idx - 1].select(); }
        else if (e.key === 'ArrowRight' && idx < n - 1) { e.preventDefault(); boxes[idx + 1].focus(); boxes[idx + 1].select(); }
      });
      b.addEventListener('focus', function () { b.select(); });
    });
    return {
      reset: function () { el.removeAttribute('data-state'); if (msg) msg.hidden = true; boxes.forEach(function (b) { b.value = ''; b.tabIndex = 0; b.classList.remove('is-set'); b.removeAttribute('aria-invalid'); }); boxes[0].focus(); },
      code: code
    };
  }

  /* resend(button, {seconds, onSend}): "Send a new code" that waits before it can be used again. */
  function resend(btn, o) {
    btn = $(btn); o = o || {};
    var secs = o.seconds || 30, label = btn.textContent, timer = null;
    function tick(left) {
      if (left <= 0) { btn.setAttribute('aria-disabled', 'false'); btn.textContent = label; return; }
      btn.setAttribute('aria-disabled', 'true'); btn.textContent = label + ' in ' + left + 's';
      timer = setTimeout(function () { tick(left - 1); }, 1000);
    }
    btn.addEventListener('click', function () {
      if (btn.getAttribute('aria-disabled') === 'true') return;
      if (o.onSend) o.onSend(); live('A new code has been sent. You may request another in ' + secs + ' seconds.');
      clearTimeout(timer); tick(secs);
    });
    if (o.start) tick(secs);
    return { stop: function () { clearTimeout(timer); tick(0); } };
  }

  /* fileDrop(el, {accept: ['image/jpeg', ...], maxBytes, onFiles(files)}): a drop zone that lifts
     on drag, lists each file with a thumbnail and a simulated progress bar, and explains
     wrong types or large files in amber. */
  function size(b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace(/\.0$/, '') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  function fileDrop(el, o) {
    el = $(el); o = o || {};
    var zone = el.querySelector('.tx-drop'), input = zone.querySelector('input[type="file"]'), list = el.querySelector('.tx-files');
    var accept = o.accept || ['image/jpeg', 'image/png', 'image/webp'], max = o.maxBytes || 5 * 1048576, depth = 0;
    if (!list) { list = document.createElement('ul'); list.className = 'tx-files'; el.appendChild(list); }
    list.setAttribute('aria-live', 'polite');
    input.setAttribute('accept', accept.join(','));
    var errWrap = el;
    function showErr(m) {
      var old = errWrap.querySelector(':scope > .tx-err'); if (old) old.remove();
      if (!m) return;
      var p = document.createElement('p'); p.className = 'tx-err'; p.setAttribute('role', 'alert'); p.innerHTML = ICON_ALERT + '<span></span>'; p.querySelector('span').textContent = m;
      zone.insertAdjacentElement('afterend', p); S.shake(zone);
    }
    function kind(f) { var ext = (f.name.split('.').pop() || '').toUpperCase(); return ext && ext.length <= 4 ? ext : 'file'; }
    function row(f) {
      var li = document.createElement('li'); li.className = 'tx-file';
      var isImg = /^image\//.test(f.type);
      li.innerHTML = '<span class="tx-file__thumb" aria-hidden="true">' + (isImg ? '' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>') + '</span>' +
        '<span class="tx-file__main"><span class="tx-file__name"></span><span class="tx-file__meta"><span class="tx-file__size"></span><span class="tx-file__state">Uploading</span></span><span class="tx-file__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i></i></span></span>' +
        '<button class="tx-file__x" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
      li.querySelector('.tx-file__name').textContent = f.name;
      li.querySelector('.tx-file__size').textContent = size(f.size);
      li.querySelector('.tx-file__bar').setAttribute('aria-label', 'Uploading ' + f.name);
      var x = li.querySelector('.tx-file__x'); x.setAttribute('aria-label', 'Remove ' + f.name);
      var url = null;
      if (isImg && window.URL && URL.createObjectURL) { url = URL.createObjectURL(f); li.querySelector('.tx-file__thumb').style.backgroundImage = 'url("' + url + '")'; }
      var p = 0, bar = li.querySelector('.tx-file__bar'), t = setInterval(function () {
        p = Math.min(100, p + 8 + Math.random() * 22); bar.querySelector('i').style.setProperty('--v', p / 100); bar.setAttribute('aria-valuenow', Math.round(p));
        if (p >= 100) { clearInterval(t); li.classList.add('is-done'); var st = li.querySelector('.tx-file__state'); st.innerHTML = ICON_TICK.replace('stroke-width="2.4"', 'stroke-width="2.6"') + 'Uploaded'; live(f.name + ' is uploaded.'); }
      }, 260);
      x.addEventListener('click', function () {
        clearInterval(t); var next = li.nextElementSibling || li.previousElementSibling;
        li.classList.add('is-leaving'); live(f.name + ' removed.');
        setTimeout(function () { li.remove(); if (url) URL.revokeObjectURL(url); }, S.reduced() ? 0 : 180);
        var nb = next && next.querySelector('.tx-file__x'); (nb || input).focus();
      });
      return li;
    }
    function take(files) {
      files = Array.prototype.slice.call(files || []); if (!files.length) return;
      var good = [], bad = '';
      files.forEach(function (f) {
        if (accept.indexOf(f.type) < 0) bad = bad || ('That file is a ' + kind(f) + ', but we need a photo in JPG, PNG or WebP, so please choose another one.');
        else if (f.size > max) bad = bad || ('That photo is ' + size(f.size) + ', so please choose one under ' + size(max) + '.');
        else good.push(f);
      });
      showErr(bad);
      good.forEach(function (f) { list.appendChild(row(f)); });
      if (good.length && o.onFiles) o.onFiles(good);
    }
    input.addEventListener('change', function () { take(input.files); input.value = ''; });
    zone.addEventListener('dragenter', function (e) { e.preventDefault(); depth++; zone.classList.add('is-over'); });
    zone.addEventListener('dragover', function (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; });
    zone.addEventListener('dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) zone.classList.remove('is-over'); });
    zone.addEventListener('drop', function (e) { e.preventDefault(); depth = 0; zone.classList.remove('is-over'); take(e.dataTransfer && e.dataTransfer.files); });
    return { add: take };
  }

  /* magnetic(btn, {strength, radius}): the button drifts toward a nearby pointer and springs home. */
  function magnetic(btn, o) {
    btn = $(btn); o = o || {};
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
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerleave', function () { if (near) home(); });
    return { destroy: function () { document.removeEventListener('pointermove', move); put(0, 0); } };
  }

  /* hold(btn, {ms, onConfirm, hint}): press and hold to confirm. A fill sweeps across while held;
     letting go early springs it back. Space and Enter work the same way. */
  function hold(btn, o) {
    btn = $(btn); o = o || {};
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
    btn.addEventListener('pointerdown', start);
    btn.addEventListener('pointerup', end); btn.addEventListener('pointercancel', end); btn.addEventListener('lostpointercapture', end);
    btn.addEventListener('keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } else if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); });
    btn.addEventListener('keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') end(); });
    btn.addEventListener('blur', end);
    btn.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    return { reset: function () { btn.classList.remove('is-done', 'is-holding'); } };
  }

  /* copyButton(btn, text, {doneLabel, ms}): copies, swaps the icon to a tick and the label to
     "Copied", then returns. Markup: .tx-swap (two svgs) and .tx-swap-label (two spans). */
  function copyButton(btn, text, o) {
    btn = $(btn); o = o || {};
    var back = null, lab = btn.querySelector('.tx-swap-label');
    if (lab && o.doneLabel) lab.lastElementChild.textContent = o.doneLabel;
    btn.addEventListener('click', function () {
      var val = typeof text === 'function' ? text() : text;
      var p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(val) : Promise.reject();
      p.catch(function () { var ta = document.createElement('textarea'); ta.value = val; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); });
      btn.classList.add('is-swapped'); live('The link has been copied.');
      clearTimeout(back); back = setTimeout(function () { btn.classList.remove('is-swapped'); }, o.ms || 1800);
    });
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
    if ('IntersectionObserver' in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(el);
    if (!S.reduced()) timer = setTimeout(next, ms);
    return { stop: function () { clearTimeout(timer); }, replay: function () { clearTimeout(timer); steps = 0; if (!S.reduced()) timer = setTimeout(next, 300); } };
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

  Object.assign(S, { field: field, counter: counter, phone: phone, segmented: segmented, stepper: stepper, slider: slider, rating: rating,
    otp: otp, resend: resend, fileDrop: fileDrop, magnetic: magnetic, hold: hold, copyButton: copyButton, burst: burst,
    scramble: scramble, wordRoll: wordRoll, odometer: odometer });
})();

/* loader(el, {label, short}): builds the loading logo inside el and starts it.
   Returns { replay(), done() }. done() crossfades the loader out while the lockup
   eases toward the viewer, then removes it, as the Core Workspace does when data arrives. */
(function () {
  var S = window.TEDxStage;
  /* The logo file sits next to stage.js (see Get started), so resolve it from this script's own URL. */
  var me = document.currentScript && document.currentScript.src;
  var LOGO_SRC = me ? new URL('tedx-logo-on-dark.png', me).href : 'tedx-logo-on-dark.png';
  function loader(el, o) {
    el = typeof el === 'string' ? document.querySelector(el) : el; o = o || {};
    if (!el.querySelector('.tx-loader__mark')) {
      var logo = el.querySelector('.tx-logo');
      el.innerHTML = '<span class="tx-loader__mark" aria-hidden="true"><span class="tx-loader__bloom"></span><span class="tx-loader__glint"></span></span>' +
        (o.label === false ? '' : '<p class="tx-loader__label"></p>');
      var mark = el.querySelector('.tx-loader__mark');
      if (logo) mark.insertBefore(logo, mark.querySelector('.tx-loader__glint'));
      else { var img = new Image(); img.src = LOGO_SRC; img.alt = ''; img.width = 2087; img.height = 322; img.draggable = false; mark.insertBefore(img, mark.querySelector('.tx-loader__glint')); }
      var lab = el.querySelector('.tx-loader__label'); if (lab) lab.textContent = o.label || 'Loading';
    }
    el.classList.add('tx-loader'); if (o.short) el.classList.add('tx-loader--short');
    el.setAttribute('role', 'status'); el.setAttribute('aria-label', o.label || 'Loading');
    function replay() { el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on'); }
    function done() {
      el.dataset.leaving = ''; el.removeAttribute('role');
      if (S.reduced() || !el.animate) { el.remove(); return Promise.resolve(); }
      var mark = el.querySelector('.tx-loader__mark');
      if (mark) mark.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }], { duration: 420, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
      var a = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' });
      return a.finished.then(function () { el.remove(); });
    }
    var img0 = el.querySelector('img');
    if (img0 && img0.decode) img0.decode().then(replay, replay); else replay();
    return { replay: replay, done: done };
  }
  S.loader = loader;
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
  /* The old one-line toast now goes through the same stack, so the two never overlap. */
  var oldToast = S.toast;
  function toast(msg, o) {
    o = o || {};
    if (!document.body) return oldToast(msg, o);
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
    el.addEventListener('cancel', function (e) { e.preventDefault(); close('cancel'); });
    el.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); close('cancel'); return; }
      if (e.key !== 'Tab') return;
      var f = focusables(panel); if (!f.length) { e.preventDefault(); return; }
      var a = document.activeElement, i = f.indexOf(a);
      if (e.shiftKey && (i <= 0)) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1 || i === -1)) { e.preventDefault(); f[0].focus(); }
    });
    var downOnScrim = false;
    el.addEventListener('pointerdown', function (e) { downOnScrim = e.target === el; });
    el.addEventListener('click', function (e) {
      var c = e.target.closest('[data-close]'); if (c && el.contains(c)) { close(c.getAttribute('data-close') || c.value || ''); return; }
      if (e.target === el && downOnScrim && !alert) close('scrim');
    });
    el.addEventListener('submit', function (e) { if (e.target.getAttribute('method') === 'dialog') { e.preventDefault(); close(e.submitter ? e.submitter.value : ''); } });
    var grab = kind === 'sheet' && el.querySelector('.tx-dlg__grab');
    if (grab) {
      var y0 = 0, dy = 0, id = null, t0 = 0;
      grab.addEventListener('pointerdown', function (e) { id = e.pointerId; y0 = e.clientY; t0 = performance.now(); dy = 0; grab.setPointerCapture(id); el.setAttribute('data-dragging', ''); });
      grab.addEventListener('pointermove', function (e) { if (e.pointerId !== id) return; dy = Math.max(0, e.clientY - y0); el.style.setProperty('--drag', (reduced() ? 0 : dy) + 'px'); });
      var up = function (e) { if (e.pointerId !== id) return; id = null; el.removeAttribute('data-dragging'); var v = dy / Math.max(1, performance.now() - t0); if (dy > 110 || v > 0.6) close('drag'); else el.style.setProperty('--drag', '0px'); };
      grab.addEventListener('pointerup', up); grab.addEventListener('pointercancel', up);
    }
    api = { el: el, open: open, close: close, toggle: function (from) { return el.open && !el.hasAttribute('data-closing') ? close() : open(from); }, isOpen: function () { return el.open && !el.hasAttribute('data-closing'); } };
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
    fl.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } });
    api.fl = fl; api.show = show; api.close = close; api.reposition = reposition;
    return api;
  }

  /* popover(trigger, panel, {placement}) returns {open, close, toggle} */
  function popover(trigger, panel, o) {
    trigger = $(trigger); panel = $(panel); o = o || {};
    if (!panel.id) panel.id = 'tx-pop-' + Math.random().toString(36).slice(2, 8);
    if (!panel.getAttribute('role')) panel.setAttribute('role', 'dialog');
    trigger.setAttribute('aria-expanded', 'false'); trigger.setAttribute('aria-controls', panel.id); trigger.setAttribute('aria-haspopup', 'dialog');
    var f = floating(trigger, panel, { placement: o.placement || 'bottom-start', onOpen: function () {
      var first = focusables(panel)[0]; if (!first) { panel.tabIndex = -1; first = panel; } first.focus({ preventScroll: true });
    } });
    trigger.addEventListener('click', function () { f.open ? f.close() : f.show(); });
    panel.addEventListener('focusout', function (e) { if (f.open && e.relatedTarget && !panel.contains(e.relatedTarget) && e.relatedTarget !== trigger) f.close(false); });
    $$('[data-close]', panel).forEach(function (b) { b.addEventListener('click', function () { f.close(); }); });
    return { open: function () { f.show(); }, close: function () { f.close(); }, toggle: function () { f.open ? f.close() : f.show(); }, reposition: f.reposition };
  }

  /* menu(trigger, menuEl, {onSelect, placement}) with roving focus, arrows, Home/End and type-ahead */
  function menu(trigger, m, o) {
    trigger = $(trigger); m = $(m); o = o || {};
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
    var f = floating(trigger, m, { placement: o.placement || 'bottom-start', onOpen: function (which) {
      hlPlaced = false; var list = items();
      if (which === 'last') focusItem(list[list.length - 1]); else if (which === 'first') focusItem(list[0]); else { m.tabIndex = -1; m.focus({ preventScroll: true }); hl.classList.remove('is-on'); }
    } });
    function select(it) { var v = it.getAttribute('data-value') || it.textContent.trim(); f.close(true); if (o.onSelect) o.onSelect(v, it); }
    trigger.addEventListener('click', function (e) { f.open ? f.close() : f.show(e.detail === 0 ? 'first' : null); });
    trigger.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); if (!f.open) f.show(e.key === 'ArrowUp' ? 'last' : 'first'); }
    });
    m.addEventListener('keydown', function (e) {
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
    m.addEventListener('pointermove', function (e) { var it = e.target.closest('[role="menuitem"]'); if (it && it !== document.activeElement && m.contains(it)) focusItem(it); });
    m.addEventListener('click', function (e) { var it = e.target.closest('[role="menuitem"]'); if (it && m.contains(it)) select(it); });
    return { open: function () { f.show('first'); }, close: function () { f.close(); } };
  }

  /* tooltip(root): every [data-tip] inside root gets one shared tooltip that morphs between them */
  function tooltip(root, o) {
    root = $(root) || document; o = o || {};
    var tip = document.createElement('div'); tip.className = 'tx-tip'; tip.setAttribute('role', 'tooltip');
    tip.id = 'tx-tip-' + Math.random().toString(36).slice(2, 8);
    tip.innerHTML = '<span class="tx-tip__txt"></span>'; document.body.appendChild(tip);
    var txt = tip.firstChild, cur = null, showT = null, hideT = null, lastHide = 0, shown = false, delay = o.delay == null ? 450 : o.delay;
    function measure(text) { var ow = tip.style.width; tip.style.width = 'auto'; txt.textContent = text; var w = tip.offsetWidth, h = tip.offsetHeight; tip.style.width = ow; return { w: w, h: h }; }
    function describe(el, on) {
      var label = el.getAttribute('aria-label');
      if (label && label !== el.getAttribute('data-tip')) { if (on) el.setAttribute('aria-describedby', tip.id); else el.removeAttribute('aria-describedby'); }
    }
    function show(el) {
      clearTimeout(hideT); clearTimeout(showT);
      var text = el.getAttribute('data-tip'); if (!el.getAttribute('aria-label')) el.setAttribute('aria-label', text);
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
    root.addEventListener('pointerdown', function (e) { touch = e.pointerType !== 'mouse'; if (e.target.closest && e.target.closest('[data-tip]')) hide(true); }, true);
    root.addEventListener('pointerover', function (e) { if (e.pointerType !== 'mouse') return; var el = e.target.closest && e.target.closest('[data-tip]'); if (el && root.contains(el)) want(el); });
    root.addEventListener('pointerout', function (e) { if (e.pointerType !== 'mouse') return; var el = e.target.closest && e.target.closest('[data-tip]'); if (el && (!e.relatedTarget || !el.contains(e.relatedTarget))) hide(); });
    root.addEventListener('focusin', function (e) { var el = e.target.closest && e.target.closest('[data-tip]'); if (el && !touch && el.matches(':focus-visible')) want(el); });
    root.addEventListener('focusout', function (e) { var el = e.target.closest && e.target.closest('[data-tip]'); if (el) hide(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && shown) hide(true); });
    window.addEventListener('scroll', function () { if (shown) hide(true); }, true);
    return { el: tip, hide: function () { hide(true); } };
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
    var api = { el: el, set: set };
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
    var api = { el: el, go: go, next: function () { return go(cur + 1); }, back: function () { return go(cur - 1); }, index: function () { return cur; } };
    var start = items.map(function (li) { return li.getAttribute('aria-current') === 'step'; }).indexOf(true);
    go(start < 0 ? 0 : start);
    return api;
  }

  Object.assign(S, { toaster: toaster, toast: toast, dialog: dialog, sheet: sheet, popover: popover, tooltip: tooltip, menu: menu, place: place, progress: progress, steps: steps });
})();

/* TEDxAteneodeManilaU Stage: pickers. Date, date range, time slots, time field,
   select, combobox and tag input. Adds to window.TEDxStage:
   datePicker(field, {min, max, value, onChange, inline, month, placeholder, note})
   dateRangePicker(field, {onChange, min})
   timeSlots(el, {onChange})
   timeField(el, {step, onChange})
   select(el, {onChange})
   combobox(el, {options, onChange, noun})
   tags(el, {options, max, onChange}) */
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
    var n = nights(s, e);
    return a + ' to ' + e.getDate() + ' ' + MONTHS[e.getMonth()] + ' ' + e.getFullYear() + ', ' + n + (n === 1 ? ' night' : ' nights');
  }

  /* ── Shared: polite live region ──────────────────────────────────── */
  var liveEl, liveT;
  function live(msg) {
    if (!liveEl) { liveEl = document.createElement('div'); liveEl.className = 'tx-sr'; liveEl.id = 'tx-pk-live'; liveEl.setAttribute('aria-live', 'polite'); document.body.appendChild(liveEl); }
    clearTimeout(liveT); liveEl.textContent = ''; liveT = setTimeout(function () { liveEl.textContent = msg; }, 80);
  }

  /* ── Shared: popover. Opens under its anchor, flips up when there is no room,
     becomes a bottom sheet under 480px when it has .tx-pk-pop--sheet. ─────── */
  var scrimEl, sheetMQ = window.matchMedia ? window.matchMedia('(max-width: 479.98px)') : { matches: false };
  function scrim() {
    if (!scrimEl) { scrimEl = document.createElement('div'); scrimEl.className = 'tx-pk-scrim'; scrimEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(scrimEl); }
    return scrimEl;
  }
  function Pop(wrap, pop, o) {
    o = o || {}; var open = false, t = null;
    function isSheet() { return pop.classList.contains('tx-pk-pop--sheet') && sheetMQ.matches; }
    function place() {
      pop.removeAttribute('data-side'); pop.removeAttribute('data-align');
      if (isSheet()) return;
      var r = pop.getBoundingClientRect(), a = wrap.getBoundingClientRect(), vh = window.innerHeight, vw = document.documentElement.clientWidth;
      var lst = pop.querySelector('.tx-pk-list'); if (lst) { lst.style.maxHeight = ''; r = pop.getBoundingClientRect(); }
      var below = vh - a.bottom - 14, above = a.top - 14, top = r.height > below && above > below;
      if (top) pop.setAttribute('data-side', 'top');
      if (lst && r.height > (top ? above : below)) lst.style.maxHeight = Math.max(132, lst.offsetHeight - (r.height - (top ? above : below))) + 'px';
      if (r.right > vw - 6) pop.setAttribute('data-align', 'end');
    }
    function onDown(e) { if (!wrap.contains(e.target) && !pop.contains(e.target)) close(false); }
    function focusables() { return $$('button:not([disabled]), [tabindex="0"], input:not([disabled])', pop).filter(function (x) { return x.tabIndex >= 0 && x.offsetParent !== null; }); }
    pop.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); return; }
      if (e.key === 'Tab' && o.trap) {
        var f = focusables(); if (!f.length) return;
        var i = f.indexOf(document.activeElement);
        if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
      }
    });
    function show() {
      if (open) return; open = true; clearTimeout(t);
      pop.hidden = false; place(); void pop.offsetWidth; pop.classList.add('is-open');
      if (isSheet()) { var sc = scrim(); sc.classList.remove('is-leaving'); sc.classList.add('is-on'); }
      if (o.trigger) o.trigger.setAttribute('aria-expanded', 'true');
      wrap.classList.add('is-open');
      document.addEventListener('pointerdown', onDown, true);
      if (o.onOpen) o.onOpen();
    }
    function close(focus) {
      if (!open) return; open = false;
      pop.classList.remove('is-open'); wrap.classList.remove('is-open');
      if (scrimEl && scrimEl.classList.contains('is-on')) { scrimEl.classList.remove('is-on'); scrimEl.classList.add('is-leaving'); setTimeout(function () { scrimEl.classList.remove('is-leaving'); }, 280); }
      if (o.trigger) o.trigger.setAttribute('aria-expanded', 'false');
      document.removeEventListener('pointerdown', onDown, true);
      t = setTimeout(function () { if (!open) pop.hidden = true; }, 300);
      if (focus && (o.focusBack || o.trigger)) (o.focusBack || o.trigger).focus();
      if (o.onClose) o.onClose();
    }
    return { show: show, close: close, isOpen: function () { return open; }, place: place };
  }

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
      b.addEventListener('click', function () { var dir = +b.getAttribute('data-nav'); go(addMonths(st.view, dir), dir); });
    });
    wrapM.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.tx-pk-day'); if (!b) return;
      var d = parse(b.getAttribute('data-date'));
      if (b.getAttribute('aria-disabled') === 'true') { nudge(b); return; }
      st.focus = d;
      if (b.parentNode.classList.contains('is-out')) { go(som(d), cmp(d, st.view) < 0 ? -1 : 1); }
      rove(); pick(d);
      var nb = btnFor(d); if (nb && document.activeElement !== nb) nb.focus();
    });
    wrapM.addEventListener('keydown', function (e) {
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
      wrapM.addEventListener('pointerover', function (e) {
        var b = e.target.closest && e.target.closest('.tx-pk-day');
        if (!b || !st.start || st.end || b.getAttribute('aria-disabled') === 'true') return;
        var d = parse(b.getAttribute('data-date')); if (same(d, st.hover)) return;
        st.hover = d; paint();
      });
      wrapM.addEventListener('pointerleave', function () { if (st.hover) { st.hover = null; paint(); } });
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
    var labelId = labelFor(field, o), value = parse(o.value), cal;
    if (o.inline) {
      field.classList.add('tx-pk-inline');
      field.setAttribute('role', 'group'); if (labelId) field.setAttribute('aria-labelledby', labelId);
      field.innerHTML = '<div class="tx-pk-cal-host"></div><div class="tx-pk-foot"><p class="tx-pk-foot__msg" aria-live="polite"></p><button type="button" class="tx-btn tx-btn--quiet tx-btn--sm" data-today>Today</button></div>';
      var msg = field.querySelector('.tx-pk-foot__msg');
      var say = function () { msg.innerHTML = value ? 'Selected date: <b>' + fmt(value) + '</b>.' : 'Please select a date.'; };
      cal = Calendar(field.querySelector('.tx-pk-cal-host'), { value: value, min: o.min, max: o.max, month: o.month, onPick: function (d) { value = d; say(); if (o.onChange) o.onChange(d, fmt(d)); } });
      var tbInline = field.querySelector('[data-today]'); tbInline.disabled = !cal.todayAllowed();
      tbInline.addEventListener('click', function () { cal.goToday(); });
      say();
      return { get value() { return value; }, set: function (d) { value = parse(d); cal.setValue(value); say(); } };
    }
    var bid = nid('b'), vid = nid('v'), pid = nid('p'), ph = o.placeholder || 'Choose a date';
    field.classList.add('tx-pk-anchor');
    field.innerHTML = '<button type="button" class="tx-pk-trigger" id="' + bid + '" aria-haspopup="dialog" aria-expanded="false" aria-controls="' + pid + '" aria-labelledby="' + (labelId ? labelId + ' ' : '') + vid + '">' + ICON.cal +
      '<span class="tx-pk-trigger__val is-empty" id="' + vid + '">' + esc(ph) + '</span>' + ICON.chev + '</button>' +
      '<div class="tx-pk-pop tx-pk-pop--sheet tx-pk-pop--cal" id="' + pid + '" role="dialog" aria-label="' + esc(o.dialogLabel || 'Choose a date') + '" hidden><div class="tx-pk-grab" aria-hidden="true"></div><div class="tx-pk-cal-host"></div>' +
      '<div class="tx-pk-foot">' + (o.note ? '<p class="tx-pk-foot__msg">' + esc(o.note) + '</p>' : '<span></span>') + '<button type="button" class="tx-btn tx-btn--quiet tx-btn--sm" data-today>Today</button></div></div>';
    var btn = field.querySelector('.tx-pk-trigger'), val = field.querySelector('.tx-pk-trigger__val'), pop = field.querySelector('.tx-pk-pop');
    var P = Pop(field, pop, { trigger: btn, trap: true, onOpen: function () { cal.setValue(value); cal.focus(); } });
    function setVal(d, anim) {
      value = d; val.textContent = d ? fmt(d) : ph; val.classList.toggle('is-empty', !d);
      if (anim) replay(val, 'is-new');
    }
    cal = Calendar(field.querySelector('.tx-pk-cal-host'), {
      value: value, min: o.min, max: o.max, month: o.month,
      onPick: function (d) { setVal(d, true); if (o.onChange) o.onChange(d, fmt(d)); setTimeout(function () { P.close(true); }, reduced() ? 0 : 180); }
    });
    var tb = pop.querySelector('[data-today]'); tb.disabled = !cal.todayAllowed();
    tb.addEventListener('click', function () { cal.goToday(); });
    btn.addEventListener('click', function () { if (P.isOpen()) P.close(true); else P.show(); });
    if (labelId && document.getElementById(labelId)) document.getElementById(labelId).addEventListener('click', function () { btn.focus(); });
    if (value) setVal(value, false);
    return { get value() { return value; }, set: function (d) { setVal(parse(d), true); }, open: P.show, close: P.close };
  }

  /* ── DateRangePicker ─────────────────────────────────────────────── */
  function dateRangePicker(field, o) {
    field = $(field); o = o || {};
    var labelId = labelFor(field, o), t0 = today(), committed = { s: null, e: null }, cal;
    var bid = nid('b'), vid = nid('v'), pid = nid('p'), ph = o.placeholder || 'Add your dates';
    var sat = addDays(t0, (6 - t0.getDay() + 7) % 7);
    var quick = [
      { label: 'This weekend', s: sat, e: addDays(sat, 1) },
      { label: 'Next 7 days', s: t0, e: addDays(t0, 7) },
      { label: 'Event week', s: new Date(2027, 3, 12), e: new Date(2027, 3, 17) }
    ];
    field.classList.add('tx-pk-anchor');
    field.innerHTML = '<button type="button" class="tx-pk-trigger" id="' + bid + '" aria-haspopup="dialog" aria-expanded="false" aria-controls="' + pid + '" aria-labelledby="' + (labelId ? labelId + ' ' : '') + vid + '">' + ICON.cal +
      '<span class="tx-pk-trigger__val is-empty" id="' + vid + '">' + esc(ph) + '</span>' + ICON.chev + '</button>' +
      '<div class="tx-pk-pop tx-pk-pop--sheet tx-pk-pop--range" id="' + pid + '" role="dialog" aria-label="' + esc(o.dialogLabel || 'Choose your dates') + '" hidden><div class="tx-pk-grab" aria-hidden="true"></div>' +
      '<div class="tx-pk-chips" role="group" aria-label="Quick picks">' + quick.map(function (q, i) { return '<button type="button" class="tx-pk-chip" aria-pressed="false" data-q="' + i + '">' + q.label + '</button>'; }).join('') + '</div>' +
      '<div class="tx-pk-cal-host"></div><div class="tx-pk-foot"><p class="tx-pk-foot__msg" aria-live="polite"></p><div class="tx-pk-foot__act"><button type="button" class="tx-btn tx-btn--quiet tx-btn--sm" data-clear>Clear</button><button type="button" class="tx-btn tx-btn--primary tx-btn--sm" data-apply>Apply dates</button></div></div></div>';
    var btn = field.querySelector('.tx-pk-trigger'), val = field.querySelector('.tx-pk-trigger__val'), pop = field.querySelector('.tx-pk-pop');
    var msg = pop.querySelector('.tx-pk-foot__msg'), apply = pop.querySelector('[data-apply]'), clear = pop.querySelector('[data-clear]'), chips = $$('.tx-pk-chip', pop);
    function monthsFor() { return window.innerWidth >= 660 ? 2 : 1; }
    function update() {
      var s = cal.state.start, e = cal.state.end;
      if (!s) msg.textContent = 'Please select your arrival date.';
      else if (!e) msg.textContent = 'Please select your departure date.';
      else { var n = nights(s, e); msg.textContent = n + (n === 1 ? ' night' : ' nights') + ' selected'; }
      apply.disabled = !(s && e); clear.disabled = !s;
      chips.forEach(function (c, i) { c.setAttribute('aria-pressed', String(same(quick[i].s, s) && same(quick[i].e, e))); });
    }
    var P = Pop(field, pop, {
      trigger: btn, trap: true,
      onOpen: function () { cal.setMonths(monthsFor()); cal.setRange(committed.s, committed.e, false); update(); cal.focus(); }
    });
    cal = Calendar(pop.querySelector('.tx-pk-cal-host'), { range: true, months: monthsFor(), min: o.min || t0, max: o.max, month: o.month, onPick: update });
    chips.forEach(function (c, i) { c.addEventListener('click', function () { cal.setRange(quick[i].s, quick[i].e, true); update(); live(quick[i].label + ': ' + fmtRange(quick[i].s, quick[i].e) + '.'); }); });
    clear.addEventListener('click', function () { cal.setRange(null, null, false); update(); cal.focus(); });
    apply.addEventListener('click', function () {
      committed = { s: cal.state.start, e: cal.state.end };
      val.textContent = fmtRange(committed.s, committed.e); val.classList.remove('is-empty'); replay(val, 'is-new');
      P.close(true);
      if (o.onChange) o.onChange(committed.s, committed.e, nights(committed.s, committed.e));
    });
    btn.addEventListener('click', function () { if (P.isOpen()) P.close(true); else P.show(); });
    if (labelId && document.getElementById(labelId)) document.getElementById(labelId).addEventListener('click', function () { btn.focus(); });
    window.addEventListener('resize', function () { if (P.isOpen()) { cal.setMonths(monthsFor()); P.place(); } });
    update();
    return { get value() { return committed; }, open: P.show, close: P.close };
  }

  /* ── TimeSlots: a radio group of pills with a sliding selection ───── */
  function timeSlots(el, o) {
    el = $(el); o = o || {};
    el.classList.add('tx-pk-slots');
    var slots = $$('[role="radio"]', el), placed = false;
    var thumb = document.createElement('span'); thumb.className = 'tx-pk-slots__thumb'; thumb.setAttribute('aria-hidden', 'true'); el.insertBefore(thumb, el.firstChild);
    function off(s) { return s.getAttribute('aria-disabled') === 'true'; }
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
      if (was !== s) { replay(s, 'is-pick'); if (o.onChange) o.onChange(s.getAttribute('data-value'), s); }
    }
    slots.forEach(function (s) {
      s.addEventListener('click', function () { select(s); });
      s.addEventListener('keydown', function (e) {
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
    if ('ResizeObserver' in window) new ResizeObserver(function () { placed = false; move(); }).observe(el);
    return { get value() { var c = cur(); return c ? c.getAttribute('data-value') : null; }, select: select };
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
    var P = Pop(el, pop, { trigger: btn, focusBack: btn, onOpen: openList });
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
      if (m != null && o.onChange) o.onChange(m, fmtTime(m));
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
      s.addEventListener('focus', function () { buf = ''; });
      s.addEventListener('keydown', function (e) {
        var key = e.key;
        if (key === 'ArrowUp' || key === 'ArrowDown') { e.preventDefault(); bump(k, key === 'ArrowUp' ? 1 : -1); return; }
        if (key === 'ArrowLeft' || key === 'ArrowRight') { e.preventDefault(); nextSeg(s, key === 'ArrowLeft' ? -1 : 1); return; }
        if (key === 'Home' || key === 'End') { e.preventDefault(); setK(k, key === 'Home' ? (k === 'h' ? 1 : 0) : (k === 'h' ? 12 : k === 'm' ? 59 : 1)); return; }
        if (key === 'Backspace' || key === 'Delete') { e.preventDefault(); buf = ''; v[k] = null; paint(k); changed(); return; }
        if (/^[aApP]$/.test(key)) { e.preventDefault(); setK('p', /[pP]/.test(key) ? 1 : 0, 1); if (k === 'p') btn.focus(); return; }
        if (/^[0-9]$/.test(key) && k !== 'p') { e.preventDefault(); type(s, k, +key); return; }
        if (e.altKey && key === 'ArrowDown') { e.preventDefault(); P.show(); }
      });
      s.addEventListener('click', function () { s.focus(); });
    });
    el.querySelector('.tx-pk-tf__box').addEventListener('click', function (e) { if (e.target === this) segs[0].focus(); });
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
    list.addEventListener('keydown', function (e) {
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
    list.addEventListener('click', function (e) { var op = e.target.closest('.tx-pk-opt'); if (op) choose(opts.indexOf(op)); });
    list.addEventListener('pointermove', function (e) { var op = e.target.closest('.tx-pk-opt'); if (op && opts.indexOf(op) !== active) { if (opts[active]) opts[active].classList.remove('is-active'); active = opts.indexOf(op); op.classList.add('is-active'); list.setAttribute('aria-activedescendant', op.id); } });
    btn.addEventListener('click', function () { if (P.isOpen()) P.close(true); else P.show(); });
    if (labelId && document.getElementById(labelId)) document.getElementById(labelId).addEventListener('click', function () { segs[0].focus(); });
    if (o.value != null) { var mv = +o.value; v.h = (Math.floor(mv / 60) % 12) || 12; v.m = mv % 60; v.p = mv >= 720 ? 1 : 0; all(); changed(); }
    return { get value() { return mins(); }, get label() { var m = mins(); return m == null ? '' : fmtTime(m); } };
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
    var native = el.querySelector('select'), lid = nid('l'), vid = nid('v');
    var label = native && native.id ? document.querySelector('label[for="' + native.id + '"]') : null;
    var labelId = label ? (label.id || (label.id = nid('lab'))) : (o.labelledby || '');
    var items = $$('option', native).filter(function (x) { return x.value !== ''; }).map(function (x) { return { value: x.value, text: x.textContent, desc: x.getAttribute('data-desc') || '' }; });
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
    pop.innerHTML = '<div class="tx-pk-list" role="listbox" id="' + lid + '"' + (labelId ? ' aria-labelledby="' + labelId + '"' : '') + ' tabindex="-1">' + items.map(function (x, i) {
      return '<div class="tx-pk-opt" role="option" id="' + lid + '-' + i + '" aria-selected="false"><span class="tx-pk-opt__text"><span class="tx-pk-opt__name">' + esc(x.text) + '</span>' + (x.desc ? '<small>' + esc(x.desc) + '</small>' : '') + '</span>' + ICON.check + '</div>';
    }).join('') + '</div>';
    el.appendChild(cb); el.appendChild(pop);
    var list = pop.firstChild, opts = $$('.tx-pk-opt', list), val = cb.firstChild;
    var P = Pop(el, pop, { trigger: cb, onClose: function () { cb.removeAttribute('aria-activedescendant'); } });
    pop.addEventListener('mousedown', function (e) { e.preventDefault(); });
    function setActive(i) {
      i = Math.max(0, Math.min(opts.length - 1, i));
      opts.forEach(function (x, j) { x.classList.toggle('is-active', j === i); });
      active = i; cb.setAttribute('aria-activedescendant', opts[i].id); scrollIntoList(list, opts[i]);
    }
    function paintSel(anim) {
      opts.forEach(function (x, j) { x.setAttribute('aria-selected', String(j === sel)); });
      val.textContent = sel >= 0 ? items[sel].text : ph; val.classList.toggle('is-empty', sel < 0);
      if (anim) replay(val, 'is-new');
    }
    function choose(i) {
      var changedNow = i !== sel; sel = i; paintSel(changedNow); P.close(false);
      if (changedNow) { native.value = items[i].value; native.dispatchEvent(new Event('change', { bubbles: true })); if (o.onChange) o.onChange(items[i].value, items[i].text); }
    }
    function open(i) { P.show(); setActive(i == null ? (sel >= 0 ? sel : 0) : i); }
    function typeahead(ch) {
      clearTimeout(typedT); typedT = setTimeout(function () { typed = ''; }, 600);
      typed += ch.toLowerCase();
      var startAt = typed.length === 1 ? active + 1 : active, n = items.length;
      for (var k = 0; k < n; k++) { var j = (startAt + k + n) % n; if (items[j].text.toLowerCase().indexOf(typed) === 0) return j; }
      return -1;
    }
    cb.addEventListener('keydown', function (e) {
      var k = e.key, isOpen = P.isOpen();
      if (!isOpen) {
        if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') { e.preventDefault(); open(); return; }
        if (k === 'Home') { e.preventDefault(); open(0); return; }
        if (k === 'End') { e.preventDefault(); open(opts.length - 1); return; }
        if (k.length === 1 && /\S/.test(k) && !e.metaKey && !e.ctrlKey) { var j0 = typeahead(k); open(j0 >= 0 ? j0 : null); return; }
        return;
      }
      if (k === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); if (e.altKey) choose(active); else setActive(active - 1); }
      else if (k === 'Home') { e.preventDefault(); setActive(0); }
      else if (k === 'End') { e.preventDefault(); setActive(opts.length - 1); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); choose(active); }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); P.close(false); }
      else if (k === 'Tab') { choose(active); }
      else if (k.length === 1 && /\S/.test(k) && !e.metaKey && !e.ctrlKey) { var j = typeahead(k); if (j >= 0) setActive(j); }
    });
    cb.addEventListener('click', function () { if (P.isOpen()) P.close(false); else open(); });
    cb.addEventListener('blur', function () { if (P.isOpen()) P.close(false); });
    list.addEventListener('click', function (e) { var op = e.target.closest('.tx-pk-opt'); if (op) choose(opts.indexOf(op)); });
    list.addEventListener('pointermove', function (e) { var op = e.target.closest('.tx-pk-opt'); if (op && opts.indexOf(op) !== active) { opts.forEach(function (x) { x.classList.toggle('is-active', x === op); }); active = opts.indexOf(op); cb.setAttribute('aria-activedescendant', op.id); } });
    if (label) label.addEventListener('click', function (e) { e.preventDefault(); cb.focus(); });
    paintSel(false);
    return { get value() { return sel >= 0 ? items[sel].value : ''; } };
  }

  /* ── Combobox: type to filter, matches highlighted ───────────────── */
  function combobox(el, o) {
    el = $(el); o = o || {};
    var input = el.querySelector('input'), options = o.options || [], lid = nid('l'), matches = [], active = -1, chosen = null, liveT2 = null;
    var noun = o.noun || ['school', 'schools'];
    el.classList.add('tx-pk-anchor', 'tx-pk-cbx');
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', lid); input.setAttribute('autocomplete', 'off'); input.setAttribute('spellcheck', 'false');
    var icon = document.createElement('span'); icon.className = 'tx-pk-cbx__icon'; icon.innerHTML = ICON.search; el.insertBefore(icon, input);
    var pop = document.createElement('div'); pop.className = 'tx-pk-pop tx-pk-pop--list'; pop.hidden = true;
    pop.innerHTML = '<div class="tx-pk-list" role="listbox" id="' + lid + '" tabindex="-1"' + (input.labels && input.labels[0] ? ' aria-label="' + esc(input.labels[0].textContent) + '"' : '') + '></div><p class="tx-pk-empty" hidden></p>';
    el.appendChild(pop);
    var list = pop.firstChild, empty = pop.lastChild;
    var P = Pop(el, pop, { trigger: input, onClose: function () { input.removeAttribute('aria-activedescendant'); } });
    pop.addEventListener('mousedown', function (e) { e.preventDefault(); });
    function render() {
      var q = input.value.trim(); matches = rank(options, q);
      list.innerHTML = matches.map(function (t, i) { return '<div class="tx-pk-opt" role="option" id="' + lid + '-' + i + '" aria-selected="' + (t === chosen) + '"><span class="tx-pk-opt__name">' + highlight(t, q) + '</span>' + ICON.check + '</div>'; }).join('');
      empty.hidden = matches.length > 0; list.hidden = !matches.length;
      if (!matches.length) empty.textContent = 'No ' + noun[0] + ' matches "' + q + '" yet, so try a shorter part of the name, or keep the name as you typed it.';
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
      chosen = matches[i]; input.value = chosen; P.close(false);
      if (o.onChange) o.onChange(chosen);
      replay(input, 'is-new');
    }
    function open() { render(); P.show(); }
    input.addEventListener('input', function () { chosen = null; render(); if (!P.isOpen()) P.show(); });
    input.addEventListener('click', function () { if (!P.isOpen()) open(); });
    input.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowDown') { e.preventDefault(); if (!P.isOpen()) { open(); setActive(0); } else setActive(active + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); if (!P.isOpen()) { open(); setActive(-1); } else setActive(active - 1); }
      else if (k === 'Enter') { if (P.isOpen() && active >= 0) { e.preventDefault(); choose(active); } }
      else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); if (P.isOpen()) P.close(false); else { input.value = ''; chosen = null; } }
      else if (k === 'Tab') { if (P.isOpen()) P.close(false); }
    });
    input.addEventListener('blur', function () { if (P.isOpen()) P.close(false); });
    list.addEventListener('click', function (e) { var op = e.target.closest('.tx-pk-opt'); if (op) choose($$('.tx-pk-opt', list).indexOf(op)); });
    list.addEventListener('pointermove', function (e) { var op = e.target.closest('.tx-pk-opt'); if (!op) return; var opts = $$('.tx-pk-opt', list), i = opts.indexOf(op); if (i !== active) { opts.forEach(function (x) { x.classList.toggle('is-active', x === op); }); active = i; input.setAttribute('aria-activedescendant', op.id); } });
    return { get value() { return input.value; } };
  }

  /* ── Tags: multi-select with removable chips and a limit ─────────── */
  function tags(el, o) {
    el = $(el); o = o || {};
    var input = el.querySelector('input'), options = o.options || [], max = o.max || 3, chosen = [], lid = nid('l'), cid = nid('c'), matches = [], active = -1;
    el.classList.add('tx-pk-anchor', 'tx-pk-tags');
    var box = document.createElement('div'); box.className = 'tx-pk-tags__box';
    var ul = document.createElement('ul'); ul.className = 'tx-pk-tags__list'; ul.setAttribute('aria-label', o.listLabel || 'Your picks');
    input.parentNode.insertBefore(box, input); box.appendChild(ul); box.appendChild(input);
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-expanded', 'false');
    input.setAttribute('aria-controls', lid); input.setAttribute('autocomplete', 'off');
    input.setAttribute('aria-describedby', ((input.getAttribute('aria-describedby') || '') + ' ' + cid).trim());
    var meta = document.createElement('div'); meta.className = 'tx-pk-tags__meta';
    meta.innerHTML = '<span class="tx-pk-tags__count" id="' + cid + '"></span>';
    var pop = document.createElement('div'); pop.className = 'tx-pk-pop tx-pk-pop--list'; pop.hidden = true;
    pop.innerHTML = '<div class="tx-pk-list" role="listbox" id="' + lid + '" aria-multiselectable="true" tabindex="-1" aria-label="' + esc(o.listboxLabel || 'Options') + '"></div><p class="tx-pk-empty" hidden></p>';
    box.parentNode.insertBefore(pop, box.nextSibling);
    el.appendChild(meta);
    var list = pop.firstChild, empty = pop.lastChild, count = meta.firstChild;
    var P = Pop(el, pop, { trigger: input, onClose: function () { input.removeAttribute('aria-activedescendant'); } });
    pop.addEventListener('mousedown', function (e) { e.preventDefault(); });
    function full() { return chosen.length >= max; }
    function paintMeta() {
      count.textContent = chosen.length + ' of ' + max + ' picked';
      count.classList.toggle('is-full', full());
      input.placeholder = full() ? 'All ' + max + ' picked' : chosen.length ? 'Add another talk' : (o.placeholder || 'Search the talks');
    }
    function render(keep) {
      var q = input.value.trim(); matches = rank(options, q);
      list.innerHTML = matches.map(function (t, i) {
        var on = chosen.indexOf(t) >= 0, dis = !on && full();
        return '<div class="tx-pk-opt" role="option" id="' + lid + '-' + i + '" aria-selected="' + on + '"' + (dis ? ' aria-disabled="true"' : '') + '><span class="tx-pk-opt__name">' + highlight(t, q) + '</span>' + ICON.check + '</div>';
      }).join('');
      empty.hidden = matches.length > 0; list.hidden = !matches.length;
      if (!matches.length) empty.textContent = 'No talk matches "' + q + '", so try one word from the title.';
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
      li.querySelector('button').addEventListener('click', function () { remove(t); input.focus(); });
      li.setAttribute('data-t', t);
      return li;
    }
    function add(t) {
      if (chosen.indexOf(t) >= 0) return;
      if (full()) { nudge(box); live('You have already selected ' + max + ' talks, so remove one before you add another.'); return; }
      chosen.push(t); ul.appendChild(chip(t)); paintMeta();
      var left = max - chosen.length;
      live('Added ' + t + '. ' + (left ? 'You may select ' + left + ' more.' : 'That makes ' + max + ', which is the most you can pick.'));
      if (o.onChange) o.onChange(chosen.slice());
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
      live('Removed ' + t + '. ' + chosen.length + ' of ' + max + ' picked.');
      if (o.onChange) o.onChange(chosen.slice());
    }
    function toggle(i) {
      var t = matches[i]; if (!t) return;
      if (chosen.indexOf(t) >= 0) remove(t); else add(t);
      input.value = ''; render(false); setActive(Math.min(i, matches.length - 1));
    }
    input.addEventListener('input', function () { render(false); if (!P.isOpen()) P.show(); });
    input.addEventListener('click', function () { if (!P.isOpen()) { render(false); P.show(); } });
    input.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowDown') { e.preventDefault(); if (!P.isOpen()) { render(false); P.show(); setActive(0); } else setActive(active + 1); }
      else if (k === 'ArrowUp') { e.preventDefault(); if (P.isOpen()) setActive(active - 1); }
      else if (k === 'Enter') { if (P.isOpen() && active >= 0) { e.preventDefault(); toggle(active); } }
      else if (k === 'Escape') { if (P.isOpen()) { e.preventDefault(); e.stopPropagation(); P.close(false); } }
      else if (k === 'Backspace' && input.value === '' && chosen.length) { e.preventDefault(); remove(chosen[chosen.length - 1]); }
      else if (k === 'Tab') { if (P.isOpen()) P.close(false); }
    });
    input.addEventListener('blur', function () { if (P.isOpen()) P.close(false); });
    box.addEventListener('click', function (e) { if (e.target === box || e.target === ul) input.focus(); });
    list.addEventListener('click', function (e) {
      var op = e.target.closest('.tx-pk-opt'); if (!op) return;
      var i = $$('.tx-pk-opt', list).indexOf(op);
      if (op.getAttribute('aria-disabled') === 'true') { nudge(box); live('You have already selected ' + max + ' talks, so remove one before you add another.'); return; }
      toggle(i);
    });
    list.addEventListener('pointermove', function (e) { var op = e.target.closest('.tx-pk-opt'); if (!op) return; var opts = $$('.tx-pk-opt', list), i = opts.indexOf(op); if (i !== active) { opts.forEach(function (x) { x.classList.toggle('is-active', x === op); }); active = i; input.setAttribute('aria-activedescendant', op.id); } });
    (o.value || []).forEach(function (t) { if (options.indexOf(t) >= 0 && chosen.length < max) { chosen.push(t); ul.appendChild(chip(t)); } });
    paintMeta();
    return { get value() { return chosen.slice(); }, add: add, remove: remove };
  }

  Object.assign(S, { datePicker: datePicker, dateRangePicker: dateRangePicker, timeSlots: timeSlots, timeField: timeField, select: select, combobox: combobox, tags: tags,
    formatDate: fmt });
})();

/* Scenes: eight larger moments for the event site, written for this book with no dependencies.
   litText(el)                       words brighten as the passage is scrolled through
   lineUp(el, {onChange})            portraits as tabs, the chosen one widens
   tearTicket(el, {button, onTear})  returns { tear(), reset() }
   curtainOpen(el)                   a picture opens to full width on scroll
   board(el, {cols, lines})          split-flap text, returns { set(text) }
   sessionStack(el)                  session cards pin and stack
   sectionIndex(nav)                 numbered page index that follows the reader
   timeWheel(el, {step, value, onChange})  returns { get(), set(minutes) }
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
    S.onReduced(ask); run();
    return function () { target.removeEventListener('scroll', ask); window.removeEventListener('resize', ask); if (ro) ro.disconnect(); cancelAnimationFrame(queued); };
  }

  function litText(el) {
    el = $(el); if (!el || el.classList.contains('is-lit-on')) return function () {};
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
    return follow(el, function (v) {
      var r = el.getBoundingClientRect(), H = r.height;
      var p = S.reduced() || v.end ? 1 : clamp((v.top + v.height * 0.85 - r.top) / (v.height * 0.35 + H / 2)) /* done once the passage is centred */;
      if (p > best) best = p; /* a word that has been lit stays lit */
      ws.forEach(function (w, i) { w.style.setProperty('--l', clamp((best * (ws.length + 4) - i) / 4).toFixed(3)); });
    });
  }

  function lineUp(el, o) {
    el = $(el); o = o || {};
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
      t.addEventListener('click', function () { clearTimeout(wait); show(i); });
      t.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { clearTimeout(wait); wait = setTimeout(function () { show(i); }, 90); } });
      t.addEventListener('pointerleave', function () { clearTimeout(wait); });
      t.addEventListener('keydown', function (e) {
        var n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (n == null) return; e.preventDefault(); show((n + tabs.length) % tabs.length, true);
      });
    });
    show(Math.max(0, tabs.findIndex(function (t) { return t.getAttribute('aria-selected') === 'true'; })));
    return { show: show };
  }

  function tearTicket(el, o) {
    el = $(el); o = o || {};
    var stub = $('.tx-ticket__stub', el), btn = o.button && $(o.button), x0 = null, t = 0;
    el.classList.add('tx-ticket--tear');
    function put(v) { t = v; stub.style.setProperty('--t', v.toFixed(3)); }
    function let_go() { x0 = null; stub.classList.remove('is-held'); }
    function tear() {
      if (el.hasAttribute('data-torn')) return;
      let_go(); put(1); el.setAttribute('data-torn', ''); if (btn) btn.disabled = true;
      if (navigator.vibrate && !S.reduced()) navigator.vibrate(12);
      if (o.onTear) o.onTear();
    }
    stub.addEventListener('pointerdown', function (e) {
      if (e.button || el.hasAttribute('data-torn')) return;
      x0 = e.clientX; stub.classList.add('is-held'); stub.setPointerCapture(e.pointerId);
    });
    stub.addEventListener('pointermove', function (e) { if (x0 == null) return; put(clamp((e.clientX - x0) / 72)); if (t >= 1) tear(); });
    ['pointerup', 'pointercancel'].forEach(function (n) { stub.addEventListener(n, function () { if (x0 != null) { let_go(); put(0); } }); });
    if (btn) btn.addEventListener('click', tear);
    return { tear: tear, reset: function () { el.removeAttribute('data-torn'); put(0); if (btn) btn.disabled = false; } };
  }

  function curtainOpen(el) {
    el = $(el); var ph = $('.tx-curtain__photo', el);
    return follow(ph, function (v) {
      var r = ph.getBoundingClientRect(), a = v.top + v.height * 0.95, b = v.top + Math.max(v.height * 0.12, (v.height - r.height) / 2);
      var p = S.reduced() || v.end ? 1 : clamp((a - r.top) / (a - b));
      ph.style.setProperty('--c', (1 - Math.pow(1 - p, 2)).toFixed(4));
    });
  }

  var FLAPS = 'abcdefghijklmnoprstuvwyz0123456789';
  function board(el, o) {
    el = $(el); o = o || {};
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
      var w = el.clientWidth || 320, c = Math.max(8, Math.min(max, Math.floor((w + 2) / 19)));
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
      top.animate([{ transform: 'rotateX(0)' }, { transform: 'rotateX(-90deg)' }], { duration: ms / 2, easing: 'ease-in', fill: 'forwards' });
      var a = low.animate([{ transform: 'rotateX(90deg)' }, { transform: 'rotateX(0)' }], { duration: ms / 2, delay: ms / 2, easing: 'ease-out', fill: 'both' });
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
    if ('ResizeObserver' in window) new ResizeObserver(function () { if (build()) paint(true); }).observe(el);
    return { set: function (s) { text = String(s).trim(); said.textContent = text; build(); paint(false); } };
  }

  function sessionStack(el) {
    el = $(el); var cards = $$(':scope > li', el), peek, from, on = false;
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
    el.addEventListener('focusin', function (e) {
      var i = cards.findIndex(function (c) { return c.contains(e.target); });
      if (!on || i < 0 || i === cards.length - 1 || parseFloat(cards[i].style.getPropertyValue('--k')) < 0.15) return;
      var gap = parseFloat(getComputedStyle(el).rowGap) || 0, box = scroller(el), y = 0;
      for (var n = 0; n < i; n++) y += cards[n].offsetHeight + gap;
      var top = el.getBoundingClientRect().top - (box ? box.getBoundingClientRect().top : 0) + y - from - i * peek;
      (box || window).scrollBy({ top: top });
    });
    return stop;
  }

  function sectionIndex(nav) {
    nav = $(nav); var links = $$('a[href^="#"]', nav);
    var secs = links.map(function (a) { return document.getElementById(decodeURIComponent(a.getAttribute('href').slice(1))); });
    var first = secs.filter(Boolean)[0], stop = function () {};
    function near(e) {
      links.forEach(function (a) {
        var r = a.getBoundingClientRect(), d = e ? Math.abs(e.clientY - r.top - r.height / 2) : 1e4;
        a.style.setProperty('--near', S.reduced() ? 0 : Math.pow(clamp(1 - d / 110), 1.5).toFixed(3));
      });
    }
    nav.addEventListener('pointermove', near); nav.addEventListener('pointerleave', function () { near(null); });
    if (first) stop = follow(first, function (v) {
      var at = 0;
      secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top <= v.top + v.height * 0.35) at = i; });
      if (v.end) at = links.length - 1;
      links.forEach(function (a, i) { if (i === at) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    });
    return stop;
  }

  function timeWheel(el, o) {
    el = $(el); o = o || {};
    var step = o.step || 5, ROW = 44, ms = [], v = o.value == null ? 540 : o.value, said = null;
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
      c.addEventListener('scroll', function () { requestAnimationFrame(draw); settle(); }, { passive: true });
      c.addEventListener('click', function (e) { var s = e.target.closest('span'); if (s) api.go(Array.prototype.indexOf.call(c.children, s)); });
      c.addEventListener('keydown', function (e) {
        /* Up moves to the later value, as a spinbutton does */
        var k = { ArrowUp: api.at + 1, ArrowDown: api.at - 1, PageUp: api.at + 3, PageDown: api.at - 3, Home: 0, End: api.n - 1 }[e.key];
        if (k != null) { e.preventDefault(); api.go(k); return; }
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var to = cols[i + (e.key === 'ArrowRight' ? 1 : -1)]; if (to) { e.preventDefault(); to.el.focus(); } return; }
        if (!/^[0-9apAP]$/.test(e.key) || e.metaKey || e.ctrlKey) return;
        clearTimeout(typedT); typed += e.key.toLowerCase(); typedT = setTimeout(function () { typed = ''; }, 900);
        var hit = d.items.findIndex(function (t) { return i === 1 && typed.length > 1 ? t === typed : i === 0 ? t === typed : t.toLowerCase().indexOf(typed) === 0; });
        if (hit >= 0) { e.preventDefault(); api.go(hit); }
      });
      api.draw = draw; return api;
    });
    function get() { return (cols[2].at * 12 + cols[0].at) * 60 + ms[cols[1].at]; }
    function text(t) { var h = Math.floor(t / 60); return ((h % 12) || 12) + ':' + pad(t % 60) + ' ' + (h >= 12 ? 'PM' : 'AM'); }
    function tell() { var t = get(); if (t === said) return; var first = said == null; said = t; if (!first && o.onChange) o.onChange(t, text(t)); }
    function set(t, still) { cols[0].go(Math.floor(t / 60) % 12, still); cols[1].go(Math.round((t % 60) / step), still); cols[2].go(t >= 720 ? 1 : 0, still); }
    set(v, true); said = get();
    /* a wheel built inside a closed dialog has no height yet, so place it again once it appears */
    if ('IntersectionObserver' in window) { var seen = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { seen.disconnect(); cols.forEach(function (c) { c.go(c.at, true); }); } }); seen.observe(el); }
    return { get: get, set: set };
  }

  Object.assign(S, { litText: litText, lineUp: lineUp, tearTicket: tearTicket, curtainOpen: curtainOpen, board: board, sessionStack: sessionStack, sectionIndex: sectionIndex, timeWheel: timeWheel });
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
    if (!msg) { if (old) old.remove(); host.removeAttribute('data-invalid'); if (focusEl) focusEl.removeAttribute('aria-invalid'); return false; }
    if (!old) { old = document.createElement('p'); old.className = 'tx-err'; old.id = 'tx-gerr-' + (++seq); old.innerHTML = ALERT + '<span></span>'; if (after) host.insertAdjacentElement('afterend', old); else host.appendChild(old); }
    old.querySelector('span').textContent = msg;
    host.setAttribute('data-invalid', '');
    if (focusEl) { focusEl.setAttribute('aria-invalid', 'true'); var d = focusEl.getAttribute('aria-describedby') || ''; if (d.indexOf(old.id) < 0) focusEl.setAttribute('aria-describedby', (d + ' ' + old.id).trim()); }
    return true;
  }

  /* groups: [{ el, message, check(el) -> bool, focus(el) -> element, shake(el) -> element }]
     Built-in kinds by markup: a fieldset of radios, a required checkbox, or a select wrapper. */
  function kindOf(g) {
    var el = $(g.el);
    if (g.check) return { el: el, ok: function () { return g.check(el); }, focus: g.focus ? g.focus(el) : el, target: g.shake ? g.shake(el) : el };
    if (el.querySelector('input[type="radio"]')) return { el: el, ok: function () { return !!el.querySelector('input:checked'); }, focus: el.querySelector('input'), target: el.querySelector('.tx-rcards') || el };
    if (el.matches('.tx-check') || el.querySelector('input[type="checkbox"]')) { var cb = el.querySelector('input[type="checkbox"]'); return { el: el, ok: function () { return cb.checked; }, focus: cb, target: el.querySelector('.tx-check__box') || el }; }
    var native = el.querySelector('select');
    return { el: el, ok: function () { return !!native.value; }, focus: el.querySelector('[role="combobox"]') || native, target: el.querySelector('.tx-pk-trigger') || native };
  }

  function validateForm(form, o) {
    form = $(form); o = o || {};
    var fields = o.fields || [], groups = (o.groups || []).map(function (g) { var k = kindOf(g); k.message = g.message; k.label = g.label; return k; });
    var sum = o.summary ? $(o.summary) : null, tried = false;
    function check(g) { return groupError(g.el, g.focus, g.ok() ? '' : g.message); }
    /* Once someone has tried to submit, each group clears its error the moment it is fixed. */
    groups.forEach(function (g) {
      ['change', 'click', 'keyup'].forEach(function (ev) { g.el.addEventListener(ev, function () { if (tried) setTimeout(function () { check(g); update(); }, 0); }); });
    });
    /* Fields clear their own error a moment after a change or blur, so the summary waits for them. */
    ['focusout', 'input', 'change'].forEach(function (ev) { form.addEventListener(ev, function () { if (tried) setTimeout(update, 150); }); });
    function problems() {
      var out = [];
      fields.forEach(function (f) { var w = f.input.closest('.tx-tf'); if (w && w.hasAttribute('data-invalid')) out.push({ el: f.input, text: labelOf(w) }); });
      groups.forEach(function (g) { if (g.el.hasAttribute('data-invalid')) out.push({ el: g.focus, text: g.label || labelOf(g.el) }); });
      return out;
    }
    /* The summary names each field by its label, so it stays short on a phone. */
    function labelOf(el) {
      var l = el.querySelector('.tx-tf__label') || el.querySelector(':scope > legend');
      if (!l) { var s = el.querySelector('select, input'); l = s && s.id ? document.querySelector('label[for="' + s.id + '"]') : null; }
      if (!l && el.closest('.tx-field')) l = el.closest('.tx-field').querySelector('label');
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
        fields.forEach(function (f) { if (!f.validate()) bad.push({ focus: f.input, target: f.input.closest('.tx-tf') ? f.input.closest('.tx-tf').querySelector('.tx-tf__box') : f.input }); });
        groups.forEach(function (g) { if (check(g)) bad.push({ focus: g.focus, target: g.target }); });
        if (o.extra) o.extra().forEach(function (x) { bad.push(x); });
        update();
        if (!bad.length) return true;
        bad.forEach(function (b, i) { setTimeout(function () { shake(b.target); }, i * 40); });
        if (bad[0].focus) bad[0].focus.focus({ preventScroll: false });
        return false;
      },
      update: update
    };
  }

  Object.assign(S, { shake: shake, validateForm: validateForm, groupError: groupError });
})();
