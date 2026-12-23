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
