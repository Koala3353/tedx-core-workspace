"""Builds the registration email: a template with {{placeholders}}, a filled sample and a text version.
Run after changing it: python3 -I tools/email.py, then the usual build."""
import pathlib
O = pathlib.Path(__file__).resolve().parent.parent / 'project' / 'email'
BASE = 'https://koala3353.github.io/tedx-core-workspace/brand-book/assets/email/'
RED, PAGE, CARD, BOX, LINE, INK, INK2, MUTED, BTN = '#eb0028', '#0b0b0c', '#000000', '#141416', '#2a2a2f', '#f5f5f2', '#cbcbc6', '#a3a39e', '#2a2a2f'
F = "font-family:Inter,'Helvetica Neue',Helvetica,Arial,sans-serif;"
fill = lambda c: f'background-color:{c};background-image:linear-gradient({c},{c})'
# Gmail on iPhone inverts colours in dark mode. This pair of wrappers turns the text back.
keep = lambda h: f'<div class="gs"><div class="gd">{h}</div></div>'
T = 'role="presentation" cellpadding="0" cellspacing="0" border="0"'
def row(a, b, first=False):
    bt = '' if first else f'border-top:1px solid {LINE};'
    return (f'<tr><td class="mt" valign="top" width="116" style="{bt}padding:14px 12px 14px 0;{F}font-size:14px;line-height:22px;color:{MUTED}">{keep(a)}</td>'
            f'<td class="tx" valign="top" style="{bt}padding:14px 0;{F}font-size:15px;line-height:22px;color:{INK}">{keep(b)}</td></tr>')
