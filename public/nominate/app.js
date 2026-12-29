/* Speaker nominations, hosted with the Core Workspace. No sign-in: anyone with the link can nominate.
   Questions come from public.read_nomination_form and nominations go to public.submit_nomination
   (migrations 20261210170000 and 20261210180000). Drafts, a random device id and the list of
   nominations sent from this device stay in this browser only. The opening animation is stage.js. */
(function () {
  'use strict';

  var CFG = window.NOMINATE_CONFIG || {};
  var CAPS = { 'text': 200, 'number': 3, 'dropdown': 100, 'email': 200, 'long text': 6000 };
  var SELF_DESCRIBE = 'Prefer to self-describe';
  var KEY_DRAFT = 'tedx-nominate:draft';
  var KEY_DEVICE = 'tedx-nominate:device';
  var KEY_SENT = 'tedx-nominate:sent';
  var REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  var state = { config: null, busy: false, clientKey: '' };
  var controls = {};
  var keys = [];

  // ---------- Small helpers ----------
  function $(id) { return document.getElementById(id); }
  function show(id, on) { $(id).hidden = !on; }
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function countWords(s) {
    s = String(s || '').trim();
    return s ? s.split(/\s+/).length : 0;
  }
  function countSentences(s) {
    return String(s || '').split(/[.!?…]+["'”’)\]]*(?=\s|$)|\n+/).filter(function (part) {
      return (part.match(/[\p{L}\p{N}]+/gu) || []).length >= 2;
    }).length;
  }
  function uuid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = new Uint8Array(16);
    crypto.getRandomValues(b);
    b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
    var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
    return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
  }
  function smooth() { return REDUCED_MOTION ? 'auto' : 'smooth'; }

  // ---------- This device ----------
  var storage = (function () {
    try {
      window.localStorage.setItem('__t', '1');
      window.localStorage.removeItem('__t');
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  function readJson(key, fallback) {
    if (!storage) return fallback;
    try { var v = JSON.parse(storage.getItem(key) || 'null'); return v === null ? fallback : v; } catch { return fallback; }
  }
  function writeJson(key, value) {
    if (!storage) return;
    try {
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify(value));
    } catch { /* storage full or blocked: the form still works, the draft just won't survive */ }
  }
  var deviceId = (function () {
    var id = readJson(KEY_DEVICE, '');
    if (!/^[0-9a-f-]{36}$/.test(id)) { id = uuid(); writeJson(KEY_DEVICE, id); }
    return id;
  })();
  function sentList() { var l = readJson(KEY_SENT, []); return Array.isArray(l) ? l : []; }

  // ---------- API ----------
  function rpc(name, args) {
    return fetch(CFG.url.replace(/\/$/, '') + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: CFG.key, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {}),
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    });
  }

  // ---------- Screens ----------
  function setLoading(text) {
    $('loadingText').textContent = text || '';
    show('loading', !!text);
  }
  function fatal(message) {
    setLoading('');
    $('fatalText').textContent = message;
    show('fatal', true);
  }
  function renderHead(cfg) {
    $('formIntro').textContent = cfg.intro || '';
    if (cfg.deadlineText && cfg.open) {
      $('deadline').textContent = 'Nominations close ' + cfg.deadlineText + '.';
      show('deadline', true);
      Array.prototype.forEach.call(document.querySelectorAll('[data-deadline]'), function (n) {
        n.textContent = 'Closes ' + cfg.deadlineText;
        n.hidden = false;
      });
    }
  }
  function renderMine() {
    var list = sentList();
    var ul = $('mineList');
    ul.textContent = '';
    list.slice().reverse().forEach(function (n) {
      var li = el('li');
      li.appendChild(el('span', 'mine-name', n.name || 'Unnamed nominee'));
      var when = n.at ? new Date(n.at).toLocaleDateString([], { month: 'short', day: 'numeric' }) : '';
      li.appendChild(el('span', 'mine-meta', n.ref + (when ? ', sent ' + when : '')));
      ul.appendChild(li);
    });
    show('mine', list.length > 0);
  }
  function showLimit(title, text) {
    $('limitTitle').textContent = title;
    $('limitText').textContent = text;
    show('nomForm', false);
    show('review', false);
    show('limitNotice', true);
  }
  function atDeviceLimit() {
    var limit = state.config && state.config.deviceLimit;
    return limit && sentList().length >= limit;
  }
  function deviceLimitText() {
    return 'You have sent ' + state.config.deviceLimit + ' nominations from this device, the most we accept from one device. Thank you for all of them.';
  }

  // ---------- Form building ----------
  function buildForm(questions) {
    var box = $('fields');
    box.textContent = '';
    controls = {};
    keys = [];
    questions.forEach(function (q, i) { buildQuestion(box, q, i); });
  }

  function buildQuestion(box, q, i) {
    var id = 'f-' + q.key;
    var wrap = el('section', 'q');
    wrap.setAttribute('aria-labelledby', id + '-label');
    var num = el('div', 'q-num', (i + 1 < 10 ? '0' : '') + (i + 1));
    num.setAttribute('aria-hidden', 'true');
    wrap.appendChild(num);
    var body = el('div', 'q-body');
    wrap.appendChild(body);

    var label = el('label', 'q-label', q.label);
    label.id = id + '-label';
    if (q.type !== 'dropdown') label.htmlFor = id;
    if (q.required) {
      var star = el('span', 'req', ' *');
      star.setAttribute('aria-hidden', 'true');
      label.appendChild(star);
    }
    body.appendChild(label);

    var describedBy = [];
    if (q.description) {
      var desc = el('p', 'q-desc', q.description);
      desc.id = id + '-desc';
      describedBy.push(desc.id);
      body.appendChild(desc);
    }

    var limited = q.wordLimit || q.sentenceMax;
    var input;
    var choices = null;
    if (q.type === 'long text') {
      input = el('textarea', limited ? 'long' : '');
      input.rows = limited ? 6 : 3;
    } else if (q.type === 'dropdown') {
      // A hidden select keeps the value; the visible option buttons drive it.
      input = el('select', 'choice-source');
      input.tabIndex = -1;
      input.setAttribute('aria-hidden', 'true');
      var first = el('option', null, 'Choose one');
      first.value = '';
      input.appendChild(first);
      (q.options || []).forEach(function (o) {
        var opt = el('option', null, o);
        opt.value = o;
        input.appendChild(opt);
      });
      choices = el('div', 'choices');
      choices.setAttribute('role', 'radiogroup');
      choices.setAttribute('aria-labelledby', label.id);
      (q.options || []).forEach(function (o) {
        var b = el('button', 'choice');
        b.type = 'button';
        b.setAttribute('role', 'radio');
        b.setAttribute('aria-checked', 'false');
        b.dataset.value = o;
        b.appendChild(el('span', 'choice-dot')).setAttribute('aria-hidden', 'true');
        b.appendChild(el('span', 'choice-text', o));
        b.addEventListener('click', function () { pickChoice(q.key, o); });
        choices.appendChild(b);
      });
    } else {
      input = el('input');
      input.type = q.type === 'email' ? 'email' : 'text';
      if (q.type === 'number') {
        input.inputMode = 'numeric';
        input.autocomplete = 'off';
      }
    }
    input.id = id;
    input.name = q.key;
    if (input.tagName !== 'SELECT') {
      input.maxLength = CAPS[q.type] || 1000;
      input.placeholder = q.placeholder || (q.type === 'email' ? 'Example: juan@gmail.com' : q.type === 'number' ? 'Example: 20' : 'Type your answer here');
    }
    if (q.required) (choices || input).setAttribute('aria-required', 'true');
    body.appendChild(input);
    if (choices) body.appendChild(choices);

    var other = null;
    if (q.type === 'dropdown' && (q.options || []).indexOf(SELF_DESCRIBE) !== -1) {
      other = el('input', 'other');
      other.type = 'text';
      other.name = q.key + 'Other';
      other.maxLength = 60;
      other.placeholder = 'Please describe';
      other.setAttribute('aria-label', q.label + ', self-description');
      other.hidden = true;
      body.appendChild(other);
    }

    var counter = null;
    if (limited) {
      counter = el('p', 'counter');
      counter.setAttribute('aria-live', 'polite');
      body.appendChild(counter);
    }

    var error = el('p', 'field-error');
    error.id = id + '-err';
    describedBy.push(error.id);
    (choices || input).setAttribute('aria-describedby', describedBy.join(' '));
    body.appendChild(error);

    controls[q.key] = { q: q, wrap: wrap, input: input, choices: choices, other: other, counter: counter, error: error };
    keys.push(q.key);
    box.appendChild(wrap);
    updateCounter(q.key);
  }

  function syncChoices(key) {
    var c = controls[key];
    if (!c || !c.choices) return;
    Array.prototype.forEach.call(c.choices.children, function (b) {
      var on = b.dataset.value === c.input.value;
      b.classList.toggle('is-selected', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    if (c.other) c.other.hidden = c.input.value !== SELF_DESCRIBE;
  }

  function pickChoice(key, value) {
    var c = controls[key];
    c.input.value = c.input.value === value && !c.q.required ? '' : value;   // tap again to clear an optional answer
    syncChoices(key);
    c.input.dispatchEvent(new Event('change', { bubbles: true }));
    if (c.input.value === SELF_DESCRIBE && c.other) c.other.focus();
  }

  function isEmptyAnswer(key) { return !String(controls[key].input.value || '').trim(); }

  function updateProgress() {
    if (!keys.length) return;
    var done = keys.filter(function (k) { return !isEmptyAnswer(k); }).length;
    var pct = Math.round((done / keys.length) * 100);
    $('progressFill').style.width = pct + '%';
    $('progress').setAttribute('aria-valuenow', String(pct));
    $('progressText').textContent = done + ' of ' + keys.length + ' answered';
  }

  function focusQuestion(c) {
    var target = c.choices ? (c.choices.querySelector('.is-selected') || c.choices.firstChild) : c.input;
    c.wrap.scrollIntoView({ behavior: smooth(), block: 'center' });
    try { target.focus({ preventScroll: true }); } catch { target.focus(); }
  }

  // Enter in a one-line box moves to the next question instead of sending the form early.
  function onFormKey(e) {
    if (e.key !== 'Enter' || e.isComposing) return;
    var t = e.target;
    if (t.tagName !== 'INPUT') return;
    e.preventDefault();
    var i = keys.indexOf(String(t.name).replace(/Other$/, ''));
    var nextC = i === -1 ? null : controls[keys[i + 1]];
    if (nextC) focusQuestion(nextC);
    else if (t.id === 'nominatorName') $('nominatorEmail').focus();
    else if (i !== -1) $('nominatorName').focus();
    else $('reviewBtn').focus();
  }

  function updateCounter(key) {
    var c = controls[key];
    if (!c || !c.counter) return;
    var q = c.q;
    var n;
    if (q.sentenceMax) {
      n = countSentences(c.input.value);
      var range = q.sentenceMin ? q.sentenceMin + ' to ' + q.sentenceMax : 'up to ' + q.sentenceMax;
      c.counter.textContent = n + (n === 1 ? ' sentence' : ' sentences') + ', ' + range + ' allowed';
      c.counter.classList.toggle('over', n > q.sentenceMax);
      c.counter.classList.toggle('ok', n >= (q.sentenceMin || 0) && n <= q.sentenceMax && n > 0);
    } else {
      n = countWords(c.input.value);
      c.counter.textContent = n + ' / ' + q.wordLimit + ' words';
      c.counter.classList.toggle('over', n > q.wordLimit);
    }
  }

  function collect() {
    var data = {};
    keys.forEach(function (k) {
      var c = controls[k];
      data[k] = c.input.value;
      if (c.other) data[k + 'Other'] = c.other.value;
    });
    return data;
  }
  function nominator() {
    return { name: $('nominatorName').value.trim(), email: $('nominatorEmail').value.trim() };
  }

  function fill(data, who) {
    keys.forEach(function (k) {
      var c = controls[k];
      if (data[k] !== undefined) c.input.value = data[k];
      if (c.other) c.other.value = data[k + 'Other'] || '';
      syncChoices(k);
      updateCounter(k);
    });
    if (who) {
      $('nominatorName').value = who.name || '';
      $('nominatorEmail').value = who.email || '';
    }
    updateProgress();
  }

  function formIsEmpty() {
    var data = collect();
    var who = nominator();
    return !who.name && !who.email && Object.keys(data).every(function (k) { return !String(data[k]).trim(); });
  }

  function resetForm() {
    $('nomForm').reset();
    keys.forEach(function (k) { syncChoices(k); updateCounter(k); });
    showErrors({});
    $('formError').textContent = '';
    setSave('');
    show('restoreNotice', false);
    cancelClear();
    updateProgress();
  }

  // ---------- Validation ----------
  function checkAnswer(k, data) {
    var q = controls[k].q;
    var v = String(data[k] || '').trim();
    if (!v) return q.required ? (q.type === 'dropdown' ? 'Please choose an answer.' : 'This question is required.') : '';
    if (q.type === 'number' && (!/^\d{1,3}$/.test(v) || +v < 1 || +v > 120)) return 'Enter a whole number between 1 and 120.';
    if (q.type === 'email' && !EMAIL.test(v)) return 'Enter a valid email address.';
    if (q.type === 'dropdown' && v === SELF_DESCRIBE && !String(data[k + 'Other'] || '').trim()) return 'Please describe, or choose another option.';
    if (q.wordLimit) {
      var n = countWords(v);
      if (n > q.wordLimit) return 'Please keep this to ' + q.wordLimit + ' words or fewer. It is ' + n + ' words now.';
    }
    if (q.sentenceMax) {
      var s = countSentences(v);
      if (s < (q.sentenceMin || 0)) return 'Please write at least ' + q.sentenceMin + ' sentences. It is ' + s + (s === 1 ? ' sentence' : ' sentences') + ' now.';
      if (s > q.sentenceMax) return 'Please keep this to ' + q.sentenceMax + ' sentences or fewer. It is ' + s + ' sentences now.';
    }
    return '';
  }

  function validate(data) {
    var errs = {};
    keys.forEach(function (k) {
      var msg = checkAnswer(k, data);
      if (msg) errs[k] = msg;
    });
    var email = nominator().email;
    if (email && !EMAIL.test(email)) errs.nominatorEmail = 'Enter a valid email address, or leave it blank.';
    return errs;
  }

  function showErrors(errs, jump) {
    var first = null;
    keys.forEach(function (k) {
      var c = controls[k];
      var msg = errs[k] || '';
      c.error.textContent = msg;
      c.wrap.classList.toggle('invalid', !!msg);
      (c.choices || c.input).setAttribute('aria-invalid', msg ? 'true' : 'false');
      if (msg && !first) first = c;
    });
    var emailMsg = errs.nominatorEmail || '';
    $('nominatorEmail-err').textContent = emailMsg;
    $('nominatorEmail').setAttribute('aria-invalid', emailMsg ? 'true' : 'false');
    if (!jump) return;
    if (first) focusQuestion(first);
    else if (emailMsg) {
      $('nominatorEmail').scrollIntoView({ behavior: smooth(), block: 'center' });
      $('nominatorEmail').focus({ preventScroll: true });
    }
  }

  // ---------- Drafts on this device ----------
  var draftTimer = null;

  function clock(ms) { return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
  function dayAndClock(ms) {
    return new Date(ms).toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + clock(ms);
  }

  function setSave(mode, when) {
    var box = $('saveState');
    box.hidden = !mode;
    box.dataset.mode = mode === 'saved' ? 'account' : mode;
    var text = '';
    if (mode === 'saved') text = 'Saved on this device, ' + clock(when || Date.now());
    if (mode === 'off') text = 'Not saved: this browser blocks saving';
    $('saveText').textContent = text;
  }

  function saveDraftNow() {
    clearTimeout(draftTimer);
    if (formIsEmpty()) {
      writeJson(KEY_DRAFT, null);
      return setSave('');
    }
    if (!storage) return setSave('off');
    var at = Date.now();
    writeJson(KEY_DRAFT, { savedAt: at, answers: collect(), nominator: nominator(), clientKey: state.clientKey });
    setSave('saved', at);
  }
  function saveDraftSoon() {
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraftNow, 600);
  }

  function restoreDraft() {
    var d = readJson(KEY_DRAFT, null);
    if (!d || !d.answers) return;
    fill(d.answers, d.nominator);
    if (/^[0-9a-f-]{36}$/.test(d.clientKey || '')) state.clientKey = d.clientKey;
    if (formIsEmpty()) return;
    $('restoreText').textContent = 'We brought back the unsent answers saved on this device' +
      (d.savedAt ? ' on ' + dayAndClock(d.savedAt) : '') + '. Pick up where you left off.';
    show('restoreNotice', true);
    setSave('saved', d.savedAt);
  }

  // ---------- Clear form ----------
  function askClear() { show('clearBtn', false); show('clearAsk', true); $('clearNo').focus(); }
  function cancelClear() { show('clearAsk', false); show('clearBtn', true); }
  function clearEverything() {
    resetForm();
    writeJson(KEY_DRAFT, null);
    state.clientKey = uuid();
    $('nomForm').scrollIntoView({ behavior: smooth(), block: 'start' });
  }

  // ---------- Review before sending ----------
  function answerText(k, data) {
    var v = String(data[k] || '').trim();
    if (v === SELF_DESCRIBE && String(data[k + 'Other'] || '').trim()) return String(data[k + 'Other']).trim();
    return v;
  }

  function reviewRow(list, label, text, onEdit, editLabel) {
    var row = el('div', 'review-row');
    row.appendChild(el('dt', null, label));
    row.appendChild(el('dd', text ? null : 'is-blank', text || 'Not answered'));
    var edit = el('button', 'link review-edit', 'Edit');
    edit.type = 'button';
    edit.setAttribute('aria-label', editLabel);
    edit.addEventListener('click', onEdit);
    row.appendChild(edit);
    list.appendChild(row);
  }

  function openReview() {
    if (state.busy) return;
    var data = collect();
    var errs = validate(data);
    showErrors(errs, true);
    var left = Object.keys(errs).length;
    if (left) {
      $('formError').textContent = left === 1 ? 'One answer still needs a look.' : left + ' answers still need a look. We scrolled you to the first one.';
      return;
    }
    $('formError').textContent = '';
    saveDraftNow();
    var list = $('reviewList');
    list.textContent = '';
    keys.forEach(function (k, i) {
      reviewRow(list, controls[k].q.label, answerText(k, data), function () { closeReview(k); }, 'Edit question ' + (i + 1));
    });
    var who = nominator();
    var whoText = who.name || who.email ? [who.name, who.email].filter(Boolean).join(', ') : 'Anonymous';
    reviewRow(list, 'About you', whoText, function () { closeReview('nominatorName'); }, 'Edit your details');
    $('reviewError').textContent = '';
    show('nomForm', false);
    show('review', true);
    window.scrollTo({ top: 0, behavior: smooth() });
    $('review').focus({ preventScroll: true });
  }

  function closeReview(focusKey) {
    show('review', false);
    show('nomForm', true);
    if (focusKey && controls[focusKey]) return focusQuestion(controls[focusKey]);
    if (focusKey && $(focusKey)) {
      $(focusKey).scrollIntoView({ behavior: smooth(), block: 'center' });
      return $(focusKey).focus({ preventScroll: true });
    }
    $('nomForm').scrollIntoView({ behavior: smooth(), block: 'start' });
  }

  // ---------- Submit ----------
  function setBusy(on) {
    state.busy = on;
    var btn = $('submitBtn');
    btn.disabled = on;
    btn.textContent = on ? 'Submitting...' : 'Submit nomination';
    $('editBtn').disabled = on;
  }

  function submit() {
    if (state.busy) return;
    var data = collect();
    var errs = validate(data);
    if (Object.keys(errs).length) {
      closeReview();
      showErrors(errs, true);
      return;
    }
    if (atDeviceLimit()) return showLimit('Thank you for nominating', deviceLimitText());
    $('reviewError').textContent = '';
    if (!state.clientKey) state.clientKey = uuid();
    setBusy(true);
    rpc('submit_nomination', {
      p_answers: data,
      p_nominator: nominator(),
      p_device: deviceId,
      p_client_key: state.clientKey,
      p_trap: $('website').value,
    }).then(function (res) {
      setBusy(false);
      if (res && res.ok) return onSubmitted(res.reference, data);
      var reason = res && res.reason;
      if (reason === 'closed') {
        saveDraftNow();
        show('review', false);
        $('closedMessage').textContent = (state.config && state.config.closedMessage) || '';
        return show('closed', true);
      }
      if (reason === 'limit') return showLimit('Thank you for nominating', deviceLimitText());
      if (reason === 'slow') { $('reviewError').textContent = 'You just sent one. Wait a few seconds, then press Submit again.'; return; }
      if (reason === 'busy') { $('reviewError').textContent = 'Lots of nominations are coming in right now. Wait a minute, then press Submit again. Your answers are still here.'; return; }
      if ((reason === 'missing' || reason === 'invalid') && res.key) {
        closeReview();
        var e = {};
        e[res.key === 'nominator' ? 'nominatorEmail' : res.key] = reason === 'missing' ? 'This question is required.' : 'Please check this answer.';
        showErrors(e, true);
        $('formError').textContent = 'Please check the highlighted answer, then review again.';
        return;
      }
      $('reviewError').textContent = 'Something went wrong. Please try again. Your answers are still here.';
    }).catch(function (err) {
      console.error(err);
      setBusy(false);
      $('reviewError').textContent = 'We could not reach the server. Check your connection and press Submit again. Your answers are still here.';
    });
  }

  function onSubmitted(reference, data) {
    var name = String(data.nomineeName || '').trim();
    var list = sentList();
    if (!list.some(function (n) { return n.ref === reference; })) list.push({ ref: reference, name: name, at: Date.now() });
    writeJson(KEY_SENT, list.slice(-50));
    writeJson(KEY_DRAFT, null);
    state.clientKey = uuid();
    setSave('');
    renderMine();
    $('doneHeading').textContent = name ? 'Thank you for nominating ' + name + '.' : 'Thank you for your nomination.';
    $('doneMessage').textContent = (state.config && state.config.confirmationMessage) || '';
    $('doneRef').textContent = reference;
    show('anotherBtn', !atDeviceLimit());
    show('nomForm', false);
    show('review', false);
    show('done', true);
    $('done').scrollIntoView({ behavior: smooth(), block: 'start' });
    $('done').focus({ preventScroll: true });
  }

  function nominateAnother() {
    show('done', false);
    resetForm();
    show('nomForm', true);
    $('nomForm').scrollIntoView({ behavior: smooth(), block: 'start' });
  }

  // ---------- Events ----------
  function onFieldInput(e) {
    var name = e.target && e.target.name;
    if (!name || name === 'website') return;
    var key = controls[name] ? name : name.replace(/Other$/, '');
    var c = controls[key];
    if (c) {
      updateCounter(key);
      if (c.error.textContent) {
        c.error.textContent = '';
        c.wrap.classList.remove('invalid');
        (c.choices || c.input).setAttribute('aria-invalid', 'false');
      }
    }
    if (name === 'nominatorEmail' && $('nominatorEmail-err').textContent) {
      $('nominatorEmail-err').textContent = '';
      $('nominatorEmail').setAttribute('aria-invalid', 'false');
    }
    $('formError').textContent = '';
    updateProgress();
    saveDraftSoon();
  }

  // ---------- Start ----------
  function boot() {
    var form = $('nomForm');
    form.addEventListener('submit', function (e) { e.preventDefault(); openReview(); });
    $('submitBtn').addEventListener('click', submit);
    $('editBtn').addEventListener('click', function () { closeReview(); });
    $('clearBtn').addEventListener('click', askClear);
    $('clearNo').addEventListener('click', cancelClear);
    $('clearYes').addEventListener('click', clearEverything);
    $('restoreDismiss').addEventListener('click', function () { show('restoreNotice', false); });
    $('anotherBtn').addEventListener('click', nominateAnother);
    form.addEventListener('input', onFieldInput);
    form.addEventListener('change', onFieldInput);
    form.addEventListener('keydown', onFormKey);
    window.addEventListener('pagehide', function () { if (!$('nomForm').hidden) saveDraftNow(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        var e = entries[0];
        $('nfBar').classList.toggle('is-stuck', !e.isIntersecting && e.boundingClientRect.top < 0);
      }).observe($('barSentinel'));
    }
    renderMine();
    if (!CFG.url || !CFG.key) return fatal('This form is not set up yet. Please try again later.');
    rpc('read_nomination_form').then(function (cfg) {
      if (!cfg || !Array.isArray(cfg.questions)) throw new Error('Bad form response');
      state.config = cfg;
      setLoading('');
      if (!cfg.open) {
        $('closedMessage').textContent = cfg.closedMessage || '';
        return show('closed', true);
      }
      renderHead(cfg);
      buildForm(cfg.questions);
      if (atDeviceLimit()) return showLimit('Thank you for nominating', deviceLimitText());
      state.clientKey = uuid();
      restoreDraft();
      show('nomForm', true);
      updateProgress();
    }).catch(function (err) {
      console.error(err);
      fatal('We could not load the nomination form. Please refresh the page in a minute.');
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
