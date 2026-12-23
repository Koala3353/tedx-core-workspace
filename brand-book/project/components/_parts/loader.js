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
    var bin = S.bin(el, 'loader'); bin.add(function () { el.classList.remove('is-on'); el.textContent = ''; });
    return { replay: replay, done: done, destroy: bin.destroy };
  }
  S.loader = loader;
})();
