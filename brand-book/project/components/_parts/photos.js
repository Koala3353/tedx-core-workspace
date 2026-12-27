/* speakerLight(root)   a portrait moves closer towards the pointer, and on touch it follows the scroll */
(function () {
  var S = window.TEDxStage;
  function $(q, r) { return typeof q === 'string' ? (r || document).querySelector(q) : q; }
  function $$(q, r) { return Array.prototype.slice.call((r || document).querySelectorAll(q)); }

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

  Object.assign(S, { speakerLight: speakerLight });
})();
