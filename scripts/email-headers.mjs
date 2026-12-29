// Draws the header at the top of every email: the whole logo on solid black, and dots growing into solid
// red beside it with the email's icon on top. Writes one SVG per picture name to the folder given; save each
// as public/email/top<name>.jpg, 1120 x 264. Usage: node scripts/email-headers.mjs <folder>
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import process from 'node:process'
const out = process.argv[2]
const icons = { due: 'alarm-clock', late: 'hourglass', assigned: 'clipboard-list', review: 'stamp', news: 'megaphone', event: 'mic-vocal', week: 'calendar-days',
  update: 'message-square-text', welcome: 'door-open', phone: 'smartphone', bell: 'bell-ring', telegram: 'send', code: 'key-round', report: 'chart-column',
  links: 'folder-open', clear: 'circle-check-big' }
const W = 560, H = 132, RED = '#EB0028', STEP = 8

function icon(name, cx, cy, size) {
  const file = ['.js', '.mjs'].map(end => { try { return readFileSync(`node_modules/lucide-react/dist/esm/icons/${name}${end}`, 'utf8') } catch { return '' } }).join('')
  const shapes = [...file.matchAll(/\[\s*"(path|circle|rect|line|polyline|ellipse)",\s*\{([\s\S]*?)\}\s*\]/g)].map(([, tag, attrs]) =>
    `<${tag} ${[...attrs.matchAll(/(\w+):\s*"([^"]*)"/g)].filter(([, key]) => key !== 'key').map(([, key, value]) => `${key}="${value}"`).join(' ')}/>`)
  if (!shapes.length) throw new Error(`No icon called ${name}`)
  return `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${size / 24})" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${shapes.join('')}</g>`
}

let dots = ''
for (let row = -1; row <= H / STEP + 1; row++) for (let col = 46; col <= W / STEP + 1; col++) {
  const x = col * STEP + (row % 2 ? STEP / 2 : 0), y = row * STEP
  const r = STEP * 0.74 * Math.min(1, Math.max(0, (x - 376 + (y - H / 2) * 0.3) / 118)) ** 0.9
  if (x >= 374 && r > 0.25) dots += `<circle cx="${x}" cy="${y}" r="${r.toFixed(2)}" fill="${RED}"/>`
}
const logo = readFileSync('public/email/logo.png').toString('base64')
mkdirSync(out, { recursive: true })
for (const [name, lucide] of Object.entries(icons)) writeFileSync(`${out}/top${name}.svg`,
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W * 2}" height="${H * 2}"><rect width="${W}" height="${H}" fill="#000"/>${dots}`
  + `<image href="data:image/png;base64,${logo}" x="30" y="${H / 2 - 24}" width="313" height="48"/>${icon(lucide, 506, H / 2, 56)}</svg>`)
