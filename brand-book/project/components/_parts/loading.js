/* skeleton(el, { delay, min }): holds a skeleton back for 300ms so quick loads never flash,
   keeps it for at least 500ms once shown, then done(content) swaps the real content in. */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }

  function skeleton(el, o) {
    el = $(el); o = o || {};
    var delay = o.delay == null ? 300 : o.delay, min = o.min == null ? 500 : o.min, shown = 0, finished;
    if (!el.hasAttribute('role')) el.setAttribute('role', 'status');
    if (!el.hasAttribute('aria-label')) el.setAttribute('aria-label', o.label || 'Loading');
    function show() { shown = performance.now(); el.removeAttribute('data-wait'); }
    if (delay > 0) el.setAttribute('data-wait', ''); else show();
    var t = delay > 0 ? setTimeout(show, delay) : 0;
    return {
      destroy: function () { clearTimeout(t); el.removeAttribute('data-wait'); },
      done: function (content) {
        if (finished) return finished;
        clearTimeout(t); content = $(content);
        var left = shown ? Math.max(0, min - (performance.now() - shown)) : 0;
        return (finished = new Promise(function (ok) {
          setTimeout(function () {
            el.hidden = true; el.style.display = 'none';
            if (content) { content.hidden = false; if (shown) content.classList.add('tx-skel-in'); }
            ok(content);
          }, left);
        }));
      }
    };
  }
  Object.assign(S, { skeleton: skeleton });
})();
