/* calendarFile(event), calendarLinks(event) and addToCalendar(button, event).
   event: { title, start (ISO), end (ISO), where, note } */
(function () {
  var S = window.TEDxStage;
  function $(q) { return typeof q === 'string' ? document.querySelector(q) : q; }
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

  Object.assign(S, { calendarFile: calendarFile, calendarLinks: calendarLinks, addToCalendar: addToCalendar });
})();
