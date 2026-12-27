# EmptyState

The empty state appears when a list has nothing in it yet. It shows a row of empty seats in fine lines, a title that states the fact, and one sentence that says what happens next.

**What you provide:** a `.tx-empty` holding a `.tx-empty__pic`, a heading and a sentence, with at most one button. Place the drawing inside `.tx-empty__pic` as an SVG with `tx-art`, and then call `TEDxStage.drawArt(svg)`, which draws every path that has the class `ln` and `pathLength="1"`.

**Rules**
- Use the drawing once on a page, for the main list. A small empty area needs only the title and the sentence.
- Take another drawing from the **SVG library** when seats do not suit the subject, and keep to one line weight.
- Write the title as a plain fact and the sentence as what happens next, not as an apology.
- The button is secondary unless it is the main action on the page.

**Reduced motion:** the drawing is complete from the start.

## Working markup

```html
<div class="tx-frame">
  <div class="tx-empty">
    <div class="tx-empty__pic"><svg class="tx-art" id="art" viewBox="0 0 84 24" aria-hidden="true"><path class="ln" pathLength="1" d="M9.5 3h5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5h-5a2.5 2.5 0 0 1-2.5-2.5v-5a2.5 2.5 0 0 1 2.5-2.5z"/><path class="ln" pathLength="1" d="M4 9.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9.5"/><path class="ln" pathLength="1" d="M7.5 18v3M16.5 18v3"/><path class="ln" pathLength="1" d="M39.5 3h5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5h-5a2.5 2.5 0 0 1-2.5-2.5v-5a2.5 2.5 0 0 1 2.5-2.5z"/><path class="ln" pathLength="1" d="M34 9.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9.5"/><path class="ln" pathLength="1" d="M37.5 18v3M46.5 18v3"/><path class="ln" pathLength="1" d="M69.5 3h5a2.5 2.5 0 0 1 2.5 2.5v5a2.5 2.5 0 0 1-2.5 2.5h-5a2.5 2.5 0 0 1-2.5-2.5v-5a2.5 2.5 0 0 1 2.5-2.5z"/><path class="ln" pathLength="1" d="M64 9.5V17a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9.5"/><path class="ln" pathLength="1" d="M67.5 18v3M76.5 18v3"/></svg></div>
    <h3>Nothing to approve</h3>
    <p>Work appears here once someone sends it to you for checking.</p>
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Draw again</button>
  </div>
</div>
<script>
var art = TEDxStage.drawArt('#art');
document.querySelector('[data-replay]').onclick = function () { art.replay(); };
</script>
```
