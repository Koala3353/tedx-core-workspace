# PageTransition

Three transitions carry the reader from one page to the next. Use one kind across the whole site, and keep the curtain for a single occasion.

| Kind | What happens | Use |
|---|---|---|
| `light` | the new page opens as a circle of light from the point that was pressed, while the old page darkens, over 760ms | the standard change between pages |
| `curtain` | two velvet halves close over the page, the page changes, and they open again, over about 1.4s | entering the programme, or the page after registration |
| `fade` | one page crosses into the other in 420ms | long pages that are read, such as the TEDx rules |

**In a site that changes pages with a script** (React, Vue, Svelte and similar): call `TEDxStage.pageTransition(update, { kind, from: event })`. `update` is your own function that changes the page, and it may return a promise. `from` is the click, so the light begins under the pointer.

**In a site with separate HTML files:** add this rule to your own stylesheet, and supporting browsers fade between pages by themselves.

```css
@view-transition { navigation: auto; }
```

**Rules:** never delay a page only to show a transition, and never use one on a form step or an error. Move the keyboard focus to the new page's heading after the change.

**Reduced motion:** the page changes at once, with no transition of any kind.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<style>
body { padding: 0 !important; }
.demo-page { width: 100%; box-sizing: border-box; min-height: max(100vh, 520px); display: grid; align-content: center; gap: 28px; padding: 32px clamp(20px, 6vw, 64px); background: var(--bg, #050505); }
.demo-page[data-page="b"] { background: #f4f3ef; color: #111; --ink-2: #44443f; --muted: #5d5d57; }
.demo-page h2 { font-size: clamp(2rem, 7vw, 3.5rem); line-height: 1.02; letter-spacing: -0.035em; }
.demo-page .faces { display: flex; gap: 12px; }
.demo-page .faces img { width: 30%; max-width: 150px; aspect-ratio: 4 / 5; object-fit: cover; border-radius: var(--r-md); }
.demo-page p { margin: 0; max-width: 46ch; color: var(--ink-2); }
.tx-btn.demo-dark { background: #111; color: #fff; }
</style>
<main class="demo-page" id="pg" data-page="a">
  <div id="inner"></div>
  <div class="tx-row" style="gap:10px"><button class="tx-btn tx-btn--inverse" type="button" data-kind="light">Light</button><button class="tx-btn tx-btn--secondary" type="button" data-kind="curtain">Curtain</button><button class="tx-btn tx-btn--secondary" type="button" data-kind="fade">Fade</button></div>
</main>
<script>
var S = window.TEDxStage, pg = document.getElementById('pg'), inner = document.getElementById('inner');
var pages = {
  a: '<h2 class="tx-h">Programme</h2><p style="margin-top:16px">Three sessions fill the afternoon, from 2:00 PM until 6:10 PM. Choose a button to move to the next page.</p>',
  b: '<h2 class="tx-h">Speakers</h2><div class="faces" style="margin-top:20px"><img src="stage/photo-4.webp" alt="[Describe the photograph]"><img src="stage/photo-1.webp" alt="[Describe the photograph]"><img src="stage/photo-2.webp" alt="[Describe the photograph]"></div>'
};
function show(n) { pg.dataset.page = n; inner.innerHTML = pages[n]; pg.querySelectorAll('.tx-btn').forEach(function (b, i) { b.className = 'tx-btn ' + (n === 'a' ? (i ? 'tx-btn--secondary' : 'tx-btn--inverse') : 'demo-dark'); }); }
show('a');
document.addEventListener('click', function (e) {
  var b = e.target.closest('[data-kind]'); if (!b) return;
  S.pageTransition(function () { show(pg.dataset.page === 'a' ? 'b' : 'a'); }, { kind: b.dataset.kind, from: e });
});
</script>
```
