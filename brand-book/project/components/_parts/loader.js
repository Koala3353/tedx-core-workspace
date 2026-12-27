/* loader(el, { label, short }): the loading logo. The whole logo stays still while the voice line moves below it.
   Returns { replay(), progress(0 to 1), done(), destroy() }. Call progress() only with a real figure.
   boot(host, { mode: 'full' | 'short', logo }): the title sequence, which plays once. */
(function () {
  var S = window.TEDxStage;
  /* The logo file sits next to stage.js (see Get started), so resolve it from this script's own URL. */
  var me = document.currentScript && document.currentScript.src;
  var LOGO_SRC = me ? new URL('tedx-logo-on-dark.png', me).href : 'tedx-logo-on-dark.png';
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function picture(src) { return '<img alt="" width="2087" height="322" draggable="false" src="' + src + '">'; }
  /* The heights follow the rhythm of a sentence, so they are the same each time. */
  function voice(n) {
    var h = '';
    for (var i = 0; i < n; i++) {
      var x = i / (n - 1), v = 0.2 + 0.8 * Math.abs(Math.sin(i * 0.83 + 0.6) * Math.cos(i * 0.31)) * (0.6 + 0.4 * Math.sin(Math.PI * x));
      h += '<i style="--i:' + i + ';--c:' + Math.round(Math.abs(i - (n - 1) / 2)) + ';--h:' + Math.min(1, v * 1.15).toFixed(2) + '"></i>';
    }
    return '<span class="tx-voice" aria-hidden="true">' + h + '</span>';
  }
  function shown(img, fn) { if (img && img.decode) img.decode().then(fn, fn); else fn(); }

  function loader(el, o) {
    el = $(el); o = o || {};
    var said = o.label || 'Loading';
    if (!el.querySelector('.tx-loader__set')) {
      var own = el.querySelector('.tx-logo'), n = el.classList.contains('tx-loader--sm') ? 31 : el.classList.contains('tx-loader--lg') ? 61 : 45;
      el.innerHTML = '<span class="tx-loader__set"><span class="tx-loader__mark" aria-hidden="true">' + (own ? '' : picture(LOGO_SRC)) + '</span>' + voice(n) + (o.label === false ? '' : '<span class="tx-loader__label"></span>') + '</span>';
      if (own) el.querySelector('.tx-loader__mark').appendChild(own);
    }
    var lab = el.querySelector('.tx-loader__label'), ticks = [].slice.call(el.querySelectorAll('.tx-voice i')), leaving;
    if (lab) lab.textContent = said;
    el.classList.add('tx-loader'); if (o.short) el.classList.add('tx-loader--short');
    el.setAttribute('role', 'status'); el.setAttribute('aria-label', said);
    function replay() { el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on'); }
    function progress(p) {
      p = Math.max(0, Math.min(1, +p || 0)); var pct = Math.round(p * 100);
      el.setAttribute('role', 'progressbar'); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', 100); el.setAttribute('aria-valuenow', pct);
      ticks.forEach(function (t, i) { t.classList.toggle('is-past', i < Math.round(p * ticks.length)); });
      if (lab) lab.textContent = said + ', ' + pct + '%';
    }
    function done() {
      if (leaving) return leaving;
      el.dataset.leaving = ''; el.removeAttribute('role');
      if (S.reduced() || !el.animate) { el.remove(); return (leaving = Promise.resolve()); }
      /* The voice comes to rest, and only then does the loader give way to the content. */
      ticks.forEach(function (t) { t.animate([{ transform: getComputedStyle(t).transform }, { transform: 'scaleY(0.07)' }], { duration: 220, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'forwards' }); });
      return (leaving = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 180, easing: 'ease-out', fill: 'forwards' }).finished.then(function () { el.remove(); }));
    }
    shown(el.querySelector('img'), replay);
    var bin = S.bin(el, 'loader'); bin.add(function () { el.classList.remove('is-on'); el.textContent = ''; });
    return { replay: replay, progress: progress, done: done, destroy: bin.destroy };
  }

  function boot(host, o) {
    host = $(host); o = o || {};
    var b = S.bin(host, 'boot', true);
    host.classList.add('tx-boot'); host.classList.toggle('tx-boot--short', o.mode === 'short');
    host.innerHTML = '<div class="tx-boot__in"><span class="tx-boot__mark" role="img" aria-label="TEDxAteneodeManilaU, x = independently organized TED event">' + picture(o.logo || LOGO_SRC) + '</span>' + voice(61) + '</div>';
    function go() { host.classList.remove('is-on'); void host.offsetWidth; host.classList.add('is-on'); }
    shown(host.querySelector('img'), go);
    b.on(document, 'visibilitychange', function () { host.classList.toggle('is-paused', document.hidden); });
    return { replay: go, destroy: b.destroy };
  }
  S.loader = loader; S.boot = boot;
})();
