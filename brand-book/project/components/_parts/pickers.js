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
