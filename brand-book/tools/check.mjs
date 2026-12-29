/* Checks every component in a real browser. Start a server for app/public first, then run:
     node tools/check.mjs                      everything
     node tools/check.mjs behaviour            how the helpers behave
     node tools/check.mjs behaviour logo       only the tests with that word in the name
     node tools/check.mjs pages Select,Tabs    accessibility, size and errors for some previews
   Set CHROME to a headless browser such as Playwright's chrome-headless-shell, and BOOK to the address if yours differs.
   Do not point CHROME at your everyday Google Chrome, because every launch leaves a copy in temporary storage. Exit code 1 means a failure. */
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const here = dirname(fileURLToPath(import.meta.url)), BOOK = process.env.BOOK || 'http://localhost:5191/brand-book/', PORT = +(process.env.PORT || 9391);
const CHROME = process.env.CHROME;
if (!CHROME) { console.error('Set CHROME to a headless browser first, as the note at the top explains.'); process.exit(1); }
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
    S.timeField(add('<div></div>'),{name:'t',value:'14:30'});
    S.timeSlots(add('<div><button type=button role=radio class=tx-pk-slot data-value=09:00 aria-checked=true>9</button><button type=button role=radio class=tx-pk-slot data-value=10:00 aria-checked=false>10</button></div>'),{name:'s'});
    S.tags(add('<div><input class=tx-input></div>'),{name:'g',options:['A','B','C'],value:['A','C']});S.combobox(add('<div><input class=tx-input></div>'),{name:'c',options:['X']}).set('X');
    S.select(add('<div><select name=q><option value="">-</option><option value=b>B</option></select></div>')).set('b');return fd()`,
    '[["d","2027-04-17"],["r_from","2027-04-16"],["r_to","2027-04-18"],["t","14:30"],["s","09:00"],["g","A"],["g","C"],["c","X"],["q","b"]]'],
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
  'the logo is always whole and still while it loads': [BLANK + `const out=[];const see=(d)=>{const i=d.querySelector('img'),r=i.getBoundingClientRect();let ok=Math.abs(r.width/r.height-2087/322)<0.02;for(let e=i;e!==document.body;e=e.parentElement){const c=getComputedStyle(e),b=e.getBoundingClientRect();if(c.maskImage!=='none'||c.clipPath!=='none'||c.filter!=='none'||c.transform!=='none'||c.objectFit==='cover')ok=false;if(c.overflow!=='visible'&&(b.left>r.left+1||b.right<r.right-1||b.top>r.top+1||b.bottom<r.bottom-1))ok=false}out.push(ok)};for(const w of [200,390,900]){const a=add('<div style="width:'+w+'px;height:260px"></div>'),b=add('<div style="width:'+w+'px"></div>');S.loader(b,{label:'x'});for(const ms of [60,300,900]){await z(ms);see(b)}}const l=add('<div></div>'),g=S.loader(l,{label:'Loading'});g.progress(.4);const p=l.getAttribute('aria-valuenow')+l.textContent;await g.done();return [out.length,out.every(Boolean),p,document.contains(l)].join()`, '9,true,40Loading, 40%,false'],
  'add to calendar keeps the time zone and offers four calendars': [BLANK + `const b=add('<div><button type=button>Add to calendar</button></div>').querySelector('button'),e={title:'A & B',start:'2027-04-17T13:00:00+08:00',end:'2027-04-17T18:00:00+08:00',where:'Leong Hall'};const l=S.calendarLinks(e);let got='';const c=S.addToCalendar(b,{...e,onAdd:k=>{got=k;return false}});b.click();await z(200);const n=f.querySelectorAll('[role=menuitem]').length;f.querySelector('[data-value=outlook]').click();await z(200);c.destroy();return [new URL(l.google).searchParams.get('dates'),new URL(l.google).searchParams.get('text'),new URL(l.outlook).searchParams.get('startdt'),n,got,f.querySelectorAll('[role=menuitem]').length].join()`, '20270417T050000Z/20270417T100000Z,A & B,2027-04-17T05:00:00.000Z,4,outlook,0'],
  'a typed date explains what is wrong': [BLANK + `const e=add('<fieldset><legend>Born</legend></fieldset>'),d=S.typedDate(e,{name:'b',required:true,max:'2026-01-01'}),x=[...e.querySelectorAll('input:not([type=hidden])')];const m=(...v)=>{v.forEach((q,i)=>x[i].value=q);d.validate();const p=e.querySelector('.tx-err span');return p?p.textContent.split(' ').slice(0,6).join(' '):'fine'};const a=[m('','',''),m('17','',''),m('31','2','2005'),m('1','13','2005'),m('1','1','05'),m('1','1','2027'),m('17','4','2005')];x[0].dispatchEvent(new Event('input',{bubbles:true}));a.push(fd());return a.join('|')`, 'Please enter the date.|Please add the month and the|That month does not have a|Please enter a month between 1|Please enter the year in four|Please enter a date on or|fine|[["b","2005-04-17"]]'],
  'the save bar appears, saves, and stays when saving fails': [BLANK + `f.innerHTML='<input name=a value=1>';const b=document.createElement('div');b.innerHTML='<p>Changed</p><button type=button data-discard>D</button><button type=button data-save>S</button>';document.body.append(b);let ok=false;const h=S.saveBar(b,f,{onSave:()=>ok?Promise.resolve():Promise.reject(new Error('x'))}),i=f.firstChild,o=[b.hasAttribute('data-open')];const put=(v)=>{i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))};put('2');await z(30);o.push(b.hasAttribute('data-open'));h.save();await z(500);o.push(b.hasAttribute('data-open'),b.firstChild.textContent.includes('not saved'));ok=true;h.save();await z(2600);o.push(b.hasAttribute('data-open'),h.dirty());i.setAttribute('value','1');put('3');await z(30);b.querySelector('[data-discard]').click();await z(60);o.push(i.value);return o.join()`, 'false,true,true,true,false,false,1'],
  'the checklist, the chart and the dropdown of checkboxes': [BLANK + `const o=[];const c=add('<div class=tx-todo><span data-count></span><span class=tx-todo__bar><i></i></span><input type=checkbox checked><input type=checkbox></div>');S.checklist(c);c.querySelectorAll('input')[1].click();o.push(c.querySelector('[data-count]').textContent);const m=add('<div><button type=button><span class=tx-pk-trigger__val></span></button><div class="tx-float tx-multi__list"><label><input type=checkbox name=s value=a>Email</label><label><input type=checkbox name=s value=b>Phone</label></div></div>');const h=S.multiChoice(m,{empty:'None yet',all:'All'}),v=m.querySelector('.tx-pk-trigger__val');o.push(v.textContent);m.querySelectorAll('input')[0].click();o.push(v.textContent,fd());m.querySelectorAll('input')[1].click();o.push(v.textContent,h.value.join('+'));const g=add('<div></div>');S.columns(g,{label:'x',series:['Added'],points:[{label:'W1',values:[7]}]});o.push(g.querySelector('[role=img]').getAttribute('aria-label'),g.querySelector('.tx-cols__y').firstChild.textContent);return o.join('|')`, '2 of 2 done|None yet|Email|[["s","a"]]|All|a+b|W1: 7 added|10'],
  'the page loader shows only for a wait that is noticeable': [BLANK + `const l=S.pageLoader({label:'Opening'}),n=()=>document.querySelectorAll('.tx-ptc-page').length,o=[];l.start();await z(90);l.stop();await z(300);o.push(n());l.start();await z(320);o.push(n());l.stop();await z(60);o.push(n());await z(800);o.push(n());l.start();await z(300);l.destroy();o.push(n());return o.join()`, '0,1,1,0,0'],
  'the section loader waits, then leaves nothing behind': [BLANK + `const e=add('<div></div>'),o=[];let l=S.sectionLoader(e,{rows:4,label:'Loading'});await z(120);o.push(!!e.querySelector('canvas'));await z(300);o.push(!!e.querySelector('canvas'));l.done();o.push(e.outerHTML);l=S.sectionLoader(e,{rows:1,wait:0});await z(40);o.push(e.querySelectorAll('.tx-dotwave i').length);l.destroy();return o.join()`, 'false,true,<div></div>,5'],
  'dot pictures change and clean up': [BLANK + `const e=add('<div></div>'),a=S.dotShape(e,{picture:'<svg viewBox="0 0 24 24"><path d="M4 12h16"/></svg>'}),o=[];await z(100);o.push(e.hasAttribute('data-done'));a.show('done');o.push(e.hasAttribute('data-done'));a.pulse();a.destroy();o.push(e.childNodes.length,e.className);return o.join()`, 'false,true,0,'],
  'a slide needs two taps, and a failed save never shows the check': [BLANK + `f.style.width='320px';const b=add('<div><button type=button></button></div>').firstChild;let ok=false,done=0,err=0,seen=0;const s=S.slide(b,{action:'approve',doneLabel:'Approved',onConfirm:()=>ok?z(50):Promise.reject(new Error('x')),onDone:()=>done++,onError:()=>err++}),o=[];b.click();o.push(b.dataset.phase);b.click();o.push(b.dataset.phase);await z(120);seen=document.querySelectorAll('.tx-finish[data-check]').length;await z(700);o.push(b.dataset.phase,done,err,seen,document.querySelectorAll('.tx-finish').length);ok=true;b.click();b.click();await z(3600);o.push(b.dataset.phase,done,document.querySelectorAll('.tx-finish').length);S.destroy(f);o.push(b.outerHTML);return o.join()`, 'armed,pending,idle,0,1,0,0,success,1,0,<button type="button"></button>'],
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
const SMALL = `return [...document.querySelectorAll('.tx-frame button,.tx-frame a[href],.tx-frame [role=tab],.tx-frame [role=radio],.tx-side a,.tx-tabbar a,.tx-savebar button')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&!e.disabled&&(Math.max(r.height,parseFloat(getComputedStyle(e,'::before').height)||0)<43.5)&&getComputedStyle(e).display!=='inline'&&getComputedStyle(e).visibility!=='hidden'}).map(e=>(e.className||e.tagName)+' '+Math.round(e.getBoundingClientRect().height)).slice(0,4)`;
/* Things that only show after a press. Each is checked on a phone in both themes. */
const OPEN = { Dialog: '#o1', Popover: '#mt', Toaster: '#ok,#warn', DatePicker: '.tx-pk-trigger', DateRangePicker: '#dr button', Select: '[role=combobox]', Board: '.tx-tcard button', Charts: '.tx-chart__swap', SaveBar: '[data-discard]' };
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
