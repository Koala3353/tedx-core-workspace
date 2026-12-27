/* Photograph every preview for the library cards. Needs Google Chrome and the local preview server.
   Usage: node tools/thumbs.mjs http://localhost:5191/brand-book/ [Name ...]   then rebuild with tools/site.py.
   If Chrome closes part way through, run it again with the names that are left. */
import { spawn } from 'node:child_process';
import { mkdtempSync, writeFileSync, readdirSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'site-src', 'thumbs'); mkdirSync(OUT, { recursive: true });
const PORT = +(process.env.PORT || 9333); // give each run its own port when several run at once
const base = process.argv[2].replace(/\/$/, ''), only = process.argv.slice(3);
const OPEN = { PageTransition: '[data-kind=fade]', Dialog: '#o1', Popover: '#mt', Toast: '#t1', Toaster: '#ok,#info,#warn', DateRangePicker: '#dr button' };
const WAIT = { TextEffects: 5000, ConfirmationEmail: 4500, LoadingLogo: 1500, DateRangePicker: 1800 };
const names = only.length ? only : readdirSync(join(ROOT, 'project', 'components')).filter((n) => /^[A-Z]/.test(n) && n !== 'Cover');
const tmp = mkdtempSync(join(tmpdir(), 'thumbs-')), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + join(tmp, 'p'), '--remote-debugging-port=' + PORT + '', 'about:blank'], { stdio: 'ignore' });
try {
  let list; for (let i = 0; i < 40 && !list; i++) { await sleep(250); list = await fetch('http://127.0.0.1:' + PORT + '/json').then((r) => r.json()).catch(() => null); }
  const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  ws.onclose = (e) => { console.error('Chrome closed the connection', e.code, e.reason); process.exit(1); };
  let id = 0; const wait = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) wait.get(d.id)(d.result); };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  await send('Emulation.setDeviceMetricsOverride', { width: 640, height: 400, deviceScaleFactor: 1.25, mobile: false });
  for (const n of names) {
    await send('Page.navigate', { url: `${base}/previews/${n}.html?theme=dark${OPEN[n] ? '&open=' + encodeURIComponent(OPEN[n]) : ''}` });
    await sleep(WAIT[n] || 2600);
    const { data } = await send('Page.captureScreenshot', { format: 'webp', quality: 80 });
    writeFileSync(join(OUT, n + '.webp'), Buffer.from(data, 'base64'));
  }
  ws.onclose = null; ws.close();
  console.log(names.length + ' thumbnails');
} finally { chrome.removeAllListeners(); chrome.kill(); await sleep(500); rmSync(tmp, { recursive: true, force: true }); }
