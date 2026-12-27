/* shake(el): a clear side-to-side shake for a field that is wrong, plus a short buzz on
   phones that support it. Under reduced motion the outline pulses instead of moving.
   validateForm(form, {fields, groups, summary, noun}): checks a whole form on submit. */
(function () {
  var S = window.TEDxStage;
  var ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.3v.2"/></svg>';
  var seq = 0;
  function $(x) { return typeof x === 'string' ? document.querySelector(x) : x; }

  function shake(el) {
    el = $(el); if (!el) return;
    el.classList.remove('tx-shake'); void el.offsetWidth; el.classList.add('tx-shake');
    el.addEventListener('animationend', function done() { el.classList.remove('tx-shake'); el.removeEventListener('animationend', done); });
    if (!S.reduced() && navigator.vibrate && window.matchMedia && matchMedia('(pointer: coarse)').matches) { try { navigator.vibrate([18, 40, 18]); } catch (e) { /* not allowed here */ } }
  }

  /* Error line under a group (radio cards, a consent box, a select). */
  function groupError(host, focusEl, msg) {
    /* A checkbox row is a flex label, so its error goes underneath it rather than inside. */
    var after = host.matches('label'), nx = host.nextElementSibling;
    var old = after ? (nx && nx.classList.contains('tx-err') ? nx : null) : host.querySelector(':scope > .tx-err');
    if (!msg) { if (old) old.remove(); host.removeAttribute('data-invalid'); if (focusEl) { focusEl.removeAttribute('aria-invalid'); if (old) { var left = (focusEl.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (x) { return x && x !== old.id; }).join(' '); if (left) focusEl.setAttribute('aria-describedby', left); else focusEl.removeAttribute('aria-describedby'); } } return false; }
    if (!old) { old = document.createElement('p'); old.className = 'tx-err'; old.id = 'tx-gerr-' + (++seq); old.innerHTML = ALERT + '<span></span>'; if (after) host.insertAdjacentElement('afterend', old); else host.appendChild(old); }
    old.querySelector('span').textContent = msg;
    host.setAttribute('data-invalid', '');
    if (focusEl) { focusEl.setAttribute('aria-invalid', 'true'); var d = focusEl.getAttribute('aria-describedby') || ''; if (d.indexOf(old.id) < 0) focusEl.setAttribute('aria-describedby', (d + ' ' + old.id).trim()); }
    return true;
  }

  /* fields: what field(), a picker, guestRows() or fileDrop() returned.
     groups: [{ el, message, check(el) -> bool, focus(el) -> element, shake(el) -> element }]
     Built-in kinds by markup: anything enhanced by this library, a fieldset of radios, a required
     checkbox, or a wrapper around a native control. Pickers marked required are found by themselves. */
  function kindOf(g) {
    var el = $(g.el), E = el._txEntry;
    /* Every picker, stepper, code field and file drop from this library brings its own check. */
    if (E) return { el: el, entry: E, ok: function () { return !E.message(g.must); }, get focus() { return E.focus(); }, get target() { return E.target(); }, get text() { return g.message && E.message(true) ? g.message : E.message(g.must); } };
    if (g.check) return { el: el, ok: function () { return g.check(el); }, focus: g.focus ? g.focus(el) : el, target: g.shake ? g.shake(el) : el };
    if (el.querySelector('input[type="radio"]')) return { el: el, ok: function () { return !!el.querySelector('input:checked'); }, focus: el.querySelector('input'), target: el.querySelector('.tx-rcards') || el };
    if (el.matches('.tx-check') || el.querySelector('input[type="checkbox"]')) { var cb = el.querySelector('input[type="checkbox"]'); return { el: el, ok: function () { return cb.checked; }, focus: cb, target: el.querySelector('.tx-check__box') || el }; }
    var native = el.matches('select, input, textarea') ? el : el.querySelector('select, input:not([type="hidden"]), textarea');
    if (!native) throw new Error('validateForm: this group has no control to check, so please give it a check(el) function.');
    return { el: el, ok: function () { return !!native.value; }, focus: el.querySelector('[role="combobox"]') || native, target: el.querySelector('.tx-pk-trigger') || native };
  }

  function validateForm(form, o) {
    form = $(form); o = o || {};
    var bin = S.bin(form, 'validateForm'), listed = (o.groups || []).map(function (g) { return Object.assign({ must: true }, g); }), own = [], people = [];
    (o.fields || []).forEach(function (f) { if (f.rows) people.push(f); else if (f.input) own.push(f); else listed.push({ el: f.el, must: false }); });
    [].forEach.call(form.querySelectorAll('*'), function (n) { if (n._txEntry && n._txEntry.required() && !listed.some(function (g) { return $(g.el) === n; })) listed.push({ el: n }); });
    var groups = listed.map(function (g) { var k = kindOf(g); k.message = g.message; k.label = g.label; return k; });
    /* guestRows() can gain and lose fields, so its list is read again each time. */
    function every() { return people.reduce(function (a, g) { return a.concat(g.rows()); }, own); }
    function order(a, b) { return a === b ? 0 : a.compareDocumentPosition(b) & 4 ? -1 : 1; }
    var sum = o.summary ? $(o.summary) : null, tried = false;
    function check(g) { var m = g.ok() ? '' : g.text || g.message; if (g.entry) return g.entry.setError(m); return groupError(g.el, g.focus, m); }
    /* Once someone has tried to submit, each group clears its error the moment it is fixed. */
    groups.forEach(function (g) {
      ['change', 'click', 'keyup'].forEach(function (ev) { bin.on(g.el, ev, function () { if (tried) setTimeout(function () { check(g); update(); }, 0); }); });
    });
    /* Fields clear their own error a moment after a change or blur, so the summary waits for them. */
    ['focusout', 'input', 'change'].forEach(function (ev) { bin.on(form, ev, function () { if (tried) setTimeout(update, 150); }); });
    /* A reset clears every message as well as every answer. */
    bin.onReset(form, function () { tried = false; groups.forEach(function (g) { if (g.entry) g.entry.setError(''); else groupError(g.el, g.focus, ''); }); update(); });
    function problems() {
      var out = [];
      every().forEach(function (f) { var w = f.input.closest('.tx-tf'); if (w && w.hasAttribute('data-invalid')) out.push({ el: f.input, text: labelOf(w) }); });
      groups.forEach(function (g) { if (g.el.hasAttribute('data-invalid')) out.push({ el: g.focus, text: g.label || labelOf(g.el) }); });
      return out.sort(function (a, b) { return order(a.el, b.el); });
    }
    /* The summary names each field by its label, so it stays short on a phone. */
    function labelOf(el) {
      var by = (el.getAttribute('aria-labelledby') || '').split(' ')[0];
      var l = el.querySelector('.tx-tf__label') || (by && document.getElementById(by)) || el.querySelector(':scope > legend');
      if (!l) { var s = el.querySelector('select, input'); l = s && s.id ? document.querySelector('label[for="' + s.id + '"]') : null; }
      if (!l && el.closest('.tx-field')) l = el.closest('.tx-field').querySelector('label, .tx-label');
      return l ? l.textContent.trim() : 'This field';
    }
    function update() {
      if (!sum) return;
      var p = problems();
      if (!p.length) { sum.hidden = true; return; }
      var n = p.length;
      sum.innerHTML = ALERT + '<div><b>' + (n === 1 ? 'One field requires' : n + ' fields require') + ' attention</b> before we can ' + (o.noun || 'send this') + '. Please review the following:<ul>' +
        p.map(function (x, i) { return '<li><a href="#" data-i="' + i + '"></a></li>'; }).join('') + '</ul></div>';
      Array.prototype.forEach.call(sum.querySelectorAll('a'), function (a, i) {
        a.textContent = p[i].text || 'This field';
        a.onclick = function (e) { e.preventDefault(); p[i].el.focus(); };
      });
      sum.hidden = false;
    }
    return {
      /* Returns true when everything is fine. Otherwise it shakes every broken control,
         shows the summary and moves focus to the first problem. */
      check: function () {
        tried = true;
        var bad = [];
        every().forEach(function (f) { if (!f.validate()) bad.push({ focus: f.input, target: f.input.closest('.tx-tf') ? f.input.closest('.tx-tf').querySelector('.tx-tf__box') : f.input }); });
        groups.forEach(function (g) { if (check(g)) bad.push({ focus: g.focus, target: g.target }); });
        if (o.extra) o.extra().forEach(function (x) { bad.push(x); });
        update(); bad.sort(function (a, b) { return order(a.focus || a.target, b.focus || b.target); });
        if (!bad.length) return true;
        bad.forEach(function (b, i) { setTimeout(function () { shake(b.target); }, i * 40); });
        if (bad[0].focus) bad[0].focus.focus({ preventScroll: false });
        return false;
      },
      update: update, destroy: bin.destroy
    };
  }

  Object.assign(S, { shake: shake, validateForm: validateForm, groupError: groupError });
})();
