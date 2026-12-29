# Particle loader

A ring of small red and white dots gathers in the centre and turns while the next page or a section opens. It is the loader of the core team dashboard, and its dots are the same ones that finish **Slide to confirm**.

Use it when a page change or a section takes a noticeable moment and the layout is not known. When the layout is known, use **Skeleton**, and for the first load of the whole site, use **Loading logo**.

**Over a page:** create one with `var loader = TEDxStage.pageLoader({ label })`, call `loader.start()` when someone selects a link, and call `loader.stop()` when the new page is ready. Pass `within` to cover one section, which needs `position: relative`.

- A page that opens within 180ms never shows it, and once it appears it stays for at least 360ms. It therefore never flickers, so call `start()` every time and let the helper decide.
- The page behind dims a little, and it still accepts taps, so a visitor may change their mind.

**Inside an element:** call `TEDxStage.particles(el, { label })` on an empty element, and then `done()` when the content arrives. Add `tx-ptc--sm` (64px) for a card or `tx-ptc--lg` (200px) for an empty page. The label is shown below the ring, and `label: false` hides it from sight while screen readers still announce the wait.

**Rules**
- Show one ring at a time, always in the centre of what is loading.
- The dots are the accent red with a few in the text colour. Never recolour them, add a glow or place the logo inside the ring.
- Never use it inside a button, because **Button** has its own busy state.
- Never keep it on screen for effect. It disappears as soon as the content is ready.

**Reduced motion:** the ring appears complete and stands still.

## Working markup

```html
<style>
.demo-sizes { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 24px 48px; }
.demo-page { position: relative; min-height: 236px; display: grid; align-content: start; gap: 6px; }
.demo-page h3, .demo-page p { margin: 0; }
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
  <p class="tx-cap">The fast page opens within 180ms, so the ring never appears.</p>
</div>
<script>
var S = window.TEDxStage;
S.particles('#small', { label: false }); S.particles('#medium', { label: 'Opening the page' }); S.particles('#large', { label: false });
var loader = S.pageLoader({ within: '#page', label: 'Opening the page' }), venue = false;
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
document.getElementById('slow').onclick = function () { open(2200); };
document.getElementById('fast').onclick = function () { open(90); };
</script>
```
