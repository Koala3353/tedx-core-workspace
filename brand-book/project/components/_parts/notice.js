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
