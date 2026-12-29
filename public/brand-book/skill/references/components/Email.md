# Email

The standard layout for every email that the event sends: the whole logo beside red dots, one card, and one red button. It is the layout that the core team dashboard sends with, prepared for the event website.

Three templates are ready in `assets/email/`: a confirmation, a reminder and a code. Each has an HTML file, a plain text version and a header picture. The markup on this page is the confirmation. Read the **Email standard** in the guides before changing one.

**What you provide**
- A value for each `{{field}}`, escaped for HTML by your own server.
- The header picture, attached to the message with the content ID `header`, so that nothing loads from the web.
- The plain text version, sent as the alternative part of the same message.

**Rules**
- Keep the header, the footer and the licence line in every email.
- One email has one purpose and one red button.
- The look is dark in every mail app. Never remove the repeated gradients or the `gmail-screen` wrappers, because they keep the text readable when an app changes the colours.
- These files are templates only. The library contains no mailing list and sends nothing.

## Working markup

```html
<!doctype html>
<!-- Attach headers/event.jpg with the content ID "header". Replace every {{field}} and escape its value. -->
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" style="color-scheme:dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>Your registration is confirmed</title>
<style>
:root{color-scheme:dark;supported-color-schemes:dark}
body{margin:0;padding:0;-webkit-text-size-adjust:100%;text-size-adjust:100%}
a{color:inherit}
@media (max-width:600px){.px{padding-left:20px!important;padding-right:20px!important}.outer{padding:18px 8px 24px!important}.h1{font-size:28px!important;line-height:33px!important}.btn{width:100%!important;box-sizing:border-box!important;display:block!important}table.btn{display:table!important}}
/* Gmail on iOS: undo its full colour inversion on text. */
u + .body .gmail-screen{background:#000;mix-blend-mode:screen}
u + .body .gmail-diff{background:#000;mix-blend-mode:difference}
/* Outlook.com dark mode: keep the designed colours. */
[data-ogsc] .tx{color:#f5f5f2!important}
[data-ogsc] .t2{color:#cbcbc6!important}
[data-ogsc] .mt{color:#9a9a94!important}
[data-ogsb] .bg{background-color:#000000!important}
[data-ogsb] .card{background-color:#141416!important}
[data-ogsb] .box{background-color:#1a1a1d!important}
[data-ogsb] .chip{background-color:#212125!important}
</style>
</head>
<body class="body bg" bgcolor="#000000" style="margin:0;padding:0;background-color:#000000;background-image:linear-gradient(#000000,#000000)">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:#000000">Please keep this email, because it holds the details that you need on the day.&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;&#847;&zwnj;&nbsp;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="bg" bgcolor="#000000" style="background-color:#000000;background-image:linear-gradient(#000000,#000000)">
<tr><td class="outer" align="center" style="padding:32px 12px 40px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">

<tr><td class="card" bgcolor="#141416" style="background-color:#141416;background-image:linear-gradient(#141416,#141416);border:1px solid #2a2a2f;border-radius:24px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td style="background:#000000;border-radius:23px 23px 0 0"><img src="cid:header" width="560" alt="TEDxAteneodeManilaU, x = independently organized TED event" style="display:block;width:100%;height:auto;border:0;border-radius:23px 23px 0 0;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:16px;line-height:24px;font-weight:700;color:#f5f5f2"></td></tr>
<tr><td class="px" style="padding:24px 32px 16px">

<div class="gmail-screen"><div class="gmail-diff"><h1 class="tx h1" style="margin:0 0 12px;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:32px;line-height:38px;font-weight:800;letter-spacing:-0.8px;color:#f5f5f2">Your seat is reserved</h1>
<p class="t2" style="margin:0 0 16px;font-family:Karla,Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:27px;color:#cbcbc6">Thank you for registering, <strong class="tx" style="font-weight:700;color:#f5f5f2">{{first_name}}</strong>. Your place is confirmed, and the details for the day are set out below.</p></div></div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="box" bgcolor="#1a1a1d" style="margin:4px 0 24px;background-color:#1a1a1d;background-image:linear-gradient(#1a1a1d,#1a1a1d);border:1px solid #2a2a2f;border-radius:18px"><tr><td width="86" valign="middle" style="padding:16px 0 16px 16px"><table role="presentation" width="70" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" bgcolor="#EB0028" style="background-color:#EB0028;background-image:linear-gradient(#EB0028,#EB0028);border-radius:12px 12px 0 0;padding:4px 0;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:18px;font-weight:700;color:#ffffff">Apr</td></tr>
<tr><td class="chip" align="center" bgcolor="#2a2a2f" style="background-color:#2a2a2f;background-image:linear-gradient(#2a2a2f,#2a2a2f);border-radius:0 0 12px 12px;padding:4px 0 7px"><div class="gmail-screen"><div class="gmail-diff"><div class="tx" style="font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:28px;line-height:32px;font-weight:800;color:#f5f5f2">17</div><div class="t2" style="font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:16px;color:#cbcbc6">Sat</div></div></div></td></tr></table></td>
<td width="100%" valign="middle" style="padding:16px 18px"><div class="gmail-screen"><div class="gmail-diff"><div class="tx" style="font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:18px;line-height:25px;font-weight:700;letter-spacing:-0.2px;color:#f5f5f2;word-break:break-word;overflow-wrap:anywhere">TEDxAteneodeManilaU 2027</div>
<div class="mt" style="margin-top:4px;font-family:Karla,Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:22px;color:#9a9a94">Leong Hall, Ateneo de Manila University</div></div></div></td></tr></table><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="box" bgcolor="#1a1a1d" style="margin:4px 0 24px;background-color:#1a1a1d;background-image:linear-gradient(#1a1a1d,#1a1a1d);border:1px solid #2a2a2f;border-radius:16px">
<tr><td style="padding:3px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr>
<td class="mt" style="padding:13px 0;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;color:#9a9a94"><div class="gmail-screen"><div class="gmail-diff">Doors open</div></div></td>
<td class="tx" align="right" style="padding:13px 0 13px 12px;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:22px;font-weight:600;color:#f5f5f2;word-break:break-word;overflow-wrap:anywhere"><div class="gmail-screen"><div class="gmail-diff">1:00 PM, Manila time</div></div></td>
</tr><tr>
<td class="mt" style="padding:13px 0;border-top:1px solid #2a2a2f;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;color:#9a9a94"><div class="gmail-screen"><div class="gmail-diff">Name</div></div></td>
<td class="tx" align="right" style="padding:13px 0 13px 12px;border-top:1px solid #2a2a2f;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:22px;font-weight:600;color:#f5f5f2;word-break:break-word;overflow-wrap:anywhere"><div class="gmail-screen"><div class="gmail-diff">{{full_name}}</div></div></td>
</tr><tr>
<td class="mt" style="padding:13px 0;border-top:1px solid #2a2a2f;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:14px;line-height:22px;color:#9a9a94"><div class="gmail-screen"><div class="gmail-diff">Reference</div></div></td>
<td class="tx" align="right" style="padding:13px 0 13px 12px;border-top:1px solid #2a2a2f;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:22px;font-weight:600;color:#f5f5f2;word-break:break-word;overflow-wrap:anywhere"><div class="gmail-screen"><div class="gmail-diff">{{reference}}</div></div></td>
</tr></table></td></tr></table>

<table role="presentation" class="btn" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px"><tr>
<td align="center" bgcolor="#EB0028" style="background-color:#EB0028;background-image:linear-gradient(#EB0028,#EB0028);border-radius:12px">
<a href="{{registration_url}}" target="_blank" class="btn" style="display:inline-block;padding:15px 32px;background-color:#EB0028;background-image:linear-gradient(#EB0028,#EB0028);border-radius:12px;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:17px;line-height:22px;font-weight:700;color:#ffffff;text-decoration:none">View your registration</a>
</td></tr></table>
<div class="gmail-screen"><div class="gmail-diff"><p class="mt" style="margin:0 0 12px;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:20px;color:#9a9a94">If the button does not open, <a class="mt" href="{{registration_url}}" target="_blank" style="color:#9a9a94;text-decoration:underline">use this link instead</a>.</p></div></div>
</td></tr>
</table>
</td></tr>
<tr><td class="px" align="center" style="padding:24px 24px 8px"><div class="gmail-screen"><div class="gmail-diff">
<p class="t2" style="margin:0 0 8px;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:13px;line-height:20px;font-weight:600;color:#cbcbc6">TEDxAteneodeManilaU</p>
<p class="mt" style="margin:0 0 8px;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:19px;color:#9a9a94">You received this email because you registered for TEDxAteneodeManilaU.</p>
<p class="mt" style="margin:0;font-family:Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:12px;line-height:19px;color:#9a9a94">This independent TEDx event is operated under license from TED.</p></div></div>
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>
```
