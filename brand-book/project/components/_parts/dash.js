/* Dashboard helpers.
   chart(el)                       draws the bars in once, and swaps the picture for its table
   columns(el, { label, series, points })   a column chart inside a .tx-chart; points: [{ label, values: [n, n] }]
   checklist(el, { onChange })     keeps the count and the bar in step with the boxes
   saveBar(bar, form, { onSave })  appears when an answer changes; onSave returns a promise
   multiChoice(el, { empty, onChange })     a dropdown of checkboxes that states what is chosen */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function all(q, r) { return [].slice.call(r.querySelectorAll(q)); }
  function add(to, tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; to.appendChild(n); return n; }

  function chart(el) {
    el = $(el);
    var bin = S.bin(el, 'chart'), btn = el.querySelector('.tx-chart__swap'), plot = el.querySelector('.tx-chart__plot'), table = el.querySelector('.tx-table'), word = btn && btn.textContent;
    function show(asTable) { plot.hidden = asTable; table.hidden = !asTable; btn.setAttribute('aria-pressed', String(asTable)); }
    if (btn && plot && table) { show(false); bin.on(btn, 'click', function () { show(table.hidden); }); btn.textContent = word; }
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (e) { if (e[0].isIntersecting) { el.classList.add('is-drawn'); io.disconnect(); } }, { threshold: 0.2 });
      io.observe(el); bin.add(function () { io.disconnect(); });
    }
    bin.add(function () { el.classList.remove('is-drawn'); });
    return { showTable: function (on) { show(on !== false); }, destroy: bin.destroy };
  }

  function columns(el, o) {
    el = $(el);
    var bin = S.bin(el, 'columns', true), top = Math.max.apply(null, o.points.map(function (p) { return Math.max.apply(null, p.values); }).concat(1));
    var step = Math.pow(10, Math.floor(Math.log(top) / Math.LN10)), max = [1, 2, 4, 5, 10].map(function (k) { return k * step; }).filter(function (m) { return m >= top; })[0];
    if (max < 2) max = 2;
    el.textContent = ''; el.className = 'tx-cols'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', o.label);
    var y = add(el, 'div', 'tx-cols__y'); y.setAttribute('aria-hidden', 'true');
    [max, max / 2, 0].forEach(function (n) { add(y, 'span', '', n); });
    var p = add(el, 'div', 'tx-cols__p'), x = add(el, 'div', 'tx-cols__x'); x.setAttribute('aria-hidden', 'true');
    o.points.forEach(function (pt, i) {
      var said = pt.label + ': ' + pt.values.map(function (v, k) { return v + ' ' + o.series[k].toLowerCase(); }).join(', ');
      var g = add(p, 'div', 'tx-cols__g'); g.tabIndex = 0; g.setAttribute('role', 'img'); g.setAttribute('aria-label', said); g.setAttribute('data-tip', said);
      pt.values.forEach(function (v, k) { var b = add(g, 'i'); b.style.cssText = '--c:var(--c' + (k + 1) + ');--v:' + v / max * 100 + '%;--i:' + i; });
      add(x, 'span', '', pt.label);
    });
    var tip = S.tooltip(el); bin.add(tip.destroy);
    return { destroy: bin.destroy };
  }

  function checklist(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'checklist'), say = el.querySelector('[data-count]'), bar = el.querySelector('.tx-todo__bar i');
    function paint() {
      var boxes = all('input[type=checkbox]', el), done = boxes.filter(function (b) { return b.checked; }).length;
      if (say) say.textContent = done + ' of ' + boxes.length + ' done';
      if (bar) bar.style.setProperty('--v', boxes.length ? done / boxes.length : 0);
      return { done: done, total: boxes.length };
    }
    bin.on(el, 'change', function (e) { var c = paint(); if (o.onChange) o.onChange(e.target, c); });
    bin.onReset(el, paint); paint();
    return { refresh: paint, destroy: bin.destroy };
  }

  function saveBar(bar, form, o) {
    bar = $(bar); form = $(form); o = o || {};
    var bin = S.bin(bar, 'saveBar'), save = bar.querySelector('[data-save]'), undo = bar.querySelector('[data-discard]'), msg = bar.querySelector('p'), was = msg.textContent, busy = false, first = read();
    function read() { return JSON.stringify(Array.from(new FormData(form)).map(function (x) { return [x[0], x[1] && x[1].name || String(x[1])]; })); }
    function dirty() { return read() !== first; }
    function paint() { var on = dirty() || busy; if (on) bar.setAttribute('data-open', ''); else bar.removeAttribute('data-open'); if (!busy) msg.textContent = was; }
    function run() {
      if (busy || !dirty()) return; busy = true; var sent = read();
      S.morph(save, Promise.resolve(o.onSave ? o.onSave(new FormData(form)) : null), { doneLabel: 'Saved' }).then(function () { first = sent; busy = false; paint(); }, function () { busy = false; paint(); msg.textContent = o.failed || 'Your changes were not saved. Please try again.'; });
    }
    ['input', 'change'].forEach(function (n) { bin.on(form, n, function () { setTimeout(paint, 0); }); });
    bin.on(form, 'submit', function (e) { e.preventDefault(); run(); });
    bin.on(save, 'click', run); if (undo) bin.on(undo, 'click', function () { form.reset(); });
    bin.onReset(form, paint);
    bin.on(window, 'beforeunload', function (e) { if (dirty()) e.preventDefault(); });
    paint();
    return { dirty: dirty, save: run, destroy: bin.destroy };
  }

  function multiChoice(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'multiChoice'), btn = el.querySelector('button'), list = el.querySelector('.tx-multi__list'), val = el.querySelector('.tx-pk-trigger__val');
    function chosen() { return all('input:checked', list).map(function (i) { return i.value; }); }
    function paint() {
      var n = all('input', list), on = n.filter(function (i) { return i.checked; }).map(function (i) { return i.closest('label').textContent.trim(); });
      val.textContent = !on.length ? (o.empty || 'None') : on.length === n.length && o.all ? o.all : on.join(', ');
      val.classList.toggle('is-empty', !on.length);
    }
    var pop = S.popover(btn, list, { placement: 'bottom-start' }); bin.add(pop.destroy);
    bin.on(btn, 'click', function () { list.style.width = Math.max(220, btn.offsetWidth) + 'px'; });
    bin.on(list, 'change', function () { paint(); if (o.onChange) o.onChange(chosen()); });
    bin.onReset(el, paint); paint();
    return { get value() { return chosen(); }, open: pop.open, close: pop.close, destroy: bin.destroy };
  }

  Object.assign(S, { chart: chart, columns: columns, checklist: checklist, saveBar: saveBar, multiChoice: multiChoice });
})();
