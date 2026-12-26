# EmptyState

The empty state appears when a list has nothing in it yet. It shows an empty stage with the microphone ready, a title that states the fact, and one sentence that says what happens next.

**What you provide:** a `.tx-empty` holding a `.tx-empty__pic`, a heading and a sentence, with at most one button. Then call `TEDxStage.stageLight('.tx-empty__pic', { scene: 'mic', strike: true })`, and the light comes on as the page opens.

**Rules**
- Use the picture once on a page, for the main list. A small empty area needs only the title and the sentence.
- Write the title as a plain fact and the sentence as what happens next, not as an apology.
- The button is secondary unless it is the main action on the page.
- For a line drawing of your own, `TEDxStage.drawArt(svg)` still draws in every path that has the class `ln` and `pathLength="1"`.

**Reduced motion:** the picture is shown lit and still.

## Working markup

```html
<div class="tx-frame">
  <div class="tx-empty">
    <div class="tx-empty__pic" id="pic"></div>
    <h3>No speakers announced yet</h3>
    <p>Speakers will be listed here once they are confirmed.</p>
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Strike the light again</button>
  </div>
</div>
<script>
var light = TEDxStage.stageLight('#pic', { scene: 'mic', strike: true });
document.querySelector('[data-replay]').onclick = function () { light.strike(); };
</script>
```
