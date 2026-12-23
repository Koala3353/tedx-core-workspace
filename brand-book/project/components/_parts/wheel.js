/* timeWheel(el, {step, value, name, required, onChange}): hour, minute and AM/PM wheels. value is
   minutes after midnight or "14:30". Returns { value, get, set, reset, disable, validate, destroy }. */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function timeWheel(el, o) {
    el = $(el); o = o || {};
    /* A wheel always shows a time, so a required one counts as answered only once it has been moved. */
    var bin = S.bin(el, 'picker', true), E, touched = o.value != null;
    function mins(x) { if (x == null || x === '') return null; if (typeof x === 'number') return x; var p = /^(\d{1,2}):(\d{2})$/.exec(x); return p ? +p[1] * 60 + +p[2] : null; }
    var step = o.step || 5, ROW = 44, ms = [], v = mins(o.value) == null ? 540 : mins(o.value), start = v, was = touched, said = null;
    for (var m = 0; m < 60; m += step) ms.push(m);
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    var defs = [
      { name: 'Hour', items: [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(String) },
      { name: 'Minute', items: ms.map(pad) },
      { name: 'AM or PM', items: ['AM', 'PM'] }
    ];
    el.classList.add('tx-wheel'); el.setAttribute('role', 'group'); el.textContent = '';
    var cols = defs.map(function (d, i) {
      if (i === 1) { var s = document.createElement('span'); s.className = 'tx-wheel__sep'; s.setAttribute('aria-hidden', 'true'); s.textContent = ':'; el.appendChild(s); }
      var cell = document.createElement('div'), c = document.createElement('div');
      cell.className = 'tx-wheel__cell'; c.className = 'tx-wheel__col'; c.tabIndex = 0;
      c.setAttribute('role', 'spinbutton'); c.setAttribute('aria-label', d.name); c.setAttribute('aria-valuemin', 0); c.setAttribute('aria-valuemax', d.items.length - 1);
      c.innerHTML = d.items.map(function (t) { return '<span aria-hidden="true"><b>' + t + '</b></span>'; }).join('');
      cell.appendChild(c); el.appendChild(cell);
      var api = { el: c, at: 0, n: d.items.length, go: null }, typed = '', typedT = 0, idle = 0;
      function draw() {
        var y = c.scrollTop / ROW, at = Math.max(0, Math.min(api.n - 1, Math.round(y)));
        for (var k = 0; k < api.n; k++) {
          var q = k - y, b = c.children[k].firstChild, a = Math.min(3, Math.abs(q));
          b.style.setProperty('--r', (-q * 20).toFixed(1) + 'deg'); b.style.setProperty('--o', (1 - a * 0.3).toFixed(2)); b.style.setProperty('--s', (1 - a * 0.07).toFixed(3));
        }
        if (at !== api.at) { api.at = at; label(); }
      }
      function label() { c.setAttribute('aria-valuenow', api.at); c.setAttribute('aria-valuetext', d.items[api.at]); }
      api.go = function (k, still) {
        k = Math.max(0, Math.min(api.n - 1, k)); api.at = k; label();
        c.scrollTo({ top: k * ROW, behavior: still || S.reduced() ? 'auto' : 'smooth' }); if (still) draw(); settle();
      };
      function settle() { clearTimeout(idle); idle = setTimeout(tell, 140); }
      bin.on(c, 'scroll', function () { requestAnimationFrame(draw); settle(); }, { passive: true });
      bin.on(c, 'click', function (e) { var s = e.target.closest('span'); if (s && !E.disabled()) api.go(Array.prototype.indexOf.call(c.children, s)); });
      bin.on(c, 'keydown', function (e) {
        if (E.disabled()) return;
        /* Up moves to the later value, as a spinbutton does */
        var k = { ArrowUp: api.at + 1, ArrowDown: api.at - 1, PageUp: api.at + 3, PageDown: api.at - 3, Home: 0, End: api.n - 1 }[e.key];
        if (k != null) { e.preventDefault(); api.go(k); return; }
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var to = cols[i + (e.key === 'ArrowRight' ? 1 : -1)]; if (to) { e.preventDefault(); to.el.focus(); } return; }
        if (!/^[0-9apAP]$/.test(e.key) || e.metaKey || e.ctrlKey) return;
        clearTimeout(typedT); typed += e.key.toLowerCase(); typedT = setTimeout(function () { typed = ''; }, 900);
        var hit = d.items.findIndex(function (t) { return i === 1 && typed.length > 1 ? t === typed : i === 0 ? t === typed : t.toLowerCase().indexOf(typed) === 0; });
        if (hit >= 0) { e.preventDefault(); api.go(hit); }
      });
      api.stop = function () { clearTimeout(idle); clearTimeout(typedT); }; api.draw = draw; return api;
    });
    function get() { return (cols[2].at * 12 + cols[0].at) * 60 + ms[cols[1].at]; }
    function text(t) { var h = Math.floor(t / 60); return ((h % 12) || 12) + ':' + pad(t % 60) + ' ' + (h >= 12 ? 'PM' : 'AM'); }
    function tell() { var t = get(); if (t === said) return; var first = said == null; said = t; if (first) return; touched = true; E.changed(); if (o.onChange) o.onChange(t, text(t)); }
    function set(t, still) { cols[0].go(Math.floor(t / 60) % 12, still); cols[1].go(Math.round((t % 60) / step), still); cols[2].go(t >= 720 ? 1 : 0, still); }
    set(v, true); said = get();
    bin.add(function () { cols.forEach(function (c) { c.stop(); }); });
    /* a wheel built inside a closed dialog has no height yet, so place it again once it appears */
    if ('IntersectionObserver' in window) { var seen = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { seen.disconnect(); cols.forEach(function (c) { c.go(c.at, true); }); } }); seen.observe(el); bin.add(function () { seen.disconnect(); }); }
    E = S.entry(el, bin, o, { read: function () { return touched ? get() : null; }, form: function () { var t = get(); return touched ? pad(Math.floor(t / 60)) + ':' + pad(t % 60) : ''; }, message: 'Please choose a time.',
      restore: function () { touched = was; said = start; set(start, true); }, focus: function () { return cols[0].el; }, target: function () { return el; }, controls: function () { return cols.map(function (c) { return c.el; }); } });
    return E.join({ get value() { return touched ? get() : null; }, get: get, set: function (t) { said = mins(t); touched = true; set(said); E.write(); } });
  }

  S.timeWheel = timeWheel;
})();
