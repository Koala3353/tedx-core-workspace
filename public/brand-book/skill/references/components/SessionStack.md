# SessionStack

The session stack presents each session as a card that stays in place while the next one slides over it. The heading of every earlier card remains visible above, so the reader keeps the whole day in view while reading one session at a time. A covered card dims and recedes slightly.

**What you provide:** an ordered list with the class `.tx-stack`. Each item has a `.tx-stack__head`, with the time and title, and a `.tx-stack__body`. Then call `TEDxStage.sessionStack(el)`. Set `--from` to the height of a fixed page header plus 16px.

**Colour:** give each card the colour of its session with `data-tone="blue"`, `"teal"` or `"plum"`, and use the same colour on the cards of its speakers.

**Rules**
- Use it for three to five sessions. For individual talks, use the Agenda.
- Keep each title to one line on a phone, because only the first 58px of a covered card is shown.
- No ancestor may have `overflow: hidden`, since that prevents the cards from staying in place.
- If a card is too tall for the screen, the list remains an ordinary list, so that nothing is hidden. Moving keyboard focus into a covered card brings it back into view.

**Reduced motion:** the cards form an ordinary list and do not stack.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<style>
  .demo { height: 420px; overflow-y: auto; border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--app-bg); }
  .demo:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
  .demo { padding: 0 16px; }
  .tx-stack { padding: 90px 0 90px; gap: 40px; }
</style>
<div class="tx-frame" style="max-width:620px">
  <div class="demo" id="box" tabindex="0" role="region" aria-label="Scrolling example">
    <ol class="tx-stack" id="st">
      <li data-tone="blue"><div class="tx-stack__head"><span class="tx-stack__time">2:00 PM</span><h3 class="tx-stack__title">Session one: Beginnings</h3></div><div class="tx-stack__body"><p>Three talks on how an idea is first noticed, and on the people who chose to follow it.</p><div class="tx-faces" role="group" aria-label="Speakers in this session"><span><img src="stage/photo-2.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-1.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-3.webp" width="36" height="36" alt="[Describe the photograph]"></span></div><p style="font-size:14px">Three talks, 55 minutes</p></div></li>
      <li data-tone="teal"><div class="tx-stack__head"><span class="tx-stack__time">3:35 PM</span><h3 class="tx-stack__title">Session two: Turning points</h3></div><div class="tx-stack__body"><p>Four talks and a performance about the moment at which a plan changes direction.</p><div class="tx-faces" role="group" aria-label="Speakers in this session"><span><img src="stage/photo-4.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-5.webp" width="36" height="36" alt="[Describe the photograph]"></span></div><p style="font-size:14px">Four talks, 80 minutes</p></div></li>
      <li data-tone="plum"><div class="tx-stack__head"><span class="tx-stack__time">5:15 PM</span><h3 class="tx-stack__title">Session three: What follows</h3></div><div class="tx-stack__body"><p>Three talks on carrying an idea out of the hall and into the week after the event.</p><div class="tx-faces" role="group" aria-label="Speakers in this session"><span><img src="stage/photo-3.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-2.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-4.webp" width="36" height="36" alt="[Describe the photograph]"></span></div><p style="font-size:14px">Three talks, 55 minutes</p></div></li>
    </ol>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Play the scroll</button>
</div>
<script>
var S = window.TEDxStage;
S.sessionStack('#st');
/* demo only: scrolls the box so the effect can be seen without a wheel */
var box = document.getElementById('box');
document.querySelector('[data-replay]').onclick = function () {
  var from = performance.now(), end = box.scrollHeight - box.clientHeight;
  if (S.reduced()) { box.scrollTop = end; return; }
  (function go(now) { var p = Math.min(1, (now - from) / 3000); box.scrollTop = end * (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p)); if (p < 1) requestAnimationFrame(go); })(from);
};

</script>
```
