/* reserve(form, work, opts): the whole ending of a registration.
   The submit button works while `work` (a promise) is pending. When it resolves with
   { name, email, seat, reference }, the form gives way to the confirmation. When it
   rejects, the form comes back exactly as it was, with a message.
   opts: { when, where, start (ISO), end (ISO), title, more: { label, href }, preview }
   Resolves with { panel, replay(), reset() }.
   calendarFile({ title, start, end, where, note }) downloads an .ics file. */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }

  function calendarFile(o) {
    function stamp(d) { return new Date(d).toISOString().replace(/[-:]|\.\d{3}/g, ''); }
    function safe(t) { return String(t || '').replace(/([\\;,])/g, '\\$1').replace(/\r?\n/g, '\\n'); }
    var ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//TEDxAteneodeManilaU//Registration//EN', 'BEGIN:VEVENT',
      'UID:' + stamp(o.start) + '-' + Math.random().toString(36).slice(2) + '@tedxateneodemanilau', 'DTSTAMP:' + stamp(Date.now()), 'DTSTART:' + stamp(o.start), 'DTEND:' + stamp(o.end || o.start),
      'SUMMARY:' + safe(o.title), 'LOCATION:' + safe(o.where), 'DESCRIPTION:' + safe(o.note), 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    var a = el('a'), url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
    a.href = url; a.download = 'tedxateneodemanilau.ics'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  /* calendarLinks({ title, start, end, where, note }): the addresses that open a filled-in event in Google or Outlook. */
  function calendarLinks(o) {
    var a = new Date(o.start), b = new Date(o.end || o.start), q = encodeURIComponent;
    function g(d) { return d.toISOString().replace(/[-:]|\.\d{3}/g, ''); }
    return {
      google: 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + q(o.title || '') + '&dates=' + g(a) + '/' + g(b) + '&location=' + q(o.where || '') + '&details=' + q(o.note || ''),
      outlook: 'https://outlook.live.com/calendar/0/deeplink/compose?path=/calendar/action/compose&rru=addevent&subject=' + q(o.title || '') + '&startdt=' + q(a.toISOString()) + '&enddt=' + q(b.toISOString()) + '&location=' + q(o.where || '') + '&body=' + q(o.note || '')
    };
  }

  /* addToCalendar(button, { title, start, end, where, note, onAdd }): turns a button into a menu with
     Google Calendar, Apple Calendar, Outlook and a file for any other calendar. */
  function addToCalendar(btn, o) {
    btn = $(btn);
    if (!btn.querySelector('.tx-btn__caret')) btn.insertAdjacentHTML('beforeend', '<svg class="tx-btn__caret" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>');
    var m = el('div', 'tx-float tx-menu'); m.setAttribute('aria-label', 'Choose a calendar');
    [['google', 'Google Calendar'], ['apple', 'Apple Calendar'], ['outlook', 'Outlook'], ['file', 'Another calendar (.ics file)']].forEach(function (x) { var b = el('button', 'tx-menu__item', x[1]); b.type = 'button'; b.setAttribute('role', 'menuitem'); b.dataset.value = x[0]; m.appendChild(b); });
    btn.insertAdjacentElement('afterend', m);
    var h = S.menu(btn, m, { onSelect: function (v) {
      var url = calendarLinks(o)[v];
      if (o.onAdd && o.onAdd(v) === false) return;
      if (url) window.open(url, '_blank', 'noopener'); else calendarFile(o);
    } });
    return { open: h.open, close: h.close, destroy: function () { h.destroy(); m.remove(); } };
  }

  function build(d, o) {
    var p = el('section', 'tx-stage tx-final'), box = el('div', 'tx-final__in');
    var tick = el('span', 'tx-final__tick'); tick.setAttribute('aria-hidden', 'true');
    tick.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
    var first = (d.name || '').trim().split(/\s+/)[0];
    var h = el('h2', '', 'Your seat is reserved' + (first ? ', ' + first : '')); h.tabIndex = -1;
    var msg = el('p', 'tx-final__msg', d.email ? 'Your ticket and QR code have been sent to ' + d.email + '. Please present the code at registration.' : 'Your ticket and QR code have been sent by email.');
    var tk = el('div', 'tx-final__ticket'), t = el('div', 'tx-ticket'), m = el('div', 'tx-ticket__main'), stub = el('div', 'tx-ticket__stub');
    var logo = el('div', 'tx-ticket__logo'); logo.setAttribute('role', 'img'); logo.setAttribute('aria-label', 'TEDxAteneodeManilaU'); m.appendChild(logo);
    if (d.name) m.appendChild(el('strong', 'tx-ticket__name', d.name));
    var dl = el('dl', 'tx-ticket__rows');
    [['Date', o.when], ['Venue', o.where], ['Reference', d.reference]].forEach(function (r) { if (!r[1]) return; var x = el('div'); x.append(el('dt', '', r[0]), el('dd', '', r[1])); dl.appendChild(x); });
    m.appendChild(dl); Array.prototype.forEach.call(m.children, function (x, i) { x.style.setProperty('--i', i); });
    var st = el('span'); st.appendChild(el('small', '', d.seat ? 'Seat' : 'Admit')); st.appendChild(el('b', '', d.seat || 'One')); stub.appendChild(st);
    t.append(m, stub); tk.appendChild(t);
    var acts = el('div', 'tx-final__acts');
    if (o.start) {
      var cal = el('button', 'tx-btn tx-btn--inverse', 'Add to calendar'); cal.type = 'button';
      acts.appendChild(cal);
      addToCalendar(cal, { title: o.title || 'TEDxAteneodeManilaU', start: o.start, end: o.end, where: o.where, note: d.reference ? 'Registration reference: ' + d.reference : '' });
    }
    if (o.more) { var a = el('a', 'tx-btn tx-btn--quiet', o.more.label); a.href = o.more.href; a.style.setProperty('--i', 1); acts.appendChild(a); }
    box.append(tick, h, msg, tk, acts); p.appendChild(box);
    return { panel: p, heading: h, ticket: t };
  }

  function reserve(form, work, o) {
    form = $(form); o = o || {};
    var btn = form.querySelector('[type="submit"]'), display = form.style.display, timers = [];
    /* Keep the busy state up long enough to read, even when the server answers at once. */
    var ready = Promise.all([work, wait(o.preview ? 0 : 700)]).then(function (r) { return r[0] || {}; });
    if (btn && !o.preview) S.morph(btn, ready, { doneLabel: o.doneLabel || 'Seat reserved', hold: 1100 }).catch(function () {});
    return ready.then(function (d) {
      return wait(o.preview || S.reduced() ? 0 : 650).then(function () {
        if (S.reduced() || !form.animate) return;
        return form.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-14px)' }], { duration: 260, easing: 'cubic-bezier(0.4, 0, 1, 1)', fill: 'forwards' }).finished;
      }).then(function () {
        var h0 = form.offsetHeight, b = build(d, o), p = b.panel;
        form.getAnimations && form.getAnimations().forEach(function (a) { a.cancel(); });
        form.style.display = 'none'; form.insertAdjacentElement('afterend', p);
        if (!S.reduced() && p.animate) p.animate([{ height: h0 + 'px', opacity: 0 }, { opacity: 1, offset: 0.35 }, { height: p.offsetHeight + 'px', opacity: 1 }], { duration: 800, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
        function play() {
          timers.forEach(clearTimeout); p.classList.remove('is-on'); void p.offsetWidth; p.classList.add('is-on');
          timers = [setTimeout(function () { S.celebrate(b.ticket, { count: 130, spread: 80, into: p }); }, 1130)];
        }
        play();
        b.heading.focus({ preventScroll: true });
        if (!o.preview) setTimeout(function () { p.scrollIntoView({ block: 'center', behavior: S.reduced() ? 'auto' : 'smooth' }); }, 60);
        return {
          panel: p, replay: play, destroy: function () { this.reset(); },
          reset: function () { timers.forEach(clearTimeout); p.remove(); form.style.display = display; }
        };
      });
    }, function (err) {
      S.toaster.error(o.failMessage || 'Your registration could not be sent. Your answers are still here, so please check your connection and try again.');
      throw err;
    });
  }
  Object.assign(S, { reserve: reserve, calendarFile: calendarFile, calendarLinks: calendarLinks, addToCalendar: addToCalendar });
})();
