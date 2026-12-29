# Particle loader

One family of red and white dots covers every wait. The largest is a ring that gathers in the centre and turns while the next page or a section opens. It is the loader of the core team dashboard, and its dots are the same ones that finish **Slide to confirm**.

| What is loading | Use |
|---|---|
| The whole site, on the first visit | **Loading logo** |
| The next page | `pageLoader()`, the ring in the centre of the screen |
| A list or a section | `sectionLoader()`, the ring in the space that the content will fill |
| One or two rows | `sectionLoader(el, { rows: 1 })`, a short wave of dots |
| A line of text or a field | `<span class="tx-dotring" aria-hidden="true"></span>`, which takes the size and colour of the text |
| A button or a toast | Built in, so nothing needs to be added |

**Over a page:** create one with `var loader = TEDxStage.pageLoader({ label })`, call `loader.start()` when someone selects a link, and call `loader.stop()` when the new page is ready. Pass `within` to cover one section, which needs `position: relative`.

- A page that opens within 180ms never shows it, and once it appears it stays for at least 360ms. It therefore never flickers, so call `start()` every time and let the helper decide.
- Pass `icon` with a line icon from the **SVG library**, and the ring turns into the icon of the page that is opening whenever the wait lasts longer than 1.3 seconds.
- The page behind dims a little, and it still accepts taps, so a visitor may change their mind.

**In a list or a section:** call `var wait = TEDxStage.sectionLoader(el, { rows: 5, label: 'Loading the tasks' })` on an empty element, and then `wait.done()` before the content is added. It waits 300ms before it draws anything, and it holds the space open so that nothing jumps.

**On an error page:** pass `mood: 'broken'` to `particles()` when something failed, or `mood: 'lost'` when the page does not exist. Hide the label with `label: false` and write the message beside it.

**Inside an element:** call `TEDxStage.particles(el, { label })` on an empty element, and then `done()` when the content arrives. Add `tx-ptc--sm` (64px) for a card or `tx-ptc--lg` (200px) for an empty page. The label is shown below the ring, and `label: false` hides it from sight while screen readers still announce the wait.

**Rules**
- Show one large ring at a time, always in the centre of what is loading.
- The dots are the accent red with a few in the text colour. Never recolour them, add a glow or place the logo inside the ring.
- Only the button that was pressed shows its loader. The others wait without one.
- Never keep it on screen for effect. It disappears as soon as the content is ready.

**Reduced motion:** the ring appears complete and stands still.

## Working markup

```html
<style>
.demo-sizes { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 24px 48px; }
.demo-page { position: relative; min-height: 236px; display: grid; align-content: start; gap: 6px; }
.demo-page h3, .demo-page p { margin: 0; }
.demo-two > .tx-card { display: grid; grid-template-rows: auto 1fr; }
.demo-list { align-self: center; }
.demo-line { display: flex; align-items: center; gap: 10px; margin: 0; }
.demo-two { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 230px), 1fr)); gap: 16px; }
.demo-two h3 { margin: 0; }
</style>
<div class="tx-frame">
  <div class="demo-sizes">
    <div class="tx-ptc--sm" id="small"></div>
    <div id="medium"></div>
    <div class="tx-ptc--lg" id="large"></div>
  </div>
  <div class="tx-card demo-page" id="page">
    <h3 class="tx-h" id="title">Programme</h3>
    <p id="text">Doors open at 1:00 PM on Saturday, 17 April 2027.</p>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="slow">Open a slow page</button>
    <button class="tx-btn tx-btn--quiet" type="button" id="fast">Open a fast page</button>
  </div>
  <p class="tx-cap">The fast page opens within 180ms, so the ring never appears. The slow page turns the ring into its own icon.</p>
  <div class="demo-two">
    <div class="tx-card"><h3 class="tx-h">A list</h3><div class="demo-list" id="list"></div></div>
    <div class="tx-card"><h3 class="tx-h">One or two rows</h3><div class="demo-list" id="rows"></div></div>
  </div>
  <p class="demo-line"><span class="tx-dotring" aria-hidden="true"></span> Checking the code</p>
  <div class="tx-row"><button class="tx-btn" type="button" id="save">Save changes</button><button class="tx-btn tx-btn--secondary" type="button">Cancel</button></div>
  <div class="demo-two">
    <div class="tx-card"><div id="broken"></div><h3 class="tx-h">This page did not load</h3></div>
    <div class="tx-card"><div id="lost"></div><h3 class="tx-h">This page does not exist</h3></div>
  </div>
</div>
<script>
var S = window.TEDxStage;
S.particles('#small', { label: false }); S.particles('#medium', { label: 'Opening the page' }); S.particles('#large', { label: false });
S.sectionLoader('#list', { rows: 4, label: 'Loading the tasks', wait: 0 }); S.sectionLoader('#rows', { rows: 1, label: 'Loading the comments', wait: 0 });
S.particles('#broken', { label: false, mood: 'broken' }); S.particles('#lost', { label: false, mood: 'lost' });
document.getElementById('save').onclick = function () { S.morph(this, new Promise(function (ok) { setTimeout(ok, 1800); })); };
var loader = S.pageLoader({ within: '#page', icon: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>', label: 'Opening the page' }), venue = false;
/* The waits here are only an example. On a real page, call stop() when the new page is ready. */
function open(ms) {
  loader.start();
  setTimeout(function () {
    venue = !venue;
    document.getElementById('title').textContent = venue ? 'Venue' : 'Programme';
    document.getElementById('text').textContent = venue ? 'Leong Hall, Ateneo de Manila University.' : 'Doors open at 1:00 PM on Saturday, 17 April 2027.';
    loader.stop();
  }, ms);
}
document.getElementById('slow').onclick = function () { open(3200); };
document.getElementById('fast').onclick = function () { open(90); };
</script>
```
