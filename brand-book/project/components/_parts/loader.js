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
