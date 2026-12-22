# LitText

Lit text is a short passage whose words brighten one after another as the reader scrolls, as if a light were moving along the line. A word that has been lit stays lit, so the reader may scroll back without losing it.

**What you provide:** one paragraph with the class `.tx-lit`, then `TEDxStage.litText(el)`. The first word lights as the passage enters the screen, and the last one lights when the passage reaches the centre; links or emphasis inside the paragraph are kept.

**Rules**
- Use it once on a page, for the theme statement or a similar passage of 20 to 50 words. Longer text becomes slow to read.
- Never use it for information that people need, such as the date, the venue or a price, because unlit words are deliberately faint.
- Leave clear space above and below, so that the passage is the only thing on the screen while it lights.

**Reduced motion:** the whole passage is lit from the start. It is also fully lit when scripts are unavailable.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<style>
  .demo { height: 340px; overflow-y: auto; border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--app-bg); }
  .demo:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
  .pad { padding: 330px 28px 80px; }
  .tx-lit { margin-inline: auto; font-size: clamp(22px, 4vw, 32px); }
</style>
<div class="tx-frame">
  <div class="demo" id="box" tabindex="0" role="region" aria-label="Scrolling example">
    <div class="pad"><p class="tx-lit" id="lit">Every idea begins in the dark, as a question that one person cannot set aside. On this stage, it is given a light, a voice and eighteen minutes, and then it belongs to everyone in the room.</p></div>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Play the scroll</button>
</div>
<script>
var S = window.TEDxStage;
S.litText('#lit');
/* demo only: scrolls the box so the effect can be seen without a wheel */
var box = document.getElementById('box');
document.querySelector('[data-replay]').onclick = function () {
  var from = performance.now(), end = box.scrollHeight - box.clientHeight;
  if (S.reduced()) { box.scrollTop = end; return; }
  (function go(now) { var p = Math.min(1, (now - from) / 3600); box.scrollTop = end * (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p)); if (p < 1) requestAnimationFrame(go); })(from);
};
box.scrollTop = 170;
</script>
```
