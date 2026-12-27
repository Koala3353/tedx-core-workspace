# WidePicture

A framed photograph grows to the full width of the page as the reader scrolls. Its corners straighten, and the picture settles to its true scale as it reaches the centre of the screen.

**What you provide:** a `.tx-wide` with a title in `.tx-wide__head`, a `figure` that holds the picture in `.tx-wide__photo`, and a `figcaption`. Then call `TEDxStage.widePicture(el)`. Give the section the full width of the page, and supply a photograph at least 2000px wide.

**Rules**
- The title is placed above the picture and never on it, because TED does not permit text on photographs. The caption credits the photographer.
- Use our own event or venue photographs, never images from TED conferences. The picture in the example is only a placeholder.
- Use it once on a page, since a second one weakens the first.

**Reduced motion:** the picture is at full width from the start. The same applies when scripts are unavailable.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<style>
  .demo { height: 400px; overflow-y: auto; border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--app-bg); }
  .demo:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
  .demo .tx-wide { padding: 150px 0 12px; }
</style>
<div class="tx-frame" style="max-width:660px">
  <div class="demo" id="box" tabindex="0" role="region" aria-label="Scrolling example">
    <section class="tx-wide" id="wp">
      <div class="tx-wide__head"><h2 class="h1" style="margin:0">A hall that fills with ideas</h2><p class="lead" style="margin:12px 0 0;color:var(--ink-2)">The picture grows as the reader scrolls, and it fills the page once it reaches the centre of the screen.</p></div>
      <figure><div class="tx-wide__photo"><img src="stage/seats.webp" width="1600" height="900" alt="[Describe the photograph]"></div><figcaption>A caption and the photographer's credit belong here. Photograph: [Name]</figcaption></figure>
    </section>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Play the scroll</button>
</div>
<script>
var S = window.TEDxStage;
S.widePicture('#wp');
/* demo only: scrolls the box so the effect can be seen without a wheel */
var box = document.getElementById('box');
document.querySelector('[data-replay]').onclick = function () {
  var from = performance.now(), end = box.scrollHeight - box.clientHeight;
  if (S.reduced()) { box.scrollTop = end; return; }
  (function go(now) { var p = Math.min(1, (now - from) / 2600); box.scrollTop = end * (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p)); if (p < 1) requestAnimationFrame(go); })(from);
};
box.scrollTop = 80;
</script>
```
