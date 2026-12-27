/* Photographs and page changes: the light that finds a portrait, a card that opens into a profile,
   a gallery with a viewer, and transitions between pages.
   speakerLight(root)                 the light follows the pointer, and on touch it follows the scroll
   speakerProfile(root)               a card with data-profile="id" opens that profile; its photograph moves into place
   gallery(el)                        pictures open in a viewer with previous, next and swipe
   pageTransition(update, {kind, from})  runs update() behind a light, curtain or fade change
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
      body.scrollTop = 0; $('.tx-profile__panel', d).scrollTop = 0;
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

  var drapes = null;
  function pageTransition(update, o) {
    o = o || {}; var kind = o.kind || 'light';
    if (S.reduced()) return Promise.resolve(update());
    if (kind === 'curtain') {
      if (drapes) return Promise.resolve(update());
      var c = drapes = document.createElement('div'); c.className = 'tx-drapes'; c.setAttribute('aria-hidden', 'true'); c.innerHTML = '<i></i><i></i>'; document.body.appendChild(c);
      void c.offsetWidth; c.classList.add('is-shut');
      var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
      var gone = function () { c.classList.remove('is-shut'); return wait(820).then(function () { c.remove(); drapes = null; }); };
      return wait(640).then(update).then(gone, function (e) { gone(); throw e; });
    }
    var f = o.from, x = innerWidth / 2, y = innerHeight / 2;
    if (f && f.clientX != null && (f.clientX || f.clientY)) { x = f.clientX; y = f.clientY; }
    else if (f && (f.target || f.nodeType)) { /* pressed with the keyboard, so the light begins at the button */
      var n = f.nodeType ? f : f.target, r = (n.closest('a, button') || n).getBoundingClientRect(); x = r.left + r.width / 2; y = r.top + r.height / 2; }
    root.style.setProperty('--tx-x', x + 'px'); root.style.setProperty('--tx-y', y + 'px');
    root.style.setProperty('--tx-r', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
    return change(kind, update);
  }

  Object.assign(S, { speakerLight: speakerLight, speakerProfile: speakerProfile, gallery: gallery, pageTransition: pageTransition });
})();
