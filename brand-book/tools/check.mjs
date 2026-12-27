/* Checks every component in a real browser. Start a server for app/public first, then run:
     node tools/check.mjs                      everything
     node tools/check.mjs behaviour            how the helpers behave
     node tools/check.mjs behaviour logo       only the tests with that word in the name
     node tools/check.mjs pages Select,Tabs    accessibility, size and errors for some previews
   Set BOOK to the address of the brand book and CHROME to the browser if yours differ. Exit code 1 means a failure. */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), BOOK = process.env.BOOK || 'http://localhost:5191/brand-book/', PORT = +(process.env.PORT || 9391);
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const [, , what = 'all', only] = process.argv;
const names = only ? only.split(',') : readdirSync(join(here, '../project/components')).filter((n) => { try { return readFileSync(join(here, '../project/components', n, 'README.md')) && n !== 'Cover'; } catch { return false; } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), bad = [];
let port = PORT;

async function browser(run) {
  const dir = mkdtempSync(join(tmpdir(), 'tx-check-')), my = port++;
  const ch = spawn(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + dir, '--remote-debugging-port=' + my, 'about:blank'], { stdio: 'ignore' });
  try {
    let list; for (let i = 0; i < 60 && !list; i++) { await sleep(250); list = await fetch(`http://127.0.0.1:${my}/json`).then((r) => r.json()).catch(() => null); }
    const ws = new WebSocket(list.find((t) => t.type === 'page').webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
    let id = 0; const wait = new Map(), errors = [];
    ws.onclose = () => { for (const f of wait.values()) f({ closed: true }); };
    ws.onmessage = (m) => { const d = JSON.parse(m.data); if (wait.has(d.id)) { wait.get(d.id)(d.result || d.error); wait.delete(d.id); } if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description?.split('\n').slice(0, 2).join(' ')); };
    const send = (method, params = {}) => new Promise((r, no) => { if (ws.readyState !== 1) return no(new Error('the browser closed')); wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
    const ev = async (code) => { const r = await send('Runtime.evaluate', { expression: `(async()=>{const S=window.TEDxStage,z=ms=>new Promise(r=>setTimeout(r,ms));${code}})()`, awaitPromise: true, returnByValue: true }); if (r.closed) throw new Error('browser closed'); return r.exceptionDetails ? 'ERROR ' + (r.exceptionDetails.exception?.description || '').split('\n').slice(0, 2).join(' ') : r.result?.value; };
    const open = async (n, { width = 900, height = 800, theme = 'dark', touch = false, media = [] } = {}) => {
      errors.length = 0; await send('Emulation.setEmulatedMedia', { features: media });
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: touch }); await send('Emulation.setTouchEmulationEnabled', { enabled: touch });
      await send('Page.navigate', { url: `${BOOK}previews/${n}.html?theme=${theme}` }); await sleep(900);
    };
    await send('Runtime.enable'); await send('Page.enable'); await send('Performance.enable');
    await run({ send, ev, open, errors }); ws.onclose = null; ws.close();
  } finally { ch.kill(); await sleep(300); rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
}

const BLANK = 'document.body.innerHTML=\'<form id="f"></form>\';const f=document.getElementById("f"),fd=()=>JSON.stringify([...new FormData(f)].map(([k,v])=>[k,v.name||v]));const add=(h)=>{const d=document.createElement("div");d.innerHTML=h;f.append(d);return d.firstElementChild};';
const TESTS = {
  'pickers submit their answers': [BLANK + `
    S.datePicker(add('<div></div>'),{name:'d',value:'2027-04-17'});S.dateRangePicker(add('<div></div>'),{name:'r',value:['2027-04-16','2027-04-18']});
    S.timeField(add('<div></div>'),{name:'t',value:'14:30'});S.timeWheel(add('<div></div>'),{name:'w',value:795,step:5});
    S.timeSlots(add('<div><button type=button role=radio class=tx-pk-slot data-value=09:00 aria-checked=true>9</button><button type=button role=radio class=tx-pk-slot data-value=10:00 aria-checked=false>10</button></div>'),{name:'s'});
    S.tags(add('<div><input class=tx-input></div>'),{name:'g',options:['A','B','C'],value:['A','C']});S.combobox(add('<div><input class=tx-input></div>'),{name:'c',options:['X']}).set('X');
    S.select(add('<div><select name=q><option value="">-</option><option value=b>B</option></select></div>')).set('b');return fd()`,
    '[["d","2027-04-17"],["r_from","2027-04-16"],["r_to","2027-04-18"],["t","14:30"],["w","13:15"],["s","09:00"],["g","A"],["g","C"],["c","X"],["q","b"]]'],
  'a form reset restores the first values': [BLANK + `
    const a=S.datePicker(add('<div></div>'),{name:'d',value:'2027-04-17'}),b=S.tags(add('<div><input class=tx-input></div>'),{name:'g',options:['A','B'],value:['A']}),c=S.select(add('<div><select name=q><option value="">Pick</option><option value=b>B</option></select></div>')),t=S.timeField(add('<div></div>'),{name:'t'});
    a.set('2027-04-20');b.set(['B']);c.set('b');t.set('10:00');f.reset();await z(60);return fd()+f.querySelector('.tx-pk-sel .tx-pk-trigger__val,.tx-pk-trigger__val.is-empty').textContent`, '[["d","2027-04-17"],["g","A"],["q",""]]Pick'],
  'a disabled select does not open or submit': [BLANK + `const e=add('<div><select name=q disabled><option value=a>A</option></select></div>');S.select(e);e.querySelector('[role=combobox]').click();await z(100);return fd()+(e.querySelector('.tx-pk-pop').hidden)`, '[]true'],
  'a disabled picker does not open or submit': [BLANK + `const e=add('<div></div>'),p=S.datePicker(e,{name:'d',value:'2027-04-17'});p.disable();e.querySelector('button').click();await z(100);const x=fd()+e.querySelector('.tx-pk-pop').hidden;p.disable(false);return x+fd()`, '[]true[["d","2027-04-17"]]'],
  'required pickers are checked and cleared': [BLANK + `
    const d=S.datePicker(add('<div></div>'),{required:true}),t=S.timeField(add('<div></div>'),{name:'t',required:true,emptyMessage:'Need a time.'});const v=S.validateForm(f,{});
    const a=v.check();const m=[...f.querySelectorAll('.tx-err')].map(x=>x.textContent.trim()).join('|');d.set('2027-04-17');t.set('10:00');return a+m+v.check()+f.querySelectorAll('[data-invalid]').length`, 'falsePlease select a date.|Need a time.true0'],
  'a picker listed as a group must be answered': [BLANK + `const e=add('<div></div>');S.datePicker(e,{name:'d'});return S.validateForm(f,{groups:[{el:e,message:'Choose.'}]}).check()+f.querySelector('.tx-err').textContent.trim()`, 'falseChoose.'],
  'files stay in the form without an upload function': [BLANK + `const e=add('<div><label class=tx-drop><input type=file multiple></label></div>'),d=S.fileDrop(e,{name:'p',accept:['image/png']});d.add([new File(['a'],'a.png',{type:'image/png'}),new File(['b'],'b.pdf',{type:'application/pdf'})]);return fd()+e.querySelector('.tx-file__state').textContent+/PDF format/.test(e.textContent)`, '[["p","a.png"]]Selectedtrue'],
  'uploads report the real result and can be retried': [BLANK + `let n=0;const e=add('<div><label class=tx-drop><input type=file></label></div>'),d=S.fileDrop(e,{name:'p',accept:['image/png'],upload:(x,o)=>{o.progress(.5);return ++n===1?Promise.reject(new Error('x')):Promise.resolve('id7')}});d.add([new File(['a'],'a.png',{type:'image/png'})]);await z(60);const a=e.querySelector('.tx-file__state').textContent+d.validate();e.querySelector('.tx-file__retry').click();await z(60);return a+e.querySelector('.tx-file__state').textContent+fd()+d.validate()`, 'Not uploadedfalseUploaded[["p","id7"]]true'],
  'the pop-up is not cut off by its parent': [BLANK + `f.style.cssText='position:fixed;top:0;left:0;width:200px;height:80px;overflow:hidden';const e=add('<div></div>'),p=S.datePicker(e,{});p.open();await z(400);const r=e.querySelector('.tx-pk-pop').getBoundingClientRect();const x=document.elementFromPoint(r.left+r.width/2,r.bottom-20);return r.height>250&&e.querySelector('.tx-pk-pop').contains(x)&&r.left>=0`, true],
  'switch and stepper submit': [BLANK + `const b=add('<div><button type=button role=switch aria-checked=false></button></div>').firstChild;const t=S.toggle(b,{name:'n'});const x=fd();b.click();const s=S.stepper(add('<div class=tx-step><button type=button data-step=-1></button><span class=tx-step__val></span><button type=button data-step=1></button></div>'),{name:'k',min:0,max:4,value:1});f.querySelectorAll('[data-step]')[1].click();return x+fd()`, '[][["n","yes"],["k","2"]]'],
  'a busy button keeps the focus and ignores clicks': [BLANK + `const b=add('<div><button type=button class=tx-btn>Go</button></div>').firstChild;let n=0;b.onclick=()=>n++;b.focus();const p=S.morph(b,z(300),{hold:200});await z(80);b.click();const a=document.activeElement===b;await p;await z(100);return a+''+(document.activeElement===b)+n`, 'truetrue0'],
  'icon buttons are named before anyone hovers': [BLANK + `const b=add('<div><button type=button data-tip="Share"><svg></svg></button></div>').firstChild;S.tooltip(f);return b.getAttribute('aria-label')`, 'Share'],
  'every entrance starts and ends fully visible': [BLANK + `const d=add('<div>'+['rise','focus','wipe','down','brighten','curtain','spot'].map(k=>'<p data-tx-reveal='+k+'>text</p>').join('')+'</div>');S.reveal(d);await z(1600);return [...d.querySelectorAll('p')].map(e=>{const c=getComputedStyle(e);return e.classList.contains('is-in')&&c.opacity==='1'&&!/(^| )0%/.test(c.maskSize)}).join()`, 'true,true,true,true,true,true,true'],
  'a profile opens, moves on with the arrow keys and returns to its card': [BLANK + `const c=(i)=>'<a class=tx-speaker href=#x data-profile=b'+i+'><div class=tx-speaker__photo><img alt="" width=80 height=100 src="data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA="></div><p class=tx-speaker__name>N'+i+'</p></a><div hidden id=b'+i+'>Bio '+i+'</div>';const e=add('<div>'+c(1)+c(2)+'</div>'),p=S.speakerProfile(e),D=()=>document.querySelector('.tx-profile'),K=k=>D().dispatchEvent(new KeyboardEvent('keydown',{key:k,bubbles:true}));e.querySelector('a').click();await z(900);const a=D().open+D().querySelector('.tx-profile__name').textContent+D().querySelector('.tx-profile__text').textContent;K('ArrowRight');await z(700);const b=D().querySelector('.tx-profile__name').textContent;D().dispatchEvent(new Event('cancel',{cancelable:true}));await z(900);const f2=document.activeElement===e.querySelectorAll('a')[1]&&!D().open;p.destroy();return [a,b,f2,!D()].join()`, 'trueN1Bio 1,N2,true,true'],
  'the gallery opens, moves on and closes': [BLANK + `const g=(i)=>'<figure><a class=tx-gallery__open href="data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA="><img alt=A'+i+' width=80 height=60 src="data:image/gif;base64,R0lGODlhAQABAAAAACwAAAAAAQABAAA="></a><figcaption>C'+i+'</figcaption></figure>';const e=add('<div>'+g(1)+g(2)+'</div>'),v=S.gallery(e),D=()=>document.querySelector('.tx-viewer');e.querySelector('a').click();await z(900);const a=D().open+D().querySelector('.tx-viewer__n').textContent;D().querySelector('[data-go="1"]').click();await z(900);const b=D().querySelector('.tx-viewer__foot p').textContent;v.close();await z(900);const c=D().open;v.destroy();return [a,b,c,!D()].join()`, 'true1 of 2,C2,false,true'],
  'every page transition runs the change once, also from the keyboard': [BLANK + `const b=add('<div><button type=button>Go</button></div>').querySelector('button');let n=0;const up=()=>{n++};for(const kind of ['cover','cover','fade'])await S.pageTransition(up,{kind});let ok='';b.addEventListener('click',e=>{ok=S.pageTransition(up,{from:e})});b.click();await ok;return [n,!document.querySelector('.tx-drapes'),document.documentElement.hasAttribute('data-tx-vt')].join()`, '4,true,false'],
  'the logo is always whole and still while it loads': [BLANK + `const out=[];const see=(d)=>{const i=d.querySelector('img'),r=i.getBoundingClientRect();let ok=Math.abs(r.width/r.height-2087/322)<0.02;for(let e=i;e!==document.body;e=e.parentElement){const c=getComputedStyle(e),b=e.getBoundingClientRect();if(c.maskImage!=='none'||c.clipPath!=='none'||c.filter!=='none'||c.transform!=='none'||c.objectFit==='cover')ok=false;if(c.overflow!=='visible'&&(b.left>r.left+1||b.right<r.right-1||b.top>r.top+1||b.bottom<r.bottom-1))ok=false}out.push(ok)};for(const w of [200,390,900]){const a=add('<div style="width:'+w+'px;height:260px"></div>'),b=add('<div style="width:'+w+'px"></div>');S.boot(a);S.loader(b,{label:'x'});for(const ms of [60,300,900]){await z(ms);see(a);see(b)}}const l=add('<div></div>'),g=S.loader(l,{label:'Loading'});g.progress(.4);const p=l.getAttribute('aria-valuenow')+l.textContent;await g.done();return [out.length,out.every(Boolean),p,document.contains(l)].join()`, '18,true,40Loading, 40%,false'],
  'add to calendar keeps the time zone and offers four calendars': [BLANK + `const b=add('<div><button type=button>Add to calendar</button></div>').querySelector('button'),e={title:'A & B',start:'2027-04-17T13:00:00+08:00',end:'2027-04-17T18:00:00+08:00',where:'Leong Hall'};const l=S.calendarLinks(e);let got='';const c=S.addToCalendar(b,{...e,onAdd:k=>{got=k;return false}});b.click();await z(200);const n=f.querySelectorAll('[role=menuitem]').length;f.querySelector('[data-value=outlook]').click();await z(200);c.destroy();return [new URL(l.google).searchParams.get('dates'),new URL(l.google).searchParams.get('text'),new URL(l.outlook).searchParams.get('startdt'),n,got,f.querySelectorAll('[role=menuitem]').length].join()`, '20270417T050000Z/20270417T100000Z,A & B,2027-04-17T05:00:00.000Z,4,outlook,0'],
  'the types list every helper': [`const a=${JSON.stringify([...readFileSync(join(here, '../project/stage.d.ts'), 'utf8').split('export interface TEDxStageApi')[1].split('declare global')[0].matchAll(/^  (?:readonly )?(\w+)(?:<\w+>)?[(:]/gm)].map((m) => m[1]))};return [...Object.keys(S).filter(k=>!a.includes(k)).map(k=>'not typed: '+k),...a.filter(k=>!(k in S)).map(k=>'does not exist: '+k)].join(', ')`, ''],
  'destroy() removes what a helper added': [BLANK + `const h='<div id=q><div data-r></div></div>';const e=add(h);S.datePicker(e,{name:'d'});S.destroy(e);const e2=add('<div><button role=tab aria-selected=true>a</button></div>');S.tabs(e2);S.destroy(f);return e.innerHTML+fd()`, '<div data-r=""></div>[]'],
};

async function behaviour() {
  const list = Object.entries(TESTS).filter(([n]) => what === 'all' || !only || n.includes(only));
  /* A fresh browser for every six tests, because Chrome may close itself after about half a minute. */
  for (let i = 0; i < list.length; i += 6) await browser(async ({ ev, open }) => {
    for (const [name, [code, want]] of list.slice(i, i + 6)) {
      await open('Button'); const got = await ev(code), ok = got === want;
      console.log((ok ? 'pass  ' : 'FAIL  ') + name + (ok ? '' : `\n      wanted ${want}\n      got    ${got}`)); if (!ok) bad.push(name);
    }
  });
  await browser(async ({ ev, open, send }) => {
    const count = async () => { await send('HeapProfiler.collectGarbage'); await sleep(150); return (await send('Performance.getMetrics')).metrics.find((m) => m.name === 'JSEventListeners').value; };
    const markup = '<div role=tablist><button role=tab aria-selected=true>a</button></div><div data-p></div><div class=tx-slider><span class=tx-slider__bubble></span><span class=tx-slider__track><span class=tx-slider__fill></span></span><input type=range></div>';
    await open('Button'); const loop = `for(let i=0;i<40;i++){const d=document.createElement('div');d.innerHTML='${markup}';document.body.append(d);S.tabs(d.children[0]);S.datePicker(d.children[1],{});S.slider(d.children[2]);S.destroy(d);d.remove();}`;
    await ev(loop); const a = await count(); await ev(loop); await ev(loop); const b = await count(), ok = b - a < 20;
    console.log((ok ? 'pass  ' : 'FAIL  ') + `repeated mounting leaves no listeners behind (${a}, then ${b})`); if (!ok) bad.push('listeners');
  });
}

const axe = () => readFileSync(join(here, 'vendor/axe.min.js'), 'utf8');
const AXE = `const r=await axe.run({exclude:[['.is-in'],['.is-out']]},{runOnly:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'],rules:{region:{enabled:false},'landmark-one-main':{enabled:false},'page-has-heading-one':{enabled:false},'heading-order':{enabled:false}}});return r.violations.map(v=>v.id+' '+v.nodes.slice(0,2).map(n=>n.target.join(' ')).join(', '))`;
const SMALL = `return [...document.querySelectorAll('.tx-frame button,.tx-frame a[href],.tx-frame [role=tab],.tx-frame [role=radio],.tx-hd button,.tx-foot nav a')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&!e.disabled&&(Math.max(r.height,parseFloat(getComputedStyle(e,'::before').height)||0)<43.5)&&getComputedStyle(e).display!=='inline'&&getComputedStyle(e).visibility!=='hidden'}).map(e=>(e.className||e.tagName)+' '+Math.round(e.getBoundingClientRect().height)).slice(0,4)`;
/* Things that only show after a press. Each is checked on a phone in both themes. */
const OPEN = { SiteHeader: '.tx-hd__btn', Dialog: '#o1', Popover: '#mt', Toaster: '#ok,#warn', DatePicker: '.tx-pk-trigger', DateRangePicker: '#dr button', Select: '[role=combobox]', SignUpForm: '[type=submit]', SpeakerProfile: '.tx-speaker', Gallery: '.tx-gallery__open' };
const WIDE = `return [...document.querySelectorAll('a,button,input,select,textarea,dialog')].filter(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width&&c.visibility!=='hidden'&&!e.closest('.tx-sr,[hidden],[inert]')&&!(c.opacity==='0')&&(r.right>innerWidth+1&&r.left<innerWidth)}).map(e=>e.className||e.tagName).slice(0,3)`;
async function page(n) {
  const out = [];
  await browser(async ({ ev, open, send, errors }) => {
    for (const theme of ['dark', 'light']) {
      await open(n, { theme }); await sleep(3000); /* past the longest demonstration */ await send('Runtime.evaluate', { expression: axe() });
      const v = await ev(AXE); if (typeof v === 'string' || v.length) out.push(`${theme}: ${v}`); if (errors.length) out.push(`${theme} script: ${errors[0]}`);
    }
    await open(n, { width: 375, touch: true }); const s = await ev(SMALL); if (s?.length) out.push('small targets: ' + s);
    for (const w of [320, 1280]) { await open(n, { width: w }); const o = await ev('return document.documentElement.scrollWidth-innerWidth'); if (o > 0) out.push(`${w}px: ${o}px too wide`); }
    for (const theme of OPEN[n] ? ['dark', 'light'] : []) {
      await open(n, { width: 375, touch: true, theme }); await ev(`'${OPEN[n]}'.split(',').forEach(s=>{const e=document.querySelector(s);if(e)e.click()});await z(1500)`);
      await send('Runtime.evaluate', { expression: axe() }); const v = await ev(AXE); if (typeof v === 'string' || v.length) out.push(`opened, ${theme}: ${v}`);
      const wide = await ev(WIDE); if (wide?.length) out.push('opened, cut off at the edge: ' + wide);
    }
    await open(n, { media: [{ name: 'prefers-reduced-motion', value: 'reduce' }] }); if (errors.length) out.push('reduced motion: ' + errors[0]);
    await sleep(2500); const m = await ev(`return document.getAnimations().filter(a=>a.playState==='running'&&a.effect.getKeyframes().some(k=>k.transform&&k.transform!=='none')&&a.animationName!=='tx-spin').map(a=>a.animationName||'a transition').slice(0,3)`); if (m?.length) out.push('still moving with reduced motion: ' + m);
  });
  return out;
}
async function pages() {
  const queue = [...names]; const report = {};
  await Promise.all([1, 2].map(async (k) => {
    await sleep(k * 200);
    while (queue.length) {
      const n = queue.shift(); let out;
      for (let t = 0; t < 3; t++) { try { out = await page(n); break; } catch (e) { out = ['could not run: ' + e.message]; } }
      report[n] = out; console.log((out.length ? 'FAIL  ' : 'pass  ') + n + (out.length ? '\n      ' + out.join('\n      ') : '')); if (out.length) bad.push(n);
    }
  }));
  if (process.env.REPORT) writeFileSync(process.env.REPORT, JSON.stringify(report, null, 1));
}
if (what === 'all' || what === 'behaviour') await behaviour();
if (what === 'all' || what === 'pages') await pages();
console.log(bad.length ? `\n${bad.length} failed: ${bad.join(', ')}` : '\nEverything passed.');
process.exit(bad.length ? 1 : 0);