def small(t, m='0 0 10px'): return f'<p class="mt" style="margin:{m};{F}font-size:13px;line-height:20px;color:{MUTED}">{t}</p>'
html = f'''<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" style="color-scheme:dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>Your seat at TEDxAteneodeManilaU is reserved</title>
<style>
:root{{color-scheme:dark;supported-color-schemes:dark}}
body{{margin:0;padding:0;-webkit-text-size-adjust:100%;text-size-adjust:100%}}
img{{border:0;display:block}}
@media (max-width:600px){{.px{{padding-left:20px!important;padding-right:20px!important}}.outer{{padding:0 0 24px!important}}.card{{border-radius:0!important;border-left:0!important;border-right:0!important}}.h1{{font-size:26px!important;line-height:32px!important}}.stub{{width:84px!important}}.seat{{font-size:26px!important}}}}
/* Gmail on iPhone: undo its colour inversion on text. */
u + .body .gs{{background:#000;mix-blend-mode:screen}}
u + .body .gd{{background:#000;mix-blend-mode:difference}}
/* Outlook.com in dark mode: keep the designed colours. */
[data-ogsc] .tx{{color:{INK}!important}}[data-ogsc] .t2{{color:{INK2}!important}}[data-ogsc] .mt{{color:{MUTED}!important}}
[data-ogsb] .bg{{background-color:{PAGE}!important}}[data-ogsb] .card{{background-color:{CARD}!important}}[data-ogsb] .box{{background-color:{BOX}!important}}[data-ogsb] .btn{{background-color:{BTN}!important}}[data-ogsb] .tk{{background-color:#ffffff!important}}
</style>
</head>
<body class="body bg" bgcolor="{PAGE}" style="margin:0;padding:0;{fill(PAGE)}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:{PAGE}">Your ticket and QR code are inside. Doors open at {{{{doors_time}}}} on {{{{event_date}}}}.{'&#847;&zwnj;&nbsp;' * 40}</div>
<table {T} width="100%" class="bg" bgcolor="{PAGE}" style="{fill(PAGE)}"><tr><td class="outer" align="center" style="padding:28px 12px 36px">
<table {T} width="100%" class="card" bgcolor="{CARD}" style="max-width:600px;{fill(CARD)};border:1px solid {LINE};border-radius:18px;overflow:hidden">

<tr><td align="center" style="padding:32px 20px 0"><img src="{BASE}logo-on-black.png" width="240" alt="TEDxAteneodeManilaU, x = independently organized TED event" style="width:240px;max-width:100%;height:auto;{F}font-size:20px;color:{INK}"></td></tr>
<tr><td align="center" style="padding:24px 20px 26px"><img src="{BASE}voice-line.gif" width="240" height="32" alt="" style="width:240px;max-width:100%;height:auto"></td></tr>

<tr><td class="px" align="center" style="padding:4px 40px 28px">{keep(f"""
<h1 class="tx h1" style="margin:0 0 12px;{F}font-size:32px;line-height:38px;font-weight:700;letter-spacing:-0.5px;color:{INK}">Your seat is reserved, {{{{first_name}}}}</h1>
<p class="t2" style="margin:0;{F}font-size:16px;line-height:26px;color:{INK2}">Thank you for registering. This email is your ticket, so please keep it and present the QR code when you arrive.</p>""")}
</td></tr>

<tr><td class="px" style="padding:0 40px">
<table {T} width="100%" class="tk" bgcolor="#ffffff" style="background-color:#ffffff;border-radius:6px;border-collapse:separate;overflow:hidden"><tr>
<td valign="top" style="padding:22px 20px 20px">
<img src="{BASE}logo-on-white.png" width="150" alt="TEDxAteneodeManilaU" style="width:150px;max-width:100%;height:auto;margin:0 0 16px;{F}font-size:14px;color:#111112">
<div style="{F}font-size:21px;line-height:27px;font-weight:600;letter-spacing:-0.3px;color:#111112;word-break:break-word">{{{{full_name}}}}</div>
<div style="margin-top:12px;padding-top:12px;border-top:1px solid #dcdcde;{F}font-size:14px;line-height:21px;color:#3b3b3d">{{{{event_date}}}}<br>Doors open at {{{{doors_time}}}}<br>{{{{venue}}}}<br>Reference {{{{reference}}}}</div>
</td>
<td class="stub" align="center" valign="middle" width="112" style="width:112px;border-left:2px dotted #a9a9ad;padding:20px 6px">
<div style="{F}font-size:13px;line-height:18px;color:#67676a">Seat</div>
<div class="seat" style="{F}font-size:36px;line-height:42px;font-weight:700;letter-spacing:-1px;color:#111112">{{{{seat}}}}</div>
</td></tr></table>
</td></tr>

<tr><td align="center" style="padding:28px 20px 8px">
<table {T}><tr><td bgcolor="#ffffff" style="{fill('#ffffff')};border-radius:14px;padding:18px"><img src="{{{{qr_url}}}}" width="184" height="184" alt="Your entry QR code. If it does not load, give the reference {{{{reference}}}} at registration." style="width:184px;height:184px;{F}font-size:14px;line-height:20px;color:#111111"></td></tr></table>
</td></tr>
<tr><td class="px" align="center" style="padding:6px 40px 26px">{keep(small('If the code does not load, the registration desk can find you by your reference, <span class="tx" style="color:'+INK+';font-weight:600;white-space:nowrap">{{reference}}</span>.', '0'))}</td></tr>

<tr><td align="center" style="padding:0 20px 34px">
<table {T}><tr><td class="btn" align="center" bgcolor="{BTN}" style="{fill(BTN)};border:1px solid #6b6b72;border-radius:12px"><a href="{{{{calendar_url}}}}" target="_blank" style="display:block;padding:14px 26px;{F}font-size:16px;line-height:20px;font-weight:600;color:{INK};text-decoration:none">{keep(f'<span class="tx" style="color:{INK}">Add to calendar</span>')}</a></td></tr></table>
</td></tr>

<tr><td class="px" style="padding:0 40px 14px">
{keep(f'<h2 class="tx" style="margin:0 0 6px;{F}font-size:20px;line-height:26px;font-weight:700;letter-spacing:-0.2px;color:{INK}">For the day</h2>')}
<table {T} width="100%" style="border-top:1px solid #55555c;border-bottom:1px solid {LINE}">
{row('Arrival', 'Doors open at {{doors_time}}, and the first talk begins at <span style="white-space:nowrap">{{first_talk_time}}</span>. Please allow time for registration.', True)}
{row('Venue', '{{venue}}<br><a class="tx" href="{{map_url}}" target="_blank" style="color:'+INK+';font-weight:600;text-decoration:underline">Open the map</a>')}
{row('Ticket', '{{ticket_type}}. {{ticket_note}}')}
{row('Programme', '<a class="tx" href="{{programme_url}}" target="_blank" style="color:'+INK+';font-weight:600;text-decoration:underline">View the speakers and the schedule</a>')}
</table></td></tr>

<tr><td class="px" style="padding:12px 40px 34px">{keep(f'<p class="t2" style="margin:0;{F}font-size:15px;line-height:24px;color:{INK2}">If you are no longer able to attend, please <a class="tx" href="{{{{release_url}}}}" target="_blank" style="color:{INK};font-weight:600;text-decoration:underline">release your seat</a> so that it can be offered to someone else.</p>')}</td></tr>

<tr><td class="px" style="padding:22px 40px 28px;border-top:1px solid {LINE}">{keep(
small('This independent TEDx event is operated under license from TED. TEDx is a program of local, self-organized events, and you can read about it at <a class="mt" href="https://www.ted.com/tedx" target="_blank" style="color:'+MUTED+';text-decoration:underline">ted.com/tedx</a>.')
+ small('You received this email because you registered for TEDxAteneodeManilaU. Your address is used only for information about this event. For assistance, please reply to this email.', '0'))}</td></tr>
</table>
</td></tr></table>
</body>
</html>
'''
text = '''Your seat is reserved, {{first_name}}

Thank you for registering for TEDxAteneodeManilaU. This email is your ticket, so please keep it and give your reference at registration.

Reference: {{reference}}
Name: {{full_name}}
Seat: {{seat}}
Ticket: {{ticket_type}}. {{ticket_note}}

Date: {{event_date}}
Doors open at {{doors_time}}, and the first talk begins at {{first_talk_time}}.
Venue: {{venue}}
Map: {{map_url}}

Add to calendar: {{calendar_url}}
View the programme: {{programme_url}}

If you are no longer able to attend, please release your seat so that it can be offered to someone else: {{release_url}}

This independent TEDx event is operated under license from TED. The TEDx program: https://www.ted.com/tedx
You received this email because you registered for TEDxAteneodeManilaU. Your address is used only for information about this event. For assistance, please reply to this email.
'''
sample = {'first_name': 'Juan', 'full_name': 'Juan dela Cruz', 'reference': 'ADMU-2714', 'seat': 'B14', 'event_date': 'Saturday, 17 April 2027', 'doors_time': '1:00 PM',
          'first_talk_time': '2:00 PM', 'venue': 'Leong Hall, Ateneo de Manila University', 'ticket_type': 'Student', 'ticket_note': 'A valid Ateneo ID is required on entry.',
          'qr_url': 'sample-qr.png', 'map_url': '#', 'calendar_url': '#', 'programme_url': '#', 'release_url': '#'}
shown = html.replace(BASE, '')
for k, v in sample.items(): shown = shown.replace('{{' + k + '}}', v)
assert '{{' not in shown
(O / 'registration-confirmed.html').write_text(html); (O / 'registration-confirmed.txt').write_text(text); (O / 'registration-confirmed.sample.html').write_text(shown)
print('email', len(html), 'characters')
