# Loaders

Loaders show that something is in progress when its length is unknown, and they come in four types and five sizes so that one always fits the space.

The **ring** is the default. The **dots** suit a short wait beside text. The **voice** bars move like someone speaking, so they belong with talks, audio and video. The **spotlight** is a small stage light that swings from side to side, and it is kept for large areas and event moments.

| Size | Class | Use |
|---|---|---|
| 16px | `tx-load--xs` | beside a line of text |
| 20px | `tx-load--sm` | inside buttons and fields |
| 28px | `tx-load--md` | inside cards, and the default |
| 44px | `tx-load--lg` | in the middle of a section |
| 72px | `tx-load--xl` | on a full page or a stage |

**What you provide:** a `span` with `tx-load`, one type and one size, such as `<span class="tx-load tx-load--ring tx-load--md" aria-hidden="true"></span>`. Dots need three empty `<i>` elements inside, and voice needs five. Wrap the loader and its text in `.tx-loading` with `role="status"`, and add `tx-loading--block` to centre both in a section. For page changes, call `var bar = TEDxStage.pageBar()`, then `bar.start()` and `bar.done()`.

**Which one to use**
- Under 300ms, show nothing, because a loader that flashes is distracting.
- When the layout is known, use a skeleton instead, so nothing moves when the content arrives.
- When progress can be measured, use the progress bar.
- For the first load of the site, use the loading logo.

**Rules**
- Always say what is loading, such as "Checking seat availability", either beside the loader or in an `aria-label`.
- Show one loader per area. Several at once compete for attention.
- Loaders take the text colour. Red is reserved for the loading line, since it appears only for a moment.

**Reduced motion:** the ring turns slowly, and the other loaders fade gently in place.

_Intentional addition: the portal has the ring and the loading line, while the other types and the sizes were designed for the public site._

## Working markup

```html
<style>
.demo-grid { display: grid; grid-template-columns: minmax(64px, 1.2fr) repeat(5, 1fr); gap: 18px 6px; align-items: center; }
.demo-name { font-family: var(--font-display); font-size: 14px; font-weight: 600; }
.demo-cell { display: grid; place-items: center; min-width: 0; }
.demo-two { align-items: stretch; } .demo-two > .tx-card { flex: 1 1 240px; }
.demo-two .tx-loading { display: flex; }
.demo-page { position: relative; overflow: hidden; }
.demo-stage { border-radius: var(--r-lg); overflow: hidden; }
@media (max-width: 480px) { .demo-grid { grid-template-columns: 60px repeat(5, auto); padding-inline: 12px; } .demo-grid .tx-load--xl { --load: 56px; } }
</style>
<div class="tx-frame">
  <div class="tx-card demo-grid">
  <span></span><span class="tx-cap demo-cell">16</span><span class="tx-cap demo-cell">20</span><span class="tx-cap demo-cell">28</span><span class="tx-cap demo-cell">44</span><span class="tx-cap demo-cell">72</span>
  <span class="demo-name">Ring</span><span class="demo-cell"><span class="tx-load tx-load--ring tx-load--xs" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--ring tx-load--sm" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--ring tx-load--md" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--ring tx-load--lg" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--ring tx-load--xl" aria-hidden="true"></span></span>
  <span class="demo-name">Dots</span><span class="demo-cell"><span class="tx-load tx-load--dots tx-load--xs" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--dots tx-load--sm" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--dots tx-load--md" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--dots tx-load--lg" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--dots tx-load--xl" aria-hidden="true"><i></i><i></i><i></i></span></span>
  <span class="demo-name">Voice</span><span class="demo-cell"><span class="tx-load tx-load--voice tx-load--xs" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--voice tx-load--sm" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--voice tx-load--md" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--voice tx-load--lg" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--voice tx-load--xl" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span>
  <span class="demo-name">Spotlight</span><span class="demo-cell"><span class="tx-load tx-load--beam tx-load--xs" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--beam tx-load--sm" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--beam tx-load--md" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--beam tx-load--lg" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--beam tx-load--xl" aria-hidden="true"></span></span>
  </div>
  <div class="tx-row demo-two">
    <div class="tx-card">
      <p class="tx-loading" role="status"><span class="tx-load tx-load--xs tx-load--ring" aria-hidden="true"></span>Checking seat availability</p>
      <p class="tx-loading" role="status" style="margin-top:16px"><span class="tx-load tx-load--sm tx-load--voice" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>Preparing the recording</p>
    </div>
    <div class="tx-card demo-page" id="page">
      <p class="tx-cap">Loading line</p>
      <p style="margin:6px 0 14px;color:var(--ink-2)">This line runs across the top of a page while the next one loads.</p>
      <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="go">Load a page</button>
    </div>
  </div>
  <div class="tx-stage demo-stage"><div class="tx-loading tx-loading--block" role="status" style="color:#d6d6d2"><span class="tx-load tx-load--xl tx-load--beam" style="color:var(--stage-light)" aria-hidden="true"></span>Loading the programme</div></div>
</div>
<script>
var bar = window.TEDxStage.pageBar('#page');
document.getElementById('go').onclick = function () { bar.start(); setTimeout(bar.done, 1800); };
</script>
```
