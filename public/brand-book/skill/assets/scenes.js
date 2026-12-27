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
