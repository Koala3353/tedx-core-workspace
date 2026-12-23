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
