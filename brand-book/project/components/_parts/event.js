/* registrationStatus(el, {opens, closes, left, few, waitlist, state, onChange})
   themeStatement(el)                       the theme in type that fills the screen
   agendaFilter(filter, list)               the programme, one session at a time
   eventPhase(el, {opens, ends, onChange})  before, during and after the event
   showMore(list, button, {step, load})     more speakers or talks, a few at a time
   search(el, {items, onSelect, empty})     speakers and talks as someone types
   privacyChoice(el, {id, onAccept, onDecline})   consent, asked once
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

  /* The state follows from the dates and the seats, so the page never contradicts the server. */
  function registrationStatus(el, o) {
    el = $(el); o = Object.assign({ few: 10 }, o); var bin = S.bin(el, 'registrationStatus'), now = null, was = el.getAttribute('data-state');
    function decide() {
      if (o.state) return o.state; var t = Date.now();
      if (o.opens && t < time(o.opens)) return 'soon'; if (o.closes && t >= time(o.closes)) return 'closed';
      if (o.left != null && o.left <= 0) return o.waitlist === false ? 'closed' : 'waitlist';
      return o.left != null && o.left <= o.few ? 'few' : 'open';
    }
    function paint() {
      if (o.left != null) $$('[data-left]', el).forEach(function (n) { n.textContent = Math.max(0, o.left) + (o.left === 1 ? ' seat' : ' seats'); });
      var s = decide(); if (s === now) return; var first = now === null; now = s; el.setAttribute('data-state', s);
      if (!first) { replay(el, 'is-changed'); var h = el.querySelector('[data-when="' + s + '"] h3'); if (h) say(h.textContent); if (o.onChange) o.onChange(s); }
    }
    var timer = setInterval(paint, 1000); bin.add(function () { clearInterval(timer); el.classList.remove('is-changed'); if (was) el.setAttribute('data-state', was); else el.removeAttribute('data-state'); }); paint();
    return { get state() { return now; }, update: function (n) { Object.assign(o, n); paint(); }, destroy: bin.destroy };
  }

  /* Without the helper the type is already large. With it, the longest line reaches the edge. */
  function themeStatement(el) {
    el = $(el); var bin = S.bin(el, 'themeStatement'), type = el.querySelector('.tx-theme__type'), lines = $$('.tx-theme__line', el), ro, io;
    lines.forEach(function (l, i) { l.style.setProperty('--i', i); }); el.style.setProperty('--n', lines.length);
    function fit() {
      var cs = getComputedStyle(el), w = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); if (w <= 0) return;
      var others = $$('p', el).reduce(function (a, p) { return a + p.offsetHeight + parseFloat(cs.rowGap || 0); }, 0), h = Math.max(window.innerHeight, 320) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - others;
      el.classList.add('is-fit'); type.style.fontSize = '100px';
      var widest = Math.max.apply(null, lines.map(function (l) { return l.getBoundingClientRect().width; }));
      var size = Math.min(100 * w / widest, h / (lines.length * 0.96)); if (size < 32) { el.classList.remove('is-fit'); size = 32; }
      type.style.fontSize = Math.floor(size) + 'px';
    }
    fit(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (type.isConnected) fit(); });
    if (window.ResizeObserver) { var width = 0; ro = new ResizeObserver(function () { if (el.clientWidth !== width) { width = el.clientWidth; fit(); } }); ro.observe(el); }
    function show() { el.classList.add('is-in'); }
    if (!S.reduced() && window.IntersectionObserver) { el.classList.add('is-ready'); io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { requestAnimationFrame(show); io.disconnect(); } }, { threshold: 0.2 }); io.observe(el); }
    bin.add(function () { if (ro) ro.disconnect(); if (io) io.disconnect(); el.classList.remove('is-fit', 'is-ready', 'is-in'); type.style.fontSize = ''; });
    return { fit: fit, replay: function () { if (S.reduced()) return; el.classList.add('is-ready'); el.classList.remove('is-in'); void el.offsetWidth; requestAnimationFrame(show); }, destroy: bin.destroy };
  }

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

  /* Items already on the page are revealed. With load(count), which returns a promise of new
     elements, they are fetched instead, and an empty or short answer ends the list. */
  function showMore(list, btn, o) {
    list = $(list); btn = $(btn); o = Object.assign({ step: 6 }, o); var bin = S.bin(btn, 'showMore'), note = o.note ? $(o.note) : null, busy = false, noun = o.noun || 'items';
    function kids() { return Array.prototype.slice.call(list.children); }
    function hidden() { return kids().filter(function (k) { return k.hidden; }); }
    function total() { return o.total || (o.load ? null : kids().length); }
    function paint(end) {
      var shown = kids().length - hidden().length, all = total(); if (note) note.textContent = end ? 'All ' + shown + ' ' + noun + ' are shown.' : all ? shown + ' of ' + all + ' ' + noun + ' are shown.' : '';
      btn.hidden = !!end;
    }
    function reveal(items, end) {
      items.forEach(function (n, i) { n.hidden = false; n.style.setProperty('--i', i); replay(n, 'is-more'); });
      var f = items[0] && (items[0].matches('a[href], button') ? items[0] : items[0].querySelector('a[href], button'));
      if (items[0]) { if (!f) { f = items[0]; f.tabIndex = -1; } f.focus({ preventScroll: true }); }
      paint(end); say(items.length + ' more ' + noun + ' are shown.');
    }
    function fail() { if (note) note.textContent = 'The next ' + noun + ' could not be loaded. Please try again.'; }
    function more() {
      if (busy) return; var next = hidden();
      if (next.length || !o.load) { var last = next.length <= o.step; reveal(next.slice(0, o.step), last && !o.load); return; }
      busy = true; btn.setAttribute('aria-busy', 'true');
      Promise.resolve().then(function () { return o.load(kids().length); }).then(function (items) { items = items || []; items.forEach(function (n) { list.appendChild(n); }); reveal(items, items.length < o.step || (o.total && kids().length >= o.total)); }, fail).then(function () { busy = false; btn.removeAttribute('aria-busy'); });
    }
    var before = kids().filter(function (k) { return k.hidden; });
    if (!o.load) kids().forEach(function (k, i) { k.hidden = i >= (o.start || o.step); });
    bin.on(btn, 'click', more); bin.add(function () { btn.hidden = false; kids().forEach(function (k) { k.hidden = before.indexOf(k) > -1; k.classList.remove('is-more'); }); });
    paint(!o.load && !hidden().length);
    return { more: more, destroy: bin.destroy };
  }

  /* Accents are ignored, so "Pena" also finds "Peña". Every word must appear somewhere in the entry. */
  function plain(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); }
  function marked(text, words) {
    var out = document.createDocumentFragment(), chars = Array.from(String(text)), flat = '', at = [];
    chars.forEach(function (c, i) { plain(c).split('').forEach(function (x) { flat += x; at.push(i); }); });
    var hit = []; words.forEach(function (w) { var i = -1; while ((i = flat.indexOf(w, i + 1)) > -1) for (var j = i; j < i + w.length; j++) hit[at[j]] = true; });
    for (var i = 0; i < chars.length;) { var on = !!hit[i], s = ''; while (i < chars.length && !!hit[i] === on) s += chars[i++]; var n = on ? document.createElement('mark') : null; if (n) { n.textContent = s; out.appendChild(n); } else out.appendChild(document.createTextNode(s)); }
    return out;
  }
  function search(el, o) {
    el = $(el); o = o || {}; var bin = S.bin(el, 'search'), input = el.querySelector('input'), clear = el.querySelector('.tx-search__clear'), count = el.querySelector('.tx-search__count'), out = el.querySelector('.tx-search__out'), items = o.items || [], timer, start = count.textContent;
    function links() { return $$('a', out); }
    function paint() {
      var q = plain(input.value).trim(), words = q ? q.split(/\s+/) : []; clear.hidden = !input.value; out.textContent = '';
      if (!words.length) { count.textContent = start; return; }
      var found = items.filter(function (x) { var t = plain([x.title, x.note, x.group].concat(x.words || []).join(' ')); return words.every(function (w) { return t.indexOf(w) > -1; }); }), groups = [];
      found.forEach(function (x) { var g = groups.filter(function (y) { return y.name === (x.group || ''); })[0]; if (!g) groups.push(g = { name: x.group || '', list: [] }); g.list.push(x); });
      groups.forEach(function (g) {
        if (g.name) { var h = document.createElement('h3'); h.textContent = g.name; out.appendChild(h); }
        var ul = document.createElement('ul'); g.list.forEach(function (x) {
          var li = document.createElement('li'), a = document.createElement('a'), b = document.createElement('b'), s = document.createElement('span'); a.href = x.href || '#';
          b.appendChild(marked(x.title, words)); a.appendChild(b); if (x.note) { s.appendChild(marked(x.note, words)); a.appendChild(s); }
          a.onclick = function (e) { if (o.onSelect && o.onSelect(x) === false) e.preventDefault(); }; li.appendChild(a); ul.appendChild(li);
        }); out.appendChild(ul);
      });
      count.textContent = found.length ? found.length + (found.length === 1 ? ' result' : ' results') + ' for "' + input.value.trim() + '"' : (o.empty || 'Nothing matches "{q}". Please check the spelling or try a shorter word.').replace('{q}', input.value.trim());
    }
    count.setAttribute('role', 'status');
    bin.on(input, 'input', function () { clear.hidden = !input.value; clearTimeout(timer); timer = setTimeout(paint, 120); });
    bin.on(clear, 'click', function () { input.value = ''; paint(); input.focus(); });
    bin.on(el, 'keydown', function (e) {
      var l = links(), i = l.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' && l.length) { e.preventDefault(); l[Math.min(i + 1, l.length - 1)].focus(); }
      else if (e.key === 'ArrowUp' && i > -1) { e.preventDefault(); (i ? l[i - 1] : input).focus(); }
      else if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; paint(); input.focus(); }
    });
    if (input.form) bin.on(input.form, 'submit', function (e) { e.preventDefault(); clearTimeout(timer); paint(); });
    bin.add(function () { clearTimeout(timer); out.textContent = ''; count.textContent = start; }); paint();
    return { set: function (list) { items = list; paint(); }, find: function (q) { input.value = q; paint(); }, destroy: bin.destroy };
  }

  /* Tracking must wait for onAccept. Change the id when the purpose changes, so that people are asked again. */
  function privacyChoice(el, o) {
    el = $(el); o = o || {}; var bin = S.bin(el, 'privacyChoice'), key = 'tx-privacy-' + (o.id || 'choice'), value = null, from = null;
    try { value = localStorage.getItem(key); } catch (e) { /* private browsing: the question returns on the next visit */ }
    function tell(v) { if (v === 'yes') { if (o.onAccept) o.onAccept(); } else if (o.onDecline) o.onDecline(); }
    function choose(v) { value = v; try { localStorage.setItem(key, v); } catch (e) { /* see above */ } var inside = el.contains(document.activeElement); el.hidden = true; if (inside && from && from.isConnected) from.focus(); tell(v); say('Your choice has been saved.'); }
    bin.on(el, 'click', function (e) { var b = e.target.closest('[data-choice]'); if (b) choose(b.getAttribute('data-choice')); });
    el.hidden = value === 'yes' || value === 'no'; if (el.hidden) tell(value);
    return { get value() { return value; }, open: function () { from = document.activeElement; el.hidden = false; var b = el.querySelector('[data-choice]'); if (b) b.focus(); }, destroy: bin.destroy };
  }

  /* A copy is printed by itself, in black on white, and removed when the print window closes. */
  function printTicket(t) {
    t = $(t); var page = document.createElement('div'), root = document.documentElement; page.className = 'tx-printout'; page.setAttribute('aria-hidden', 'true');
    var copy = t.cloneNode(true); copy.classList.remove('is-new'); copy.removeAttribute('id'); page.appendChild(copy); document.body.appendChild(page); root.classList.add('tx-printing');
    function done() { window.removeEventListener('afterprint', done); root.classList.remove('tx-printing'); page.remove(); }
    window.addEventListener('afterprint', done); window.print();
  }

  Object.assign(S, { registrationStatus: registrationStatus, themeStatement: themeStatement, agendaFilter: agendaFilter, eventPhase: eventPhase, showMore: showMore, search: search, privacyChoice: privacyChoice, printTicket: printTicket });
})();
