/* Writes the email templates in project/email/ and the Email component's preview from the same layout that
   the portal sends with (supabase/functions/email-adapter/layout.ts), so the two never drift apart.
   Usage: node tools/email.mjs   then build the book as usual. */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderEmail, pictureArt, SIGNATURE, LICENSE_LINE } from '../../supabase/functions/email-adapter/layout.ts';
const P = join(dirname(fileURLToPath(import.meta.url)), '../project');
const NAME = 'TEDxAteneodeManilaU', WHY = `You received this email because you registered for ${NAME}.`;
const EMAILS = {
  confirmation: { tab: 'Confirmation', header: 'event',
    subject: 'Your registration is confirmed', preheader: 'Please keep this email, because it holds the details that you need on the day.',
    heading: 'Your seat is reserved',
    body: [['Thank you for registering, ', { strong: '{{first_name}}' }, '. Your place is confirmed, and the details for the day are set out below.']],
    detail: [{ kind: 'item', due: '2027-04-17', title: 'TEDxAteneodeManilaU 2027', note: 'Leong Hall, Ateneo de Manila University' },
      { kind: 'facts', rows: [['Doors open', '1:00 PM, Manila time'], ['Name', '{{full_name}}'], ['Reference', '{{reference}}']] }],
    button: { label: 'View your registration', href: '{{registration_url}}' }, reason: WHY },
  reminder: { tab: 'Reminder', header: 'reminder',
    subject: 'The event is in one week', preheader: 'Doors open at 1:00 PM on Saturday, 17 April 2027.',
    eyebrow: { label: 'One week to go', tone: 'accent' }, heading: 'We look forward to seeing you on Saturday',
    body: ['The event takes place in one week. Please read these three points before you travel, because they will make your arrival easier.'],
    detail: { kind: 'steps', items: ['Bring this email, because it holds your reference.', 'Arrive from 1:00 PM, so that you are seated before the first talk.', 'If you can no longer attend, please release your seat for another guest.'] },
    button: { label: 'View your registration', href: '{{registration_url}}' }, reason: WHY },
  code: { tab: 'Code', header: 'code',
    subject: 'Your confirmation code', preheader: 'The code is valid for {{minutes}} minutes.',
    heading: 'Confirm your email address', body: ['Please enter this code on the registration page to continue.'],
    detail: { kind: 'code', label: 'Confirmation code', code: '{{code}}' },
    after: ['The code is valid for {{minutes}} minutes. If you did not request it, you may ignore this email, and nothing will change.'],
    reason: `You received this email because this address was entered on the ${NAME} website.` },
};
const SAMPLE = { first_name: 'Andrea', full_name: 'Andrea Santos', reference: 'SAMPLE-0001', code: '482913', minutes: '10' };
const words = (p) => [p].flat().map((x) => x.strong ?? x).join('');
function text(e) {
  const out = [e.heading, '', ...e.body.map(words), ''];
  for (const d of [e.detail].flat()) {
    if (d.kind === 'item') out.push(d.title, 'Saturday, 17 April 2027', d.note, '');
    if (d.kind === 'facts') out.push(...d.rows.map(([a, b]) => `${a}: ${b}`), '');
    if (d.kind === 'steps') out.push(...d.items.map((s, i) => `${i + 1}. ${s}`), '');
    if (d.kind === 'code') out.push(`${d.label}: ${d.code}`, '');
  }
  for (const a of e.after ?? []) out.push(words(a), '');
  if (e.button) out.push(`${e.button.label}: ${e.button.href}`, '');
  return [...out, '--', NAME, e.reason, LICENSE_LINE, ''].join('\n');
}
let tabs = '', panels = '', phone = '';
Object.entries(EMAILS).forEach(([key, e], i) => {
  const html = pictureArt(renderEmail({ ...e, art: 'event' })).replaceAll(SIGNATURE, NAME).replace(/cid:top\w+/, 'cid:header');
  if (/[\u2013\u2014]/.test(html)) throw new Error('A dash is in ' + key);
  writeFileSync(join(P, 'email', key + '.html'), html.replace('<html ', `<!-- Attach headers/${e.header}.jpg with the content ID "header". Replace every {{field}} and escape its value. -->\n<html `) + '\n');
  writeFileSync(join(P, 'email', key + '.txt'), text(e));
  const picture = 'data:image/jpeg;base64,' + readFileSync(join(P, 'email/headers/small', e.header + '.jpg')).toString('base64');
  let body = html.slice(html.indexOf('<body'), html.indexOf('</body>')).replace(/^<body[^>]*>/, '').replace(/^\s*<div style="display:none[\s\S]*?<\/div>/, '').replace('cid:header', picture).replace(/href="[^"]*" target="_blank"/g, 'href="#email" onclick="return false"');
  for (const [k, v] of Object.entries(SAMPLE)) body = body.replaceAll(`{{${k}}}`, v);
  phone ||= html.match(/@media \(max-width:600px\)\{(.*)\}/)[1].replace(/(^|\})(?=[.a-z])/g, '$1.mail ');
  tabs += `<button class="tx-utabs__tab" type="button" role="tab" id="mt${i}" aria-controls="mp${i}" aria-selected="${!i}"${i ? ' tabindex="-1"' : ''}>${e.tab}</button>`;
  panels += `\n  <div class="mail" role="tabpanel" id="mp${i}" aria-labelledby="mt${i}"${i ? ' hidden' : ''}>\n    <p class="mail__top"><b>${NAME}</b><span>${e.subject}</span></p>${body.trim()}\n  </div>`;
});
writeFileSync(join(P, 'components/Email/preview.html'), `<!-- @dsCard group="Messages" height=1080 subtitle="One header, one card and one button, in every email that the event sends" -->
<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Email</title>
<style>
#mails > .tx-utabs { max-width: 620px; margin-inline: auto; }
.mail { box-sizing: border-box; max-width: 620px; margin: 16px auto 0; border-radius: var(--r-lg); overflow: hidden; background: #000; box-shadow: inset 0 0 0 1px var(--line-strong); }
.mail__top { display: grid; gap: 2px; margin: 0; padding: 14px 20px; background: var(--s2); color: var(--ink-2); font-size: 0.875rem; }
.mail__top b { color: var(--ink); }
.mail a { color: inherit; }
@media (max-width: 600px) { ${phone} }
</style></head>
<body>
<div class="tx-frame">
  <div id="mails">
  <div class="tx-utabs" role="tablist" aria-label="Sample emails">${tabs}</div>${panels}
  </div>
  <p class="tx-cap">The names, the reference and the code are samples. Your own server fills in the real details.</p>
</div>
<script>window.TEDxStage.tabs('#mails');</script>
</body>
</html>
`);
writeFileSync(join(P, 'components/Email/code.html'), readFileSync(join(P, 'email/confirmation.html'), 'utf8'));
console.log('emails written');
