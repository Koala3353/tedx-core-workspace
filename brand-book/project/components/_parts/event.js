/* agendaFilter(filter, list)               the programme, one session at a time
   eventPhase(el, {opens, ends, onChange})  before, during and after the event
   printTicket(ticket)                      prints the ticket on a page of its own */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function $$(q, r) { return Array.prototype.slice.call(r.querySelectorAll(q)); }
  function say(text) {
    var d = document.getElementById('tx-live');
    if (!d) { d = document.createElement('div'); d.id = 'tx-live'; d.className = 'tx-sr'; d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); }
    d.textContent = ''; setTimeout(function () { d.textContent = text; }, 40);
  }
  function time(x) { return x == null ? null : new Date(x).getTime(); }
  function replay(el, name) { el.classList.remove(name); void el.offsetWidth; el.classList.add(name); }

  function agendaFilter(bar, list) {
    bar = $(bar); list = $(list); var bin = S.bin(bar, 'agendaFilter'), btns = $$('button', bar), rows = $$('li', list);
    function show(key, person) {
      var n = 0; btns.forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-show') || '') === key)); });
      rows.forEach(function (r) { r.hidden = !!key && r.getAttribute('data-session') !== key; r.classList.toggle('is-first', !r.hidden && n === 0); if (!r.hidden) n++; });
      if (person) say(n + (n === 1 ? ' item is' : ' items are') + ' shown.');
    }
    btns.forEach(function (b) { bin.on(b, 'click', function () { show(b.getAttribute('data-show') || '', true); }); });
    bin.add(function () { rows.forEach(function (r) { r.hidden = false; r.classList.remove('is-first'); }); }); show('');
    return { show: function (k) { show(k || ''); }, destroy: bin.destroy };
  }

  function eventPhase(el, o) {
    el = $(el); o = o || {}; var bin = S.bin(el, 'eventPhase'), now = null, fixed = null;
    function paint() {
      var t = Date.now(), p = fixed || (t < time(o.opens) ? 'before' : t < time(o.ends) ? 'during' : 'after'); if (p === now) return;
      var first = now === null; now = p; el.setAttribute('data-now', p); if (!first) { replay(el, 'is-changed'); if (o.onChange) o.onChange(p); }
    }
    if (!o.opens || !o.ends) throw new Error('eventPhase: please pass the time the doors open and the time the event ends.');
    var timer = setInterval(paint, 1000); bin.add(function () { clearInterval(timer); el.classList.remove('is-changed'); el.removeAttribute('data-now'); }); paint();
    return { get phase() { return now; }, preview: function (p) { fixed = p || null; paint(); }, destroy: bin.destroy };
  }

  /* A copy is printed by itself, in black on white, and removed when the print window closes. */
  function printTicket(t) {
    t = $(t); var page = document.createElement('div'), root = document.documentElement; page.className = 'tx-printout'; page.setAttribute('aria-hidden', 'true');
    var copy = t.cloneNode(true); copy.classList.remove('is-new'); copy.removeAttribute('id'); page.appendChild(copy); document.body.appendChild(page); root.classList.add('tx-printing');
    function done() { window.removeEventListener('afterprint', done); root.classList.remove('tx-printing'); page.remove(); }
    window.addEventListener('afterprint', done); window.print();
  }

  Object.assign(S, { agendaFilter: agendaFilter, eventPhase: eventPhase, printTicket: printTicket });
})();
