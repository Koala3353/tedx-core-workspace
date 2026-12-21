// Shared HTML layout for every workspace email. Table-based with inline styles so Gmail, Apple Mail and
// Outlook all render it, single column, max 560px wide.
//
// Fixed dark theme, matching the workspace (black ground, raised cards, white type, TEDx red). It is dark in
// every mail app, light mode included, and is built to come through each app's own dark mode unchanged:
// - Apple Mail and iOS Mail: color-scheme is declared dark only, so they leave it alone.
// - Gmail on Android and Outlook mobile only darken light colours; nothing here is light except type.
// - Gmail on iOS inverts every colour. Backgrounds are repeated as background-image gradients, which it does
//   not touch, and text sits inside the gmail-screen/gmail-diff blend pair, which flips inverted type back.
//   The red button keeps its gradient; if its white label is flipped to black it still reads (about 4.6:1).
// - Outlook.com rewrites colours under [data-ogsc]/[data-ogsb]; those rules pin them back.
//
// Every dynamic value goes through esc(); callers pass plain text, never HTML.

export const LICENSE_LINE='This independent TEDx event is operated under license from TED.'
export const SIGNATURE='TEDxAteneodeManilaU Core Workspace'
// The relay (apps-script/Code.gs) refuses html over 50,000 characters; Gmail clips around 102 KB.
export const MAX_HTML=50000

export type Inline=string|{strong:string}
export type Paragraph=Inline|Inline[]
export type Detail=
  |{kind:'facts';rows:Array<[label:string,value:string]>}
  |{kind:'code';label:string;code:string}
export type EmailLayout={
  subject:string
  preheader:string
  // A short label above the heading, like the chips in the workspace ("Due today", "New task").
  eyebrow?:{label:string;tone?:'accent'}
  heading:string
  body:Paragraph[]
  detail?:Detail
  button?:{label:string;href:string}
  after?:Paragraph[]
  reason:string
}

const RED='#EB0028'
// The workspace's dark tokens (src/styles/tokens.css), as solid colours because mail apps drop rgba borders.
const PAGE='#0b0b0c',CARD='#141416',BOX='#1a1a1d',CHIP='#212125',LINE='#2a2a2f',INK='#f5f5f2',INK2='#cbcbc6',MUTED='#9a9a94'
const SANS="Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
const BODY="Karla,Inter,system-ui,-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
// A background Gmail on iOS will not invert: the colour again as a flat gradient image.
const fill=(c:string)=>`background-color:${c};background-image:linear-gradient(${c},${c})`
// Text wrapped so Gmail on iOS flips its inversion back (see the styles in renderEmail). Other apps ignore it.
const keep=(html:string)=>`<div class="gmail-screen"><div class="gmail-diff">${html}</div></div>`
const MONO="'SF Mono',SFMono-Regular,Menlo,Consolas,'Liberation Mono','Courier New',monospace"

export function esc(value:string):string {
  return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;')
}

function inline(part:Paragraph):string {
  const parts=Array.isArray(part)?part:[part]
  return parts.map(p=>typeof p==='string'?esc(p):`<strong class="tx" style="font-weight:700;color:${INK}">${esc(p.strong)}</strong>`).join('')
}

function paragraphs(list:Paragraph[]):string {
  return list.map(p=>`<p class="t2" style="margin:0 0 16px;font-family:${BODY};font-size:16px;line-height:26px;color:${INK2}">${inline(p)}</p>`).join('')
}

