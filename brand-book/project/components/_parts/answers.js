/* guestRows(el, {min, max, title, onChange})   people added to and removed from one form
   review(el, {form | values, items, onEdit})   every answer with a Change button beside it
   savedLine(el, {form, save, wait})            "Saved at 2:14 PM" beside a long form
   typedDate(el, {name, min, max, required})    a date typed as day, month and year */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function $$(q, r) { return Array.prototype.slice.call(r.querySelectorAll(q)); }
  function say(text) {
    var d = document.getElementById('tx-live');
    if (!d) { d = document.createElement('div'); d.id = 'tx-live'; d.className = 'tx-sr'; d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); }
    d.textContent = ''; setTimeout(function () { d.textContent = text; }, 40);
  }

  /* The row comes from a <template> in the page, in which {n} stands for the number of the person.
     Rows are renumbered after a removal, so the server always receives guest_1, guest_2 and so on. */
  function guestRows(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'guestRows'), tpl = el.querySelector('template'), list = el.querySelector('.tx-guests__list'), add = el.querySelector('.tx-guests__add'), note = el.querySelector('.tx-guests__note');
    var min = o.min || 0, max = o.max || 5, rows = [], word = o.title || 'Guest';
    function number() {
      rows.forEach(function (r, i) {
        r.attrs.forEach(function (a) { a.node.setAttribute(a.name, a.raw.replace(/\{n\}/g, i + 1)); });
        r.texts.forEach(function (t) { t.node.nodeValue = t.raw.replace(/\{n\}/g, i + 1); });
        r.remove.hidden = rows.length <= min;
      });
      /* The fields point at their hints by id, so those are linked again after a new number. */
      add.disabled = rows.length >= max;
      if (note) note.textContent = rows.length >= max ? 'You have added the most people that one registration can hold.' : '';
    }
    function make(values) {
      var li = tpl.content.firstElementChild.cloneNode(true), r = { el: li, attrs: [], texts: [], fields: [] };
      [li].concat($$('*', li)).forEach(function (n) {
        Array.prototype.slice.call(n.attributes).forEach(function (a) { if (a.value.indexOf('{n}') > -1) r.attrs.push({ node: n, name: a.name, raw: a.value }); });
        Array.prototype.slice.call(n.childNodes).forEach(function (c) { if (c.nodeType === 3 && c.nodeValue.indexOf('{n}') > -1) r.texts.push({ node: c, raw: c.nodeValue }); });
      });
      r.remove = li.querySelector('.tx-guests__remove'); rows.push(r); number(); list.appendChild(li);
      r.fields = $$('.tx-tf', li).map(function (w) { var i = w.querySelector('.tx-tf__input'), m = i.getAttribute('data-empty'); return S.field(w, { emptyMessage: m || undefined }); });
      if (values) r.fields.forEach(function (f, i) { f.set(values[i] || ''); });
      r.remove.onclick = function () { remove(r, true); };
      return r;
    }
    function remove(r, person) {
      var at = rows.indexOf(r), had = r.fields.map(function (f) { return f.input.value; }), focus = person && r.el.contains(document.activeElement);
      rows.splice(at, 1); S.destroy(r.el); r.el.remove(); number();
      if (focus) { var to = rows[at] || rows[at - 1]; if (to && !to.remove.hidden) to.remove.focus(); else add.focus(); }
      if (person) {
        changed();
        if (had.some(function (v) { return v.trim(); })) S.toaster(word + ' ' + (at + 1) + ' has been removed.', { action: 'Undo', onAction: function () { if (rows.length >= max || !el.isConnected) return; make(had).fields[0].input.focus(); changed(); } });
        else say(word + ' ' + (at + 1) + ' has been removed.');
      }
    }
    function changed() { el.dispatchEvent(new Event('change', { bubbles: true })); if (o.onChange) o.onChange(rows.length); }
    function start() { rows.slice().forEach(function (r) { remove(r, false); }); while (rows.length < (o.start || min)) make(); }
    bin.on(add, 'click', function () {
      if (rows.length >= max) return; var r = make(); r.el.classList.add('is-new'); changed();
      if (r.fields[0]) r.fields[0].input.focus(); say(word + ' ' + rows.length + ' has been added.');
    });
    bin.onReset(el, start); bin.add(function () { rows.slice().forEach(function (r) { remove(r, false); }); });
    start(); number();
    return {
      el: el, get count() { return rows.length; },
      /* validateForm() reads this list each time, so people added later are checked as well. */
      rows: function () { return rows.reduce(function (a, r) { return a.concat(r.fields); }, []); },
      validate: function () { var ok = true; rows.forEach(function (r) { r.fields.forEach(function (f) { if (!f.validate()) ok = false; }); }); return ok; },
      add: function () { if (rows.length < max) make(); }, reset: start, destroy: bin.destroy
    };
  }

  /* items: [{ part: 'Your details' }, { name, label, format(value, all), empty }]
     The answers are read from the form each time update() runs, so they never fall behind. */
  function review(el, o) {
    el = $(el); o = o || {}; var bin = S.bin(el, 'review', true), form = o.form ? $(o.form) : null, last = {};
    function read() {
      if (!form) return typeof o.values === 'function' ? o.values() : (o.values || {});
      var all = {}; new FormData(form).forEach(function (v, k) { if (v instanceof File) v = v.name; if (v === '') return; all[k] = k in all ? [].concat(all[k], v) : v; }); return all;
    }
    function edit(item) {
      if (o.onEdit && o.onEdit(item.name) === false) return; if (!form) return;
      var c = form.elements[item.name]; if (c && c.length && !c.tagName) c = Array.prototype.filter.call(c, function (x) { return x.checked; })[0] || c[0];
      if (c && c.type === 'hidden') { var h = c.parentElement; while (h && !h._txEntry) h = h.parentElement; c = h ? h._txEntry.focus() : null; }
      if (!c) $$('[data-name]', form).some(function (n) { if (n.getAttribute('data-name') === item.name && n._txEntry) { c = n._txEntry.focus(); return true; } });
      if (c) { c.scrollIntoView({ block: 'center', behavior: S.reduced() ? 'auto' : 'smooth' }); c.focus({ preventScroll: true }); }
    }
    function update() {
      var all = read(), first = !el.firstChild, list = null; el.textContent = '';
      o.items.forEach(function (item) {
        if (item.part) { var h = document.createElement('h3'); h.className = 'tx-review__part'; h.textContent = item.part; el.appendChild(h); list = null; return; }
        if (!list) list = el.appendChild(document.createElement('dl'));
        var raw = all[item.name], none = raw == null || raw === '' || (Array.isArray(raw) && !raw.length), text = none ? (item.empty || 'Not given') : item.format ? item.format(raw, all) : [].concat(raw).join(', ');
        var row = document.createElement('div'); row.className = 'tx-review__row';
        row.innerHTML = '<dt></dt><dd></dd><dd class="tx-review__act"><button type="button" class="tx-review__edit">Change<span class="tx-sr"></span></button></dd>';
        row.children[0].textContent = item.label; row.children[1].textContent = text; if (none) row.children[1].className = 'tx-review__none';
        row.querySelector('.tx-sr').textContent = ' ' + item.label.toLowerCase(); row.querySelector('button').onclick = function () { edit(item); };
        if (!first && last[item.name] !== undefined && last[item.name] !== text) row.classList.add('is-changed');
        last[item.name] = text; list.appendChild(row);
      });
    }
    update();
    return { update: update, destroy: bin.destroy };
  }

  /* save(data) must return a promise. The line says "Saved" only after that promise succeeds. */
  function savedLine(el, o) {
    el = $(el); o = o || {}; var form = $(o.form), bin = S.bin(el, 'savedLine', true), timer = null, run = 0, dirty = false;
    if (typeof o.save !== 'function') throw new Error('savedLine: please pass save(data), which returns a promise.');
    el.classList.add('tx-saved');
    el.innerHTML = '<span class="tx-saved__mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d=""/></svg></span><span role="status"></span><button type="button" class="tx-saved__retry" hidden>Try again</button>';
    var text = el.querySelector('[role="status"]'), retry = el.querySelector('button'), path = el.querySelector('path');
    function set(state, words) { el.setAttribute('data-state', state); path.setAttribute('d', state === 'failed' ? 'M12 6v7M12 17.5v.1' : 'M5 12.5l4.5 4.5L19 7.5'); path.setAttribute('pathLength', '18'); if (state !== 'saved') path.removeAttribute('pathLength'); text.textContent = words; retry.hidden = state !== 'failed'; }
    function clock(d) { return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); }
    function save() {
      clearTimeout(timer); timer = null; dirty = false; var mine = ++run; set('saving', 'Saving your answers');
      return Promise.resolve().then(function () { return o.save(new FormData(form)); }).then(function () { if (mine === run) set('saved', 'Saved at ' + clock(new Date())); return true; },
        function () { if (mine === run) { dirty = true; set('failed', o.failed || 'Your latest answers have not been saved.'); } return false; });
    }
    function later() { dirty = true; clearTimeout(timer); timer = setTimeout(save, o.wait == null ? 900 : o.wait); }
    bin.on(form, 'input', later); bin.on(form, 'change', later);
    bin.on(retry, 'click', function () { var inside = document.activeElement === retry; save(); if (inside) { el.tabIndex = -1; el.focus(); } });
    bin.on(window, 'online', function () { if (el.getAttribute('data-state') === 'failed') save(); });
    bin.on(window, 'beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
    bin.add(function () { clearTimeout(timer); run++; });
    set('idle', o.idle || 'Your answers are saved as you go.');
    if (o.savedAt) set('saved', 'Saved at ' + clock(new Date(o.savedAt)));
    return { save: save, get unsaved() { return dirty; }, destroy: bin.destroy };
  }

  /* For dates that people know by heart, such as a birthday. A calendar would take dozens of presses. */
  function typedDate(el, o) {
    el = $(el); o = o || {}; var bin = S.bin(el, 'typedDate', true), host = el.querySelector('.tx-dob__parts') || el.appendChild(document.createElement('div')), E;
    host.className = 'tx-dob__parts';
    host.innerHTML = [['Day', 2, 'bday-day'], ['Month', 2, 'bday-month'], ['Year', 4, 'bday-year']].map(function (p) { return '<label class="tx-dob__part">' + p[0] + '<input type="text" inputmode="numeric" maxlength="' + p[1] + '"' + (o.birthday ? ' autocomplete="' + p[2] + '"' : ' autocomplete="off"') + '></label>'; }).join('');
    var box = $$('input', host), first = o.value || '', touched = false;
    var hint = el.querySelector('.tx-hint'); if (hint) { if (!hint.id) hint.id = 'tx-dob-' + Math.random().toString(36).slice(2, 8); el.setAttribute('aria-describedby', hint.id); }
    function nums() { return box.map(function (b) { return b.value.trim(); }); }
    function day(x) { var p = String(x).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); }
    function make() { var n = nums(); if (n.some(function (v) { return !/^\d+$/.test(v); }) || n[2].length !== 4) return null; var d = new Date(+n[2], +n[1] - 1, +n[0]); return d.getMonth() === +n[1] - 1 && d.getDate() === +n[0] ? d : null; }
    function pad(x) { return (x < 10 ? '0' : '') + x; }
    function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function words(d) { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }); }
    function wrong() {
      var n = nums(); if (!n.join('')) return '';
      var miss = ['day', 'month', 'year'].filter(function (_, i) { return !n[i]; });
      if (miss.length) return 'Please add the ' + miss.join(' and the ') + ' as well.';
      if (n.some(function (v) { return !/^\d+$/.test(v); })) return 'Please use numbers only, such as 17 4 2005.';
      if (+n[1] < 1 || +n[1] > 12) return 'Please enter a month between 1 and 12.';
      if (n[2].length !== 4) return 'Please enter the year in four digits, such as 2005.';
      var d = make(); if (!d) return 'That month does not have a day ' + (+n[0]) + ', so please check the date.';
      if (o.min && d < day(o.min)) return o.minMessage || 'Please enter a date on or after ' + words(day(o.min)) + '.';
      if (o.max && d > day(o.max)) return o.maxMessage || 'Please enter a date on or before ' + words(day(o.max)) + '.';
      return o.validate ? o.validate(d) || '' : '';
    }
    function bad() { var n = nums(); for (var i = 0; i < 3; i++) if (!/^\d+$/.test(n[i])) return box[i]; return +n[1] < 1 || +n[1] > 12 ? box[1] : n[2].length !== 4 ? box[2] : box[0]; }
    function put(v) { var p = v ? String(v instanceof Date ? iso(v) : v).split('-') : ['', '', '']; box[0].value = p[2] && +p[2]; box[1].value = p[1] && +p[1]; box[2].value = p[0]; }
    box.forEach(function (b) {
      bin.on(b, 'input', function () { E.changed(true); });
      bin.on(b, 'paste', function (e) {
        var t = (e.clipboardData || window.clipboardData).getData('text').trim(), m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t), n = /^(\d{1,2})[/. -](\d{1,2})[/. -](\d{4})$/.exec(t);
        if (!m && !n) return; e.preventDefault(); if (m) put(m[0]); else { box[0].value = +n[1]; box[1].value = +n[2]; box[2].value = n[3]; } E.changed();
      });
    });
    bin.on(host, 'focusout', function (e) { if (host.contains(e.relatedTarget)) return; if (nums().join('')) touched = true; if (touched) { var m = E.message(); E.setError(m); if (m) S.shake(host); } });
    var opts = Object.assign({}, o, { validate: wrong });
    E = S.entry(el, bin, opts, { read: make, form: function () { var d = make(); return d && !wrong() ? iso(d) : ''; }, restore: function () { touched = false; put(first); }, focus: bad, target: function () { return host; }, controls: function () { return box; }, message: 'Please enter the date.' });
    put(first);
    return E.join({ get value() { return wrong() ? null : make(); }, set: function (v) { put(v); E.write(); } });
  }

  Object.assign(S, { guestRows: guestRows, review: review, savedLine: savedLine, typedDate: typedDate });
})();
