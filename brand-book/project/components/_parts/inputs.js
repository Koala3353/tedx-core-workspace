
/* Inputs: field, counter, phone, segmented, stepper, slider, rating, otp, resend, fileDrop,
   magnetic, hold, copyButton, burst, scramble, wordRoll, odometer. */
(function () {
  var S = window.TEDxStage;
  function $(sel, root) { return typeof sel === 'string' ? (root || document).querySelector(sel) : sel; }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  var uid = 0;
  function id(prefix) { uid += 1; return 'tx-' + prefix + '-' + uid; }
  function live(msg) {
    var d = document.getElementById('tx-live');
    if (!d) { d = document.createElement('div'); d.id = 'tx-live'; d.className = 'tx-sr'; d.setAttribute('aria-live', 'polite'); document.body.appendChild(d); }
    d.textContent = ''; setTimeout(function () { d.textContent = msg; }, 30);
  }
  var ICON_ALERT = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.3v.2"/></svg>';
  var ICON_TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="18" d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  /* Shared amber error under a field wrapper. Returns true when an error is shown. */
  function setError(wrap, input, msg, nudge) {
    var old = wrap.querySelector(':scope > .tx-err');
    var hint = wrap.getAttribute('data-hint-id');
    if (!msg) {
      if (old) old.remove();
      wrap.removeAttribute('data-invalid'); input.removeAttribute('aria-invalid');
      if (hint) input.setAttribute('aria-describedby', hint); else input.removeAttribute('aria-describedby');
      return false;
    }
    var p = old;
    if (!p) { p = document.createElement('p'); p.className = 'tx-err'; p.id = id('err'); p.innerHTML = ICON_ALERT + '<span></span>'; wrap.appendChild(p); }
    if (p.querySelector('span').textContent !== msg) p.querySelector('span').textContent = msg;
    wrap.setAttribute('data-invalid', ''); input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', (hint ? hint + ' ' : '') + p.id);
    if (nudge) (S.shake || S.nudge)(wrap.querySelector('.tx-tf__box') || input);
    return true;
  }

  /* field(wrapper, {validate(value) -> message, required, label}): floating label, clear button,
     show toggle, a green tick for valid emails, and amber errors shown only after blur. */
  function field(wrap, o) {
    wrap = $(wrap); o = o || {};
    var bin = S.bin(wrap, 'field');
    var input = wrap.querySelector('.tx-tf__input'), box = wrap.querySelector('.tx-tf__box');
    var clear = wrap.querySelector('.tx-tf__clear'), show = wrap.querySelector('.tx-tf__show');
    var hint = wrap.querySelector('.tx-hint'), touched = false;
    if (hint) { if (!hint.id) hint.id = id('hint'); wrap.setAttribute('data-hint-id', hint.id); input.setAttribute('aria-describedby', hint.id); }
    if (!input.placeholder) input.placeholder = ' ';
    var name = (wrap.querySelector('.tx-tf__label') || {}).textContent || 'field';
    if (clear) clear.setAttribute('aria-label', 'Clear ' + name.toLowerCase());
    function check() {
      var v = input.value.trim(), msg = '';
      if (input.matches(':disabled')) return '';
      if (o.validate) msg = o.validate(v) || '';
      else if (!v && (o.required || input.required)) msg = o.emptyMessage || 'Please complete this field to continue.';
      else if (v && input.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) msg = 'Please enter a complete email address, such as name@example.com.';
      return msg;
    }
    function sync() {
      var has = input.value.length > 0;
      wrap.classList.toggle('is-float', has || wrap.hasAttribute('data-float'));
      if (clear) clear.hidden = !has || input.disabled || input.readOnly;
      if (input.type === 'email' || wrap.hasAttribute('data-tick')) {
        var good = has && !check();
        if (good !== wrap.hasAttribute('data-valid')) { if (good) { wrap.setAttribute('data-valid', ''); if (input.type === 'email') live('The email address is valid.'); } else wrap.removeAttribute('data-valid'); }
      }
      if (touched) setError(wrap, input, check(), false);
    }
    bin.on(input, 'input', sync);
    bin.on(wrap, 'focusout', function (e) {
      if (e.relatedTarget && wrap.contains(e.relatedTarget)) return;
      if (!input.value && !touched && !(o.required || input.required)) return;
      setTimeout(function () {
        if (wrap.contains(document.activeElement)) return;
        touched = true; var msg = check(); var had = wrap.hasAttribute('data-invalid');
        setError(wrap, input, msg, !!msg && !had);
      }, 0);
    });
    if (clear) bin.on(clear, 'click', function () { input.value = ''; input.dispatchEvent(new Event('input', { bubbles: true })); input.focus(); });
    if (show) {
      show.setAttribute('aria-pressed', 'false');
      bin.on(show, 'click', function () {
        var on = input.type === 'password'; input.type = on ? 'text' : 'password';
        show.setAttribute('aria-pressed', on); show.textContent = on ? 'Hide' : 'Show'; input.focus();
      });
    }
    if (box) bin.on(box, 'pointerdown', function (e) { if (e.target === box) { e.preventDefault(); input.focus(); } });
    function clean() { touched = false; sync(); setError(wrap, input, '', false); }
    function disable(on) { input.disabled = on !== false; wrap.classList.toggle('is-disabled', input.disabled); if (input.disabled) setError(wrap, input, '', false); sync(); }
    if (input.disabled) wrap.classList.add('is-disabled');
    sync(); bin.onReset(wrap, clean);
    return { el: wrap, input: input, set: function (v) { input.value = v; sync(); }, setError: function (m) { touched = !!m || touched; setError(wrap, input, m || '', !!m); }, disable: disable, destroy: bin.destroy,
      validate: function () { touched = true; var m = check(); setError(wrap, input, m, !!m); return !m; }, reset: function () { input.value = ''; clean(); } };
  }

  /* counter(textarea, {max}): a live "n of max" count that turns amber near the limit,
     nudges when you go over, and grows the textarea with its content. */
  function counter(ta, o) {
    ta = $(ta); o = o || {};
    var bin = S.bin(ta, 'counter');
    var max = o.max || +ta.getAttribute('data-max') || 280, wrap = ta.closest('.tx-tf') || ta.parentNode;
    var c = wrap.querySelector('.tx-tf__count');
    if (!c) { c = document.createElement('p'); c.className = 'tx-tf__count'; wrap.appendChild(c); }
    c.setAttribute('aria-hidden', 'true');
    var sr = document.createElement('span'); sr.className = 'tx-sr'; sr.setAttribute('aria-live', 'polite'); wrap.appendChild(sr);
    var wasOver = false, lastBand = 0;
    function grow() { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; }
    function upd() {
      var n = ta.value.length, left = max - n, near = left <= Math.max(20, Math.round(max * 0.1));
      c.textContent = left >= 0 ? n + ' of ' + max : Math.abs(left) + ' over the limit';
      c.classList.toggle('is-near', near && left >= 0); c.classList.toggle('is-over', left < 0);
      var band = left < 0 ? 3 : left <= 10 ? 2 : near ? 1 : 0;
      if (band !== lastBand) { sr.textContent = band === 3 ? 'You are ' + Math.abs(left) + ' characters over the limit.' : band ? left + ' characters left.' : ''; lastBand = band; }
      if (left < 0 && !wasOver) S.nudge(c);
      wasOver = left < 0;
      grow();
    }
    bin.on(ta, 'input', upd); bin.on(window, 'resize', grow);
    upd(); bin.onReset(ta, upd); bin.add(function () { sr.remove(); });
    return { destroy: bin.destroy, over: function () { return ta.value.length > max; } };
  }

  /* phone(input): formats a Philippine mobile number as "917 123 4567" while you type. */
  function phone(input, o) {
    input = $(input); o = o || {};
    var bin = S.bin(input, 'phone');
    input.setAttribute('inputmode', 'numeric'); input.setAttribute('autocomplete', 'tel-national');
    function fmt(d) { return d.length > 6 ? d.slice(0, 3) + ' ' + d.slice(3, 6) + ' ' + d.slice(6) : d.length > 3 ? d.slice(0, 3) + ' ' + d.slice(3) : d; }
    bin.on(input, 'input', function () {
      var pos = input.selectionStart || 0, before = input.value.slice(0, pos).replace(/\D/g, '').length;
      var d = input.value.replace(/\D/g, '');
      if (d.indexOf('63') === 0 && d.length > 10) d = d.slice(2);
      if (d.charAt(0) === '0') d = d.slice(1);
      d = d.slice(0, 10);
      var out = fmt(d); input.value = out;
      var i = 0, seen = 0; while (i < out.length && seen < before) { if (/\d/.test(out[i])) seen++; i++; }
      try { input.setSelectionRange(i, i); } catch (e) {}
    });
    /* The two messages can be replaced through o.text, for example for a form in another language. */
    var text = Object.assign({ empty: 'Please enter your mobile number.', wrong: 'Please enter all 10 digits after +63, such as 917 123 4567.' }, o.text);
    return {
      /* The number as it should be stored, for example +639171234567, or an empty string. */
      full: function () { var d = input.value.replace(/\D/g, ''); return d ? '+63' + d : ''; }, destroy: bin.destroy,
      digits: function () { return input.value.replace(/\D/g, ''); },
      check: function (v) { var d = (v == null ? input.value : v).replace(/\D/g, ''); if (!d) return (o.required === false ? '' : text.empty); return /^9\d{9}$/.test(d) ? '' : text.wrong; }
    };
  }

  /* segmented(fieldset): radios drawn as a segmented control with a sliding pill. */
  function segmented(root) {
    root = $(root);
    var bin = S.bin(root, 'segmented', true); var pill = root.querySelector('.tx-seg__pill'), placed = false;
    if (!pill) { pill = document.createElement('span'); pill.className = 'tx-seg__pill'; pill.setAttribute('aria-hidden', 'true'); root.insertBefore(pill, root.firstChild); }
    function place() {
      var on = root.querySelector('input:checked'); if (!on) { pill.style.opacity = '0'; return; }
      var l = on.closest('label'); pill.style.opacity = '1';
      if (!placed) pill.style.transition = 'none';
      pill.style.width = l.offsetWidth + 'px'; pill.style.transform = 'translateX(' + l.offsetLeft + 'px)';
      if (!placed) { void pill.offsetWidth; pill.style.transition = ''; placed = true; }
    }
    bin.on(root, 'change', place); bin.on(window, 'resize', place);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { placed = false; place(); });
    place(); bin.onReset(root, place);
    return { place: place, destroy: bin.destroy };
  }

  /* stepper(el, {min, max, value, onChange}): minus, a spinbutton value with rolling digits, plus. */
  function stepper(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'stepper', true);
    var E, min = o.min == null ? 0 : o.min, max = o.max == null ? 9 : o.max;
    var val = el.querySelector('.tx-step__val'), minus = el.querySelector('[data-step="-1"]'), plus = el.querySelector('[data-step="1"]');
    var v = o.value == null ? +(val.getAttribute('aria-valuenow') || min) : o.value;
    val.setAttribute('role', 'spinbutton'); val.tabIndex = 0;
    val.setAttribute('aria-valuemin', min); val.setAttribute('aria-valuemax', max);
    var out = document.createElement('span'); val.textContent = ''; val.appendChild(out);
    function set(n, from) {
      if (from && E.disabled()) return;
      if (n < min || n > max) { S.nudge(val); live(n < min ? 'The smallest number is ' + min + '.' : 'The largest number is ' + max + '.'); return; }
      v = n; S.rollDigits(out, v, 1); out.removeAttribute('aria-label'); out.removeAttribute('role');
      val.setAttribute('aria-valuenow', v); val.setAttribute('aria-valuetext', o.text ? o.text(v) : String(v));
      minus.setAttribute('aria-disabled', v <= min); plus.setAttribute('aria-disabled', v >= max);
      if (from) { E.changed(); if (o.onChange) o.onChange(v); }
    }
    bin.on(minus, 'click', function () { set(v - 1, true); });
    bin.on(plus, 'click', function () { set(v + 1, true); });
    bin.on(val, 'keydown', function (e) {
      var k = e.key, n = k === 'ArrowUp' || k === 'ArrowRight' ? v + 1 : k === 'ArrowDown' || k === 'ArrowLeft' ? v - 1 : k === 'Home' ? min : k === 'End' ? max : null;
      if (n === null) return; e.preventDefault(); if (n !== v) set(n, true); else S.nudge(val);
    });
    var first = v; set(v, false);
    E = S.entry(el, bin, o, { read: function () { return v; }, form: function () { return String(v); }, restore: function () { set(first, false); }, focus: function () { return val; }, controls: function () { return [val]; } });
    return E.join({ get value() { return v; }, get: function () { return v; }, set: function (n) { set(n, false); E.write(); } });
  }

  /* toggle(button, {name, value, on, onChange}): a role="switch" button that also submits. When it is on,
     the form receives name=value (value is "yes" unless you set it). When it is off, nothing is sent. */
  function toggle(btn, o) {
    btn = $(btn); o = o || {};
    var bin = S.bin(btn, 'toggle'), host = btn.parentNode, on = o.on != null ? !!o.on : btn.getAttribute('aria-checked') === 'true', first = on, field = null;
    if (o.name) { field = document.createElement('input'); field.type = 'hidden'; field.name = o.name; field.value = o.value || 'yes'; host.insertBefore(field, btn.nextSibling); bin.add(function () { field.remove(); }); }
    function set(v) { on = !!v; btn.setAttribute('aria-checked', String(on)); if (field) field.disabled = !on || btn.disabled; }
    bin.on(btn, 'click', function () { set(!on); btn.dispatchEvent(new Event('change', { bubbles: true })); if (o.onChange) o.onChange(on); });
    bin.onReset(btn, function () { set(first); }); if (o.disabled) btn.disabled = true; set(on);
    return { el: btn, get value() { return on; }, set: set, reset: function () { set(first); }, disable: function (x) { btn.disabled = x !== false; set(on); }, destroy: bin.destroy };
  }

  /* slider(el, {format(value)}): one or two native range inputs, a filled track and a value
     bubble that follows the thumb on a spring. Two inputs make a range with a minimum gap. */
  function slider(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'slider');
    var ins = $$('input[type="range"]', el), dual = ins.length > 1, bubble = el.querySelector('.tx-slider__bubble');
    var fmt = o.format || function (x) { return String(x); }, gap = o.gap || 0, bx = null, stop = null, first = true;
    if (dual) el.classList.add('tx-slider--dual');
    function pct(inp) { var mn = +inp.min, mx = +inp.max; return (+inp.value - mn) / (mx - mn); }
    function thumbX(inp) { var w = inp.offsetWidth, t = 28; return t / 2 + pct(inp) * (w - t) + inp.offsetLeft; }
    function moveBubble(x) {
      if (!bubble) return;
      var half = bubble.offsetWidth / 2, W = el.offsetWidth, cx = Math.max(half, Math.min(W - half, x));
      bubble.style.left = cx + 'px';
      var tail = x - cx; bubble.style.setProperty('--tail', tail + 'px');
    }
    function upd(active) {
      ins.forEach(function (i) { i.setAttribute('aria-valuetext', fmt(+i.value)); });
      var a = dual ? pct(ins[0]) : 0, b = pct(ins[dual ? 1 : 0]);
      var W = ins[0].offsetWidth, t = 28;
      el.style.setProperty('--a', dual ? ((t / 2 + a * (W - t)) / W * 100) + '%' : '0%');
      el.style.setProperty('--b', ((t / 2 + b * (W - t)) / W * 100) + '%');
      if (!bubble) return;
      bubble.textContent = dual ? fmt(+ins[0].value) + ' to ' + fmt(+ins[1].value) : fmt(+ins[0].value);
      var target = dual ? (thumbX(ins[0]) + thumbX(ins[1])) / 2 : thumbX(ins[0]);
      if (first || bx === null) { bx = target; moveBubble(bx); first = false; return; }
      if (stop) stop();
      stop = S.spring(bx, target, function (x) { bx = x; moveBubble(x); }, { k: 420, c: 24 });
    }
    ins.forEach(function (inp, idx) {
      bin.on(inp, 'input', function () {
        if (dual) {
          var lo = ins[0], hi = ins[1];
          if (+lo.value > +hi.value - gap) { if (idx === 0) lo.value = +hi.value - gap; else hi.value = +lo.value + gap; }
          ins.forEach(function (x) { x.style.zIndex = x === inp ? 2 : 1; });
        }
        upd();
      });
      bin.on(inp, 'pointerdown', function () { el.classList.add('is-drag'); });
      bin.on(inp, 'focus', function () { if (dual) ins.forEach(function (x) { x.style.zIndex = x === inp ? 2 : 1; }); });
    });
    bin.on(window, 'pointerup', function () { el.classList.remove('is-drag'); });
    bin.on(window, 'resize', function () { first = true; upd(); });
    upd(); bin.onReset(el, function () { first = true; upd(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { first = true; upd(); });
    return { update: upd, destroy: bin.destroy };
  }

  /* rating(el, {labels, onChange}): five native radios drawn as stars. Arrow keys move,
     hover previews, and the chosen stars fill on a spring with a short label. */
  function rating(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'rating');
    var labels = o.labels || ['Poor', 'Fair', 'Good', 'Very good', 'Excellent'];
    var stars = $$('.tx-rate__star', el), say = el.querySelector('.tx-rate__say'), cur = 0;
    function paint(n, pop) {
      stars.forEach(function (s, i) {
        s.classList.toggle('is-on', i < n);
        s.classList.remove('is-pop');
        if (pop && i < n && !S.reduced()) { s.style.setProperty('--i', i); void s.offsetWidth; s.classList.add('is-pop'); }
      });
    }
    function sayIt(n) { if (!say) return; say.innerHTML = ''; if (!n) return; var sp = document.createElement('span'); sp.textContent = labels[n - 1]; say.appendChild(sp); }
    stars.forEach(function (s, i) {
      var inp = s.querySelector('input');
      bin.on(inp, 'change', function () { if (!inp.checked) return; cur = i + 1; paint(cur, true); sayIt(cur); if (o.onChange) o.onChange(cur, labels[i]); });
      bin.on(s, 'pointerenter', function (e) { if (e.pointerType !== 'mouse') return; el.classList.add('is-preview'); stars.forEach(function (x, j) { x.classList.toggle('is-hover', j <= i); }); sayIt(i + 1); });
    });
    var row = el.querySelector('.tx-rate__stars');
    bin.on(row, 'pointerleave', function () { el.classList.remove('is-preview'); stars.forEach(function (x) { x.classList.remove('is-hover'); }); sayIt(cur); });
    function read() { var pre = el.querySelector('input:checked'); cur = pre ? stars.indexOf(pre.closest('.tx-rate__star')) + 1 : 0; paint(cur, false); sayIt(cur); }
    read(); bin.onReset(el, read);
    return { destroy: bin.destroy, get: function () { return cur; } };
  }

  /* otp(el, {length, onComplete(code) -> boolean | Promise<boolean>, errorMessage}):
     one digit per box, auto-advance, paste fills every box, Backspace moves back.
     Right: the boxes fold into a green "Verified" pill. Wrong: an amber shake and a sentence. */
  function otp(el, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'otp', true);
    var E, text = Object.assign({ label: 'Verification code', done: 'Verified', said: 'The code is correct.' }, o.text);
    var n = o.length || 6, wrap = el.querySelector('.tx-otp__boxes');
    if (!wrap) { wrap = document.createElement('div'); wrap.className = 'tx-otp__boxes'; el.insertBefore(wrap, el.firstChild); }
    wrap.setAttribute('role', 'group'); if (!wrap.getAttribute('aria-label')) wrap.setAttribute('aria-label', text.label + ', ' + n + ' digits');
    wrap.innerHTML = '';
    var boxes = [];
    for (var i = 0; i < n; i++) {
      var b = document.createElement('input'); b.className = 'tx-otp__box'; b.type = 'text'; b.inputMode = 'numeric'; b.maxLength = n; b.style.setProperty('--i', i);
      b.setAttribute('autocomplete', i === 0 ? 'one-time-code' : 'off'); b.setAttribute('aria-label', 'Digit ' + (i + 1) + ' of ' + n); b.setAttribute('pattern', '[0-9]*');
      wrap.appendChild(b); boxes.push(b);
    }
    var done = el.querySelector('.tx-otp__done');
    if (!done) { done = document.createElement('div'); done.className = 'tx-otp__done'; done.setAttribute('aria-hidden', 'true'); done.innerHTML = ICON_TICK.replace('pathLength="18"', 'pathLength="22"') + '<span></span>'; wrap.appendChild(done); }
    if (done.querySelector('span')) done.querySelector('span').textContent = text.done;
    var msg = el.querySelector('.tx-otp__msg');
    function code() { return boxes.map(function (b) { return b.value; }).join(''); }
    function fill(from, digits) {
      for (var j = 0; j < digits.length && from + j < n; j++) { boxes[from + j].value = digits[j]; boxes[from + j].classList.add('is-set'); }
      var next = Math.min(n - 1, from + digits.length); boxes[next].focus(); boxes[next].select();
      if (code().length === n) submit();
    }
    function clearErr() { if (el.getAttribute('data-state') === 'error') { el.removeAttribute('data-state'); if (msg) msg.hidden = true; boxes.forEach(function (b) { b.removeAttribute('aria-invalid'); }); } }
    function submit() {
      var c = code(); E.changed(true); el.setAttribute('data-state', 'busy'); boxes.forEach(function (b) { b.readOnly = true; });
      Promise.resolve(o.onComplete ? o.onComplete(c) : true).then(function (ok) {
        boxes.forEach(function (b) { b.readOnly = false; });
        if (ok) {
          var r = wrap.getBoundingClientRect(), mid = r.left + r.width / 2;
          boxes.forEach(function (b) { var br = b.getBoundingClientRect(); b.style.setProperty('--dx', (mid - (br.left + br.width / 2)) + 'px'); b.tabIndex = -1; b.blur(); });
          el.setAttribute('data-state', 'ok'); live(text.said);
          if (msg) msg.hidden = true;
        } else {
          el.setAttribute('data-state', 'error'); S.shake(wrap);
          if (msg) { msg.hidden = false; var sp = msg.querySelector('span'); if (sp) sp.textContent = o.errorMessage || 'The code does not match the one sent to you. Please check your email and try again.'; }
          boxes.forEach(function (b) { b.setAttribute('aria-invalid', 'true'); b.classList.remove('is-set'); });
          setTimeout(function () { boxes.forEach(function (b) { b.value = ''; }); boxes[0].focus(); }, 420);
        }
      });
    }
    if (msg) { msg.hidden = true; msg.setAttribute('role', 'alert'); }
    boxes.forEach(function (b, idx) {
      bin.on(b, 'input', function () {
        clearErr();
        var d = b.value.replace(/\D/g, '');
        if (!d) { b.value = ''; b.classList.remove('is-set'); return; }
        if (d.length > 1) { b.value = ''; fill(idx, d.slice(0, n - idx)); return; }
        b.value = d; b.classList.add('is-set');
        if (idx < n - 1) { boxes[idx + 1].focus(); boxes[idx + 1].select(); }
        if (code().length === n) submit();
      });
      bin.on(b, 'paste', function (e) {
        var t = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '');
        if (!t) return; e.preventDefault(); clearErr(); fill(t.length >= n ? 0 : idx, t.slice(0, n));
      });
      bin.on(b, 'keydown', function (e) {
        if (e.key === 'Backspace' && !b.value && idx > 0) { e.preventDefault(); var p = boxes[idx - 1]; p.value = ''; p.classList.remove('is-set'); p.focus(); }
        else if (e.key === 'ArrowLeft' && idx > 0) { e.preventDefault(); boxes[idx - 1].focus(); boxes[idx - 1].select(); }
        else if (e.key === 'ArrowRight' && idx < n - 1) { e.preventDefault(); boxes[idx + 1].focus(); boxes[idx + 1].select(); }
      });
      bin.on(b, 'focus', function () { b.select(); });
    });
    function clear(focus) { el.removeAttribute('data-state'); if (msg) msg.hidden = true; boxes.forEach(function (b) { b.value = ''; b.tabIndex = 0; b.classList.remove('is-set'); b.removeAttribute('aria-invalid'); }); if (focus) boxes[0].focus(); }
    E = S.entry(el, bin, o, { read: function () { return code().length === n ? code() : ''; }, form: code, restore: function () { clear(false); }, message: 'Please enter all ' + n + ' digits of the code.',
      focus: function () { return boxes.filter(function (b) { return !b.value; })[0] || boxes[0]; }, target: function () { return wrap; }, controls: function () { return boxes; } });
    var api = E.join({ get value() { return code(); }, code: code });
    api.reset = function () { clear(true); E.write(); E.setError(''); };
    return api;
  }

  /* resend(button, {seconds, onSend}): "Send a new code" that waits before it can be used again. */
  function resend(btn, o) {
    btn = $(btn); o = o || {};
    var bin = S.bin(btn, 'resend');
    var secs = o.seconds || 30, label = btn.textContent, timer = null;
    function tick(left) {
      if (left <= 0) { btn.setAttribute('aria-disabled', 'false'); btn.textContent = label; return; }
      btn.setAttribute('aria-disabled', 'true'); btn.textContent = label + ' in ' + left + 's';
      timer = setTimeout(function () { tick(left - 1); }, 1000);
    }
    bin.on(btn, 'click', function () {
      if (btn.getAttribute('aria-disabled') === 'true') return;
      if (o.onSend) o.onSend(); live('A new code has been sent. You may request another in ' + secs + ' seconds.');
      clearTimeout(timer); tick(secs);
    });
    if (o.start) tick(secs);
    bin.add(function () { clearTimeout(timer); btn.textContent = label; });
    return { stop: function () { clearTimeout(timer); tick(0); }, destroy: bin.destroy };
  }

  /* fileDrop(el, {accept, maxBytes, maxFiles, upload, name, required, text}): a drop zone that lifts on
     drag, lists each file and explains wrong types or large files in amber.
     Without upload, the chosen files stay in the native file input, so the form submits them.
     With upload(file, { progress(0..1), signal }) -> Promise<string>, each file is sent at once. The bar
     follows progress(), "Uploaded" appears only after the promise resolves, and a rejected promise
     offers "Try again". The resolved string, such as a file id, is what the form then submits. */
  function size(b) { return b >= 1048576 ? (b / 1048576).toFixed(1).replace(/\.0$/, '') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }
  function fileDrop(el, o) {
    el = $(el); o = o || {};
    var zone = el.querySelector('.tx-drop'), input = zone.querySelector('input[type="file"]'), name = o.name || input.name, list = el.querySelector('.tx-files');
    var bin = S.bin(el, 'fileDrop'), E, items = [], depth = 0, accept = o.accept || ['image/jpeg', 'image/png', 'image/webp'], max = o.maxBytes || 5 * 1048576, most = o.maxFiles || (input.multiple ? Infinity : 1);
    var kinds = accept.map(function (a) { return { 'image/jpeg': 'JPG', 'image/png': 'PNG', 'image/webp': 'WebP', 'application/pdf': 'PDF' }[a] || a.replace(/^.*[/.]/, '').toUpperCase(); });
    var allowed = kinds.length > 1 ? kinds.slice(0, -1).join(', ') + ' or ' + kinds[kinds.length - 1] : kinds[0];
    /* Every word shown can be replaced through o.text. */
    var text = Object.assign({ ready: 'Selected', busy: 'Uploading', done: 'Uploaded', failed: 'Not uploaded', retry: 'Try again',
      wrongType: function (f, ext) { return 'This file is ' + (ext ? 'in ' + ext + ' format' : 'in a format we cannot read') + ', so please choose one in ' + allowed + ' format.'; },
      tooLarge: function (f, s, m) { return 'This file is ' + s + ', so please choose one that is no larger than ' + m + '.'; },
      tooMany: function (n) { return n === 1 ? 'Please choose one file only.' : 'Please choose no more than ' + n + ' files.'; },
      waiting: 'Please wait until every file has been uploaded.', retryFirst: 'A file could not be uploaded, so please try again or remove it.', empty: 'Please choose a file.' }, o.text);
    if (!list) { list = document.createElement('ul'); list.className = 'tx-files'; el.appendChild(list); bin.add(function () { list.remove(); }); }
    input.setAttribute('accept', accept.join(','));
    if (name && o.upload) input.removeAttribute('name'); else if (name) input.name = name;
    function matches(f) { var n = f.name.toLowerCase(); return accept.some(function (a) { return a.charAt(0) === '.' ? n.slice(-a.length) === a.toLowerCase() : /\/\*$/.test(a) ? f.type.indexOf(a.slice(0, -1)) === 0 : f.type === a; }); }
    /* Keeps the native input in step with the list, which is what makes a normal submit send the files. */
    function store() {
      if (o.upload) { input.value = ''; return; }
      try { var d = new DataTransfer(); items.forEach(function (it) { d.items.add(it.file); }); input.files = d.files; } catch (e) { /* very old browsers keep the last selection only */ }
    }
    function changed() { store(); E.changed(); if (o.onFiles) o.onFiles(items.map(function (it) { return it.file; })); }
    function add(f) {
      var li = document.createElement('li'), isImg = /^image\//.test(f.type), url = null, it = { file: f, state: o.upload ? 'busy' : 'ready', result: '', stop: null }; li.className = 'tx-file';
      li.innerHTML = '<span class="tx-file__thumb" aria-hidden="true">' + (isImg ? '' : '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/></svg>') + '</span>' +
        '<span class="tx-file__main"><span class="tx-file__name"></span><span class="tx-file__meta"><span class="tx-file__size"></span><span class="tx-file__state"></span></span>' + (o.upload ? '<span class="tx-file__bar" role="progressbar" aria-valuemin="0" aria-valuemax="100"><i></i></span>' : '') + '</span>' +
        '<button class="tx-btn tx-btn--secondary tx-btn--sm tx-file__retry" type="button" hidden></button>' +
        '<button class="tx-file__x" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>';
      var bar = li.querySelector('.tx-file__bar'), x = li.querySelector('.tx-file__x'), again = li.querySelector('.tx-file__retry'), st = li.querySelector('.tx-file__state');
      li.querySelector('.tx-file__name').textContent = f.name; li.querySelector('.tx-file__size').textContent = size(f.size);
      x.setAttribute('aria-label', 'Remove ' + f.name); again.textContent = text.retry; again.setAttribute('aria-label', text.retry + ': ' + f.name);
      if (bar) bar.setAttribute('aria-label', text.busy + ' ' + f.name);
      if (isImg && window.URL && URL.createObjectURL) { url = URL.createObjectURL(f); li.querySelector('.tx-file__thumb').style.backgroundImage = 'url("' + url + '")'; }
      function paint(state) {
        it.state = state; li.setAttribute('data-state', state); li.classList.toggle('is-done', state === 'done'); again.hidden = state !== 'failed';
        st.innerHTML = (state === 'done' ? ICON_TICK.replace('stroke-width="2.4"', 'stroke-width="2.6"') : state === 'failed' ? ICON_ALERT : '') + '<span></span>'; st.lastChild.textContent = text[state];
      }
      function progress(v) { v = Math.max(0, Math.min(1, v || 0)); bar.querySelector('i').style.setProperty('--v', v); bar.setAttribute('aria-valuenow', Math.round(v * 100)); }
      function send() {
        var ctl = it.stop = new AbortController(); paint('busy'); progress(0); live(text.busy + ' ' + f.name + '.');
        Promise.resolve().then(function () { return o.upload(f, { signal: ctl.signal, progress: function (v) { if (it.stop === ctl && it.state === 'busy') progress(v); } }); }).then(function (r) {
          if (it.stop !== ctl || ctl.signal.aborted) return; it.result = r == null ? f.name : String(r); progress(1); paint('done'); live(text.done + ': ' + f.name + '.'); E.changed();
        }, function (e) {
          if (it.stop !== ctl || ctl.signal.aborted) return; paint('failed'); live(text.failed + ': ' + f.name + '.'); E.changed(); if (o.onError) o.onError(e, f);
        });
      }
      it.free = function () { if (it.stop) it.stop.abort(); if (url) URL.revokeObjectURL(url); };
      it.drop = function () { it.free(); li.remove(); };
      again.addEventListener('click', function () { send(); x.focus(); });
      x.addEventListener('click', function () {
        if (E.disabled()) return;
        var next = li.nextElementSibling || li.previousElementSibling, nb = next && next.querySelector('.tx-file__x');
        items.splice(items.indexOf(it), 1); li.classList.add('is-leaving'); live(f.name + ' has been removed.');
        setTimeout(it.drop, S.reduced() ? 0 : 180); (nb || input).focus(); changed();
      });
      items.push(it); list.appendChild(li); if (o.upload) send(); else paint('ready');
    }
    function take(files) {
      files = Array.prototype.slice.call(files || []); if (!files.length || E.disabled()) return;
      var good = [], bad = '';
      files.forEach(function (f) {
        var ext = /\.([a-z0-9]{1,5})$/i.exec(f.name);
        if (!matches(f)) bad = bad || text.wrongType(f, ext ? ext[1].toUpperCase() : '');
        else if (f.size > max) bad = bad || text.tooLarge(f, size(f.size), size(max));
        else good.push(f);
      });
      if (most === 1 && good.length) { if (good.length > 1) bad = bad || text.tooMany(1); good = good.slice(0, 1); items.splice(0).forEach(function (it) { it.drop(); }); }
      else if (items.length + good.length > most) { bad = bad || text.tooMany(most); good = good.slice(0, most - items.length); }
      good.forEach(add); if (good.length) changed(); else store();
      E.setError(bad); if (bad) S.shake(zone);
    }
    bin.on(input, 'change', function (e) { e.stopPropagation(); take(input.files); });
    bin.on(zone, 'dragenter', function (e) { e.preventDefault(); if (E.disabled()) return; depth++; zone.classList.add('is-over'); });
    bin.on(zone, 'dragover', function (e) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = E.disabled() ? 'none' : 'copy'; });
    bin.on(zone, 'dragleave', function () { depth = Math.max(0, depth - 1); if (!depth) zone.classList.remove('is-over'); });
    bin.on(zone, 'drop', function (e) { e.preventDefault(); depth = 0; zone.classList.remove('is-over'); take(e.dataTransfer && e.dataTransfer.files); });
    var need = o.required || input.required; input.required = false;
    E = S.entry(el, bin, { name: o.upload ? name : '', required: need, disabled: o.disabled || input.disabled, emptyMessage: o.emptyMessage || text.empty,
      validate: function (v) {
        if (items.some(function (it) { return it.state === 'busy'; })) return text.waiting;
        if (items.some(function (it) { return it.state === 'failed'; })) return text.retryFirst;
        return o.validate ? o.validate(v) : '';
      } },
    { read: function () { return items.map(function (it) { return it.file; }); }, form: function () { return items.filter(function (it) { return it.state === 'done'; }).map(function (it) { return it.result; }); },
      restore: function () { items.splice(0).forEach(function (it) { it.drop(); }); store(); }, focus: function () { return input; }, target: function () { return zone; } });
    bin.add(function () { items.splice(0).forEach(function (it) { it.drop(); }); input.required = !!need; if (name) input.name = name; });
    return E.join({ get value() { return items.map(function (it) { return it.file; }); }, add: take, results: function () { return items.map(function (it) { return it.result; }); }, busy: function () { return items.some(function (it) { return it.state === 'busy'; }); } });
  }

  /* magnetic(btn, {strength, radius}): the button drifts toward a nearby pointer and springs home. */
  function magnetic(btn, o) {
    btn = $(btn); o = o || {};
    var bin = S.bin(btn, 'magnetic');
    var strength = o.strength || 0.28, radius = o.radius || 90, cap = o.max || 10, x = 0, y = 0, stop = null, near = false;
    if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return { destroy: function () {} };
    btn.classList.add('tx-btn--magnet');
    function put(nx, ny) { x = nx; y = ny; btn.style.translate = nx.toFixed(2) + 'px ' + ny.toFixed(2) + 'px'; }
    function home() {
      near = false; if (stop) stop(); var sx = x, sy = y;
      stop = S.spring(1, 0, function (t) { put(sx * t, sy * t); }, { k: 300, c: 18 });
    }
    function move(e) {
      if (S.reduced()) return;
      var r = btn.getBoundingClientRect(), cx = r.left + r.width / 2 - x, cy = r.top + r.height / 2 - y;
      var dx = e.clientX - cx, dy = e.clientY - cy;
      var inX = Math.abs(dx) < r.width / 2 + radius, inY = Math.abs(dy) < r.height / 2 + radius;
      if (inX && inY) {
        near = true; if (stop) { stop(); stop = null; }
        put(Math.max(-cap, Math.min(cap, dx * strength)), Math.max(-cap * 0.6, Math.min(cap * 0.6, dy * strength)));
      } else if (near) home();
    }
    bin.on(document, 'pointermove', move);
    bin.on(document, 'pointerleave', function () { if (near) home(); });
    bin.add(function () { if (stop) stop(); put(0, 0); });
    return { destroy: bin.destroy };
  }

  /* hold(btn, {ms, onConfirm, hint}): press and hold to confirm. A fill sweeps across while held;
     letting go early springs it back. Space and Enter work the same way. */
  function hold(btn, o) {
    btn = $(btn); o = o || {};
    var bin = S.bin(btn, 'hold');
    var ms = o.ms || 1500, t = null, busy = false;
    btn.classList.add('tx-btn--hold'); btn.style.setProperty('--hold', ms + 'ms');
    var hint = document.createElement('span'); hint.className = 'tx-sr'; hint.id = id('hold'); hint.textContent = o.hint || 'Press and hold for ' + (ms / 1000) + ' seconds to confirm.';
    btn.appendChild(hint); btn.setAttribute('aria-describedby', hint.id);
    function start(e) {
      if (busy || btn.classList.contains('is-done')) return;
      if (e && e.type === 'pointerdown') { if (e.button !== 0) return; try { btn.setPointerCapture(e.pointerId); } catch (x) {} }
      busy = true; btn.classList.add('is-holding');
      t = setTimeout(function () { busy = false; btn.classList.remove('is-holding'); btn.classList.add('is-done'); if (o.onConfirm) o.onConfirm(btn); }, ms);
    }
    function end() { if (!busy) return; busy = false; clearTimeout(t); btn.classList.remove('is-holding'); }
    bin.on(btn, 'pointerdown', start);
    bin.on(btn, 'pointerup', end); bin.on(btn, 'pointercancel', end); bin.on(btn, 'lostpointercapture', end);
    bin.on(btn, 'keydown', function (e) { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } else if (e.key === ' ' || e.key === 'Enter') e.preventDefault(); });
    bin.on(btn, 'keyup', function (e) { if (e.key === ' ' || e.key === 'Enter') end(); });
    bin.on(btn, 'blur', end);
    bin.on(btn, 'contextmenu', function (e) { e.preventDefault(); });
    bin.add(function () { clearTimeout(t); hint.remove(); });
    return { destroy: bin.destroy, reset: function () { btn.classList.remove('is-done', 'is-holding'); } };
  }

  /* copyButton(btn, text, {doneLabel, ms}): copies, swaps the icon to a tick and the label to
     "Copied", then returns. Markup: .tx-swap (two svgs) and .tx-swap-label (two spans). */
  function copyButton(btn, text, o) {
    btn = $(btn); o = o || {};
    var bin = S.bin(btn, 'copyButton');
    var back = null, lab = btn.querySelector('.tx-swap-label');
    if (lab && o.doneLabel) lab.lastElementChild.textContent = o.doneLabel;
    bin.on(btn, 'click', function () {
      var val = typeof text === 'function' ? text() : text;
      var p = navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(val) : Promise.reject();
      p.catch(function () { var ta = document.createElement('textarea'); ta.value = val; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); } catch (e) {} ta.remove(); });
      btn.classList.add('is-swapped'); live(o.said || 'The link has been copied.');
      clearTimeout(back); back = setTimeout(function () { btn.classList.remove('is-swapped'); }, o.ms || 1800);
    });
    return { destroy: bin.destroy };
  }

  /* burst(btn, {count}): a small burst of red and white dots from the middle of an element. */
  function burst(btn, o) {
    btn = $(btn); o = o || {};
    if (S.reduced()) return;
    var r = btn.getBoundingClientRect(), host = document.createElement('span'), n = o.count || 12;
    var at = btn.querySelector('svg') ? btn.querySelector('svg').getBoundingClientRect() : r;
    host.className = 'tx-burst'; host.setAttribute('aria-hidden', 'true');
    host.style.left = (at.left + at.width / 2) + 'px'; host.style.top = (at.top + at.height / 2) + 'px';
    for (var i = 0; i < n; i++) {
      var d = document.createElement('i'), ang = (i / n) * Math.PI * 2 + (Math.random() - 0.5) * 0.4, dist = 22 + Math.random() * 16;
      host.appendChild(d);
      if (d.animate) d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: 'translate(' + (Math.cos(ang) * dist).toFixed(1) + 'px,' + (Math.sin(ang) * dist).toFixed(1) + 'px) scale(0.2)', opacity: 0 }], { duration: 520 + Math.random() * 160, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' });
    }
    document.body.appendChild(host); setTimeout(function () { host.remove(); }, 800);
  }

  /* scramble(el, {ms, stagger}): letters resolve from random glyphs, left to right. */
  var GLYPHS = { up: 'ABCDEFGHJKLMNPRSTUVXYZ', low: 'abcdeghknopqrsuvxyz', num: '0123456789', sym: '-+=/:' };
  function glyph(ch) { var set = /[A-Z]/.test(ch) ? GLYPHS.up : /[a-z]/.test(ch) ? GLYPHS.low : /\d/.test(ch) ? GLYPHS.num : GLYPHS.sym; return set[(Math.random() * set.length) | 0]; }
  function scramble(el, o) {
    el = $(el); o = o || {};
    var text = el.getAttribute('data-text') || el.textContent.trim();
    el.setAttribute('data-text', text); el.setAttribute('aria-label', text); el.classList.add('tx-scr');
    if (el._txScr) cancelAnimationFrame(el._txScr);
    if (S.reduced()) { el.textContent = text; el.removeAttribute('aria-label'); return { replay: function () {} }; }
    el.innerHTML = '';
    var cells = [];
    text.split(' ').forEach(function (word, wi) {
      if (wi) el.appendChild(document.createTextNode(' '));
      var w = document.createElement('span'); w.className = 'tx-scr__w'; w.setAttribute('aria-hidden', 'true'); el.appendChild(w);
      word.split('').forEach(function (ch) {
        var c = document.createElement('span'); c.className = 'tx-scr__c';
        c.innerHTML = '<span class="tx-scr__f"></span><span class="tx-scr__g"></span>';
        c.firstChild.textContent = ch; c.lastChild.textContent = glyph(ch); w.appendChild(c); cells.push(c);
      });
    });
    var stagger = o.stagger || Math.max(24, Math.min(60, (o.ms || 1100) / cells.length)), t0 = performance.now() + (o.delay || 0), lastSwap = 0;
    function frame(now) {
      var all = true, swap = now - lastSwap > 55; if (swap) lastSwap = now;
      cells.forEach(function (c, i) {
        if (c.classList.contains('is-done')) return;
        if (now - t0 >= 240 + i * stagger) { c.classList.add('is-done'); return; }
        all = false; if (swap) c.lastChild.textContent = glyph(c.firstChild.textContent);
      });
      if (!all) el._txScr = requestAnimationFrame(frame);
    }
    el._txScr = requestAnimationFrame(frame);
    return { replay: function () { el.textContent = text; scramble(el, o); } };
  }

  /* wordRoll(el, words, {ms, cycles}): rotates words in place while the box width springs to
     fit. Stops after a couple of cycles, pauses off screen, and stays still under reduced motion. */
  function wordRoll(el, words, o) {
    el = $(el); o = o || {};
    var bin = S.bin(el, 'wordRoll', true);
    var ms = o.ms || 2400, cycles = o.cycles == null ? 2 : o.cycles, i = 0, steps = 0, timer = null, visible = true;
    el.classList.add('tx-wroll'); el.innerHTML = '';
    var sr = document.createElement('span'); sr.className = 'tx-sr'; sr.textContent = words[0];
    el.parentNode.insertBefore(sr, el); el.setAttribute('aria-hidden', 'true');
    var spans = words.map(function (w, j) { var s = document.createElement('span'); s.textContent = w; if (j === 0) s.className = 'is-in'; el.appendChild(s); return s; });
    function fit() { el.style.width = spans[i].offsetWidth + 'px'; }
    function next() {
      if (!visible || document.hidden) { timer = setTimeout(next, ms); return; }
      var cur = spans[i]; i = (i + 1) % spans.length; steps++;
      cur.classList.remove('is-in'); cur.classList.add('is-out');
      var nx = spans[i]; nx.classList.remove('is-out'); void nx.offsetWidth; nx.classList.add('is-in');
      setTimeout(function () { cur.classList.remove('is-out'); }, 560);
      fit();
      if (cycles && steps >= cycles * spans.length) return;
      timer = setTimeout(next, ms);
    }
    fit();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    if ('IntersectionObserver' in window) { var io = new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }); io.observe(el); bin.add(function () { io.disconnect(); }); }
    bin.add(function () { clearTimeout(timer); sr.remove(); });
    if (!S.reduced()) timer = setTimeout(next, ms);
    return { destroy: bin.destroy, stop: function () { clearTimeout(timer); }, replay: function () { clearTimeout(timer); steps = 0; if (!S.reduced()) timer = setTimeout(next, 300); } };
  }

  /* odometer(el, value, {from}): formats with commas and rolls each digit column to the value. */
  function odometer(el, value, o) {
    el = $(el); o = o || {};
    var s = Math.round(value).toLocaleString('en-US');
    el.classList.add('tx-odo'); el.setAttribute('aria-label', s); el.setAttribute('role', 'img');
    var shape = s.replace(/\d/g, '0');
    var fresh = el.getAttribute('data-shape') !== shape;
    if (fresh) {
      el.setAttribute('data-shape', shape); el.innerHTML = '';
      var di = 0, digits = s.replace(/\D/g, '').length;
      s.split('').forEach(function (ch) {
        if (/\d/.test(ch)) {
          var dg = document.createElement('span'); dg.className = 'tx-dg'; dg.setAttribute('aria-hidden', 'true'); dg.style.setProperty('--i', digits - 1 - di); di++;
          var col = document.createElement('span'); for (var n = 0; n < 10; n++) { var b = document.createElement('b'); b.textContent = n; col.appendChild(b); }
          col.style.transform = 'translateY(0)'; dg.appendChild(col); el.appendChild(dg);
        } else { var sep = document.createElement('span'); sep.className = 'tx-odo__sep'; sep.setAttribute('aria-hidden', 'true'); sep.textContent = ch; el.appendChild(sep); }
      });
    }
    var cols = $$('.tx-dg > span', el), ds = s.replace(/\D/g, '');
    function go() { cols.forEach(function (c, k) { c.style.transform = 'translateY(-' + ds[k] + 'em)'; }); }
    if (fresh && !S.reduced()) { void el.offsetWidth; requestAnimationFrame(function () { requestAnimationFrame(go); }); } else go();
    return el;
  }

  Object.assign(S, { toggle: toggle, field: field, counter: counter, phone: phone, segmented: segmented, stepper: stepper, slider: slider, rating: rating,
    otp: otp, resend: resend, fileDrop: fileDrop, magnetic: magnetic, hold: hold, copyButton: copyButton, burst: burst,
    scramble: scramble, wordRoll: wordRoll, odometer: odometer });
})();