function detail(d:Detail):string {
  if(d.kind==='code') {
    // Plain text so it can be selected and copied; letter-spacing does not add characters to the copy.
    return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 24px"><tr>
<td class="box" align="center" bgcolor="${BOX}" style="${fill(BOX)};border:1px solid ${LINE};border-radius:16px;padding:22px 12px">${keep(`
<div class="mt" style="font-family:${SANS};font-size:13px;line-height:18px;color:${MUTED};margin:0 0 8px">${esc(d.label)}</div>
<div class="tx" style="font-family:${MONO};font-size:36px;line-height:44px;font-weight:700;letter-spacing:8px;padding-left:8px;color:${INK};-webkit-user-select:all;user-select:all">${esc(d.code)}</div>`)}
</td></tr></table>`
  }
  const rows=d.rows.map(([label,value],i)=>`<tr>
<td class="mt" style="padding:13px 0;${i?`border-top:1px solid ${LINE};`:''}font-family:${SANS};font-size:14px;line-height:22px;color:${MUTED}">${keep(esc(label))}</td>
<td class="tx" align="right" style="padding:13px 0 13px 12px;${i?`border-top:1px solid ${LINE};`:''}font-family:${SANS};font-size:15px;line-height:22px;font-weight:600;color:${INK};word-break:break-word;overflow-wrap:anywhere">${keep(esc(value))}</td>
</tr>`).join('')
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="box" bgcolor="${BOX}" style="margin:4px 0 24px;${fill(BOX)};border:1px solid ${LINE};border-radius:16px">
<tr><td style="padding:3px 18px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${rows}</table></td></tr></table>`
}

function button(b:{label:string;href:string}):string {
  // A pill like the workspace's main button. 14px + 20px + 14px padding gives a 48px tap target.
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px"><tr>
<td align="center" bgcolor="${RED}" style="${fill(RED)};border-radius:999px">
<a href="${esc(b.href)}" target="_blank" style="display:inline-block;padding:14px 30px;${fill(RED)};border-radius:999px;font-family:${SANS};font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none">${esc(b.label)}&nbsp;&nbsp;&rarr;</a>
</td></tr></table>`
}

// Under everything else in the card, for mail apps that block the button.
function fallback(href:string):string {
  return href.startsWith('mailto:')?'':keep(`<p class="mt" style="margin:4px 0 12px;font-family:${SANS};font-size:12px;line-height:19px;color:${MUTED};word-break:break-all">If the button doesn't work, open this link: <a class="mt" href="${esc(href)}" target="_blank" style="color:${MUTED};text-decoration:underline">${esc(href)}</a></p>`)
}

function eyebrow(e:{label:string;tone?:'accent'}):string {
  // Urgent labels are a solid red pill with white type, like the button, so they need no Gmail fix.
  // Red text is kept outside the fix because it breaks red (Gmail's inversion keeps red red anyway).
  const accent=e.tone==='accent'
  const bg=accent?RED:CHIP
  const label=`<span class="${accent?'':'t2'}" style="color:${accent?'#ffffff':INK2}">${esc(e.label)}</span>`
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 14px"><tr>
<td class="${accent?'':'chip'}" bgcolor="${bg}" style="${fill(bg)};border-radius:999px;padding:5px 12px;font-family:${SANS};font-size:13px;line-height:18px;font-weight:700;color:${accent?'#ffffff':INK2}">${accent?label:keep(label)}</td>
</tr></table>`
}

export function renderEmail(e:EmailLayout):string {
  // Zero-width padding keeps inbox previews from pulling in body text after the preheader.
  const pad='&#847;&zwnj;&nbsp;'.repeat(40)
  return `<!doctype html>
<html lang="en" xmlns="http://www.w3.org/1999/xhtml" style="color-scheme:dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,date=no,address=no,email=no">
<meta name="color-scheme" content="dark">
<meta name="supported-color-schemes" content="dark">
<title>${esc(e.subject)}</title>
<style>
:root{color-scheme:dark;supported-color-schemes:dark}
body{margin:0;padding:0;-webkit-text-size-adjust:100%;text-size-adjust:100%}
a{color:inherit}
@media (max-width:600px){.px{padding-left:22px!important;padding-right:22px!important}.outer{padding:14px 8px 24px!important}.h1{font-size:24px!important;line-height:30px!important}}
/* Gmail on iOS: undo its full colour inversion on text. */
u + .body .gmail-screen{background:#000;mix-blend-mode:screen}
u + .body .gmail-diff{background:#000;mix-blend-mode:difference}
/* Outlook.com dark mode: keep the designed colours. */
[data-ogsc] .tx{color:${INK}!important}
[data-ogsc] .t2{color:${INK2}!important}
[data-ogsc] .mt{color:${MUTED}!important}
[data-ogsb] .bg{background-color:${PAGE}!important}
[data-ogsb] .card{background-color:${CARD}!important}
[data-ogsb] .box{background-color:${BOX}!important}
[data-ogsb] .chip{background-color:${CHIP}!important}
</style>
</head>
<body class="body bg" bgcolor="${PAGE}" style="margin:0;padding:0;${fill(PAGE)}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;font-size:1px;line-height:1px;color:${PAGE}">${esc(e.preheader)}${pad}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="bg" bgcolor="${PAGE}" style="${fill(PAGE)}">
<tr><td class="outer" align="center" style="padding:28px 12px 36px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
<tr><td class="px" style="padding:4px 6px 18px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="font-family:${SANS};font-size:20px;line-height:24px;font-weight:800;letter-spacing:-0.3px;color:${RED}">TEDx</td>
<td style="font-family:${SANS};font-size:20px;line-height:24px;font-weight:700;letter-spacing:-0.3px">${keep(`<span class="tx" style="color:${INK}">AteneodeManilaU</span>`)}</td>
</tr><tr><td colspan="2" style="padding-top:2px;font-family:${SANS};font-size:11px;line-height:16px"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="color:${RED};font-weight:700;font-family:${SANS};font-size:11px;line-height:16px">x</td>
<td style="font-family:${SANS};font-size:11px;line-height:16px">${keep(`<span class="mt" style="color:${MUTED}">&nbsp;= independently organized TED event</span>`)}</td>
</tr></table></td></tr></table></td></tr>
<tr><td class="card px" bgcolor="${CARD}" style="${fill(CARD)};border:1px solid ${LINE};border-radius:22px;padding:30px 30px 14px">
${e.eyebrow?eyebrow(e.eyebrow):''}
${keep(`<h1 class="tx h1" style="margin:0 0 14px;font-family:${SANS};font-size:26px;line-height:32px;font-weight:800;letter-spacing:-0.5px;color:${INK}">${esc(e.heading)}</h1>
${paragraphs(e.body)}`)}
${e.detail?detail(e.detail):''}
${e.button?button(e.button):''}
${e.after?keep(paragraphs(e.after)):''}
${e.button?fallback(e.button.href):''}
</td></tr>
<tr><td class="px" style="padding:22px 6px 8px">${keep(`
<p class="t2" style="margin:0 0 8px;font-family:${SANS};font-size:13px;line-height:20px;font-weight:600;color:${INK2}">${esc(SIGNATURE)}</p>
<p class="mt" style="margin:0 0 8px;font-family:${SANS};font-size:12px;line-height:19px;color:${MUTED}">${esc(e.reason)}</p>
<p class="mt" style="margin:0;font-family:${SANS};font-size:12px;line-height:19px;color:${MUTED}">${esc(LICENSE_LINE)}</p>`)}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`
}

// Returns the HTML only when it fits the relay limit, so an oversized render falls back to text-only.
export function htmlPart(e:EmailLayout):{html?:string} {
  const html=renderEmail(e)
  return html.length<=MAX_HTML?{html}:{}
}
