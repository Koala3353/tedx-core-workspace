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

  Object.assign(S, { typedDate: typedDate });
})();
