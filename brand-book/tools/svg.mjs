/* Builds project/svg: the icons (Lucide, plus our own stage icons), the graphics, a sprite and an index.
   Usage: node tools/svg.mjs */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), OUT = join(here, '../project/svg'), LU = join(here, '../../node_modules/lucide-react/dist/esm/icons');

/* name: when it is used. A meaning has one icon, so the whole site stays consistent. */
const ICONS = {
  'The event': { calendar: 'A date', 'calendar-plus': 'Add to calendar', clock: 'A time', 'map-pin': 'The venue or an address', ticket: 'A ticket or registration', 'qr-code': 'The code on a ticket', 'scan-qr-code': 'Check-in at the door', 'mic-vocal': 'A speaker or a talk', theater: 'A performance', 'list-ordered': 'The programme', coffee: 'A break', 'id-card-lanyard': 'A badge or a volunteer', users: 'The audience or a team', 'user-round': 'One person', lightbulb: 'An idea or the theme', quote: 'A confirmed quotation' },
  'Getting there': { navigation: 'Directions', 'bus-front': 'A bus or a jeepney', 'train-front': 'A train', 'square-parking': 'Parking', accessibility: 'Accessible entry or seating', 'door-open': 'An entrance', 'map': 'A map', phone: 'Telephone', luggage: 'Bag storage' },
  Actions: { 'arrow-right': 'Continue, or a link onward', 'arrow-left': 'Back', 'arrow-up-right': 'A link that leaves the site', download: 'Download', upload: 'Upload', copy: 'Copy', 'share-2': 'Share', link: 'A link', search: 'Search', 'sliders-horizontal': 'Filters', printer: 'Print', pencil: 'Edit', 'trash-2': 'Delete', plus: 'Add', minus: 'Remove one', x: 'Close', menu: 'Open the menu', ellipsis: 'More options', bookmark: 'Save', heart: 'Favourite', 'rotate-ccw': 'Try again', eye: 'Show', 'eye-off': 'Hide' },
  Controls: { check: 'Selected or completed', 'chevron-down': 'Opens below', 'chevron-up': 'Closes upward', 'chevron-left': 'Previous', 'chevron-right': 'Next', play: 'Play', pause: 'Pause', 'volume-2': 'Sound on', 'volume-x': 'Sound off', captions: 'Captions', maximize: 'Full screen', sun: 'Light theme', moon: 'Dark theme', globe: 'Language' },
  Messages: { 'circle-check': 'Success', 'triangle-alert': 'A warning or an error, in amber', info: 'Information', 'circle-question-mark': 'Help', bell: 'A notice', mail: 'Email', 'message-circle': 'A message', lock: 'Private or secure', 'shield-check': 'Privacy and consent', 'file-text': 'A document', image: 'A photograph', award: 'A certificate', 'wifi-off': 'No connection' },
};
/* Drawn for this event on the same grid, because Lucide has no equivalent. */
const STAGE = {
  'stage-light': ['The stage, or a principal moment', '<path d="M9.75 2.5h4.5l.9 3.75h-6.3z"/><path d="m8 9.5-3 5.5"/><path d="m16 9.5 3 5.5"/><path d="M12 9.5v3.5"/><ellipse cx="12" cy="19" rx="9" ry="2.5"/>'],
  'curtain-open': ['The event begins', '<path d="M3 4h18"/><path d="M4 4v16h3.5c0-3.6-1-5.2-1-7.4C9 11 10.5 8 10.5 4"/><path d="M20 4v16h-3.5c0-3.6 1-5.2 1-7.4C15 11 13.5 8 13.5 4"/>'],
  'curtain-closed': ['Not yet open, or ended', '<path d="M3 4h18"/><path d="M4 4v16h16V4"/><path d="M8 4v16"/><path d="M12 4v16"/><path d="M16 4v16"/>'],
  'stand-mic': ['A talk in progress', '<rect x="9.25" y="2.5" width="5.5" height="8.5" rx="2.75"/><path d="M9.25 6.75h5.5"/><path d="M12 11v9.5"/><path d="M8 21h8"/>'],
  'hall-seat': ['A seat, or the seating plan', '<rect x="7" y="3" width="10" height="10" rx="2.5"/><path d="M4 9.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9.5"/><path d="M7 13h10"/><path d="M7.5 18v3"/><path d="M16.5 18v3"/>'],
  'torn-ticket': ['Admitted, or a used ticket', '<path d="M12.5 6.5h-8A1.5 1.5 0 0 0 3 8v1.5a2.5 2.5 0 0 1 0 5V16a1.5 1.5 0 0 0 1.5 1.5h8z"/><rect x="16.2" y="6.2" width="4.6" height="11" rx="1.25" transform="rotate(12 18.5 11.7)"/><path d="M8 10.5v3"/>'],
  'cue-cards': ['Speaker notes or resources', '<rect x="3" y="8" width="13.5" height="11" rx="2"/><path d="M7.5 5h11.5a2 2 0 0 1 2 2v8"/><path d="M6.5 12h6.5"/><path d="M6.5 15.25h4"/>'],
  clicker: ['Slides or a presentation', '<rect x="7.75" y="2.5" width="8.5" height="19" rx="4.25"/><circle cx="12" cy="8" r="1.75"/><path d="M12 13.5v3"/>'],
};
const node = async (n) => { const { __iconData: d } = await import(pathToFileURL(join(LU, n + '.mjs')).href); if (!d) { const to = /from '\.\/([\w-]+)\.mjs'/.exec(readFileSync(join(LU, n + '.mjs'), 'utf8')); if (!to) throw new Error('no drawing in ' + n); return node(to[1]); } /* an older name for the same icon */ return d.node.map(([t, a]) => `<${t} ${Object.entries(a).filter(([k]) => k !== 'key').map(([k, v]) => `${k}="${v}"`).join(' ')}/>`).join(''); };
const ATTR = 'viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"';
rmSync(OUT, { recursive: true, force: true }); for (const d of ['icons', 'graphics']) mkdirSync(join(OUT, d), { recursive: true });
const list = [];
const icon = (name, use, group, inner, own) => { writeFileSync(join(OUT, 'icons', name + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" ${ATTR}>${inner}</svg>\n`); list.push({ name, use, group, inner, ...(own ? { own } : {}) }); };
for (const [n, [use, d]] of Object.entries(STAGE)) icon(n, use, 'The stage', d, true);
for (const [g, set] of Object.entries(ICONS)) for (const [n, use] of Object.entries(set)) icon(n, use, g, await node(n));
writeFileSync(join(OUT, 'sprite.svg'), `<svg xmlns="http://www.w3.org/2000/svg">\n${list.map((i) => `<symbol id="${i.name}" ${ATTR}>${i.inner}</symbol>`).join('\n')}\n</svg>\n`);

/* Graphics: line work only, in currentColor, with var(--accent) for the one lit element. */
const r = (n) => +n.toFixed(2), G = {};
const g = (name, use, w, h, body, extra = '') => { G[name] = { use, w, h }; writeFileSync(join(OUT, 'graphics', name + '.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none" stroke="currentColor"${extra}>${body}</svg>\n`); };
g('rule-ticks', 'A divider between major sections, marked like a stage ruler', 1200, 24, `<path d="M0 .5h1200" opacity=".5"/><path d="${Array.from({ length: 101 }, (_, i) => `M${i === 100 ? 1199.5 : i * 12 + .5} .5v${i % 10 === 0 ? 22 : i % 5 === 0 ? 13 : 7}`).join('')}" opacity=".7"/>`);
g('perforation', 'The tear line of a ticket or a pass', 1200, 24, `<path d="M18 12h1164" stroke-width="3" stroke-linecap="round" stroke-dasharray=".01 12"/><path d="M0 1a11 11 0 0 1 0 22M1200 1a11 11 0 0 0 0 22" stroke-width="1"/>`);
g('light-rings', 'Pools of light behind a number or a short heading', 1200, 480, Array.from({ length: 9 }, (_, i) => `<ellipse cx="600" cy="240" rx="${r(70 + 528 * (i / 8) ** 1.25)}" ry="${r(27 + 208 * (i / 8) ** 1.25)}" opacity="${r(.75 - i * .075)}"/>`).join(''));
{ const N = 34; g('curtain-folds', 'A quiet curtain at the edge of a section', 1200, 480, Array.from({ length: N }, (_, i) => { const x = i * 1200 / (N - 1), s = 16 * Math.sin(i * 1.9), f = i % 3; return `<path d="M${r(x)} 0C${r(x + s)} 170 ${r(x - s * .6)} 330 ${r(x + s * .8)} 480" opacity="${[.7, .4, .22][f]}" stroke-width="${[2, 1.25, 1][f]}"/>`; }).join('')); }
{ let s = '', n = 0; for (let row = 0; row < 9; row++) { const R = 330 + row * 52, c = 13 + row * 2, span = 1.02 + row * .012; for (let i = 0; i < c; i++) { const t = i / (c - 1) * 2 - 1, a = t * span / 2; if (Math.abs(t) < .001) { continue; } const X = 600 + R * Math.sin(a) * 1.16, Y = -150 + R * Math.cos(a); n++; const lit = row === 4 && i === 14; s += `<rect x="-14" y="-12" width="28" height="24" rx="7" transform="translate(${r(X)} ${r(Y)}) rotate(${r(-a * 57.3)})"${lit ? ' fill="var(--accent, #eb0028)" stroke="none"' : ''}/>`; } }
  g('hall-rows', 'Rows of seats with one lit. It is decorative, so it is not the plan of the venue', 1200, 660, `<ellipse cx="600" cy="60" rx="190" ry="44"/><g opacity=".85">${s}</g>`); }
g('corner-marks', 'Marks around one photograph or figure', 1200, 800, '<path d="M1 60V1h60M1139 1h60v59M1199 740v59h-60M61 799H1v-59" stroke-width="2"/>');
writeFileSync(join(OUT, 'index.json'), JSON.stringify({ icons: list.map(({ name, use, group, own }) => ({ name, use, group, ...(own ? { own } : {}) })), graphics: Object.entries(G).map(([name, v]) => ({ name, ...v })) }, null, 1) + '\n');
writeFileSync(join(OUT, 'LICENSE.txt'), 'The icons marked "own" in index.json, the graphics and the certificate were made for TEDxAteneodeManilaU.\nAll other icons are from Lucide (https://lucide.dev), under this licence:\n\n' + readFileSync(join(here, '../../node_modules/lucide-react/LICENSE'), 'utf8'));
console.log(list.length + ' icons, ' + Object.keys(G).length + ' graphics');
