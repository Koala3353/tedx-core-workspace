# EmptyState

The empty state shows a small stage when there is nothing else to show. It has a soft spotlight cone, a red carpet ellipse (the only red) and a single object drawn in 1.4px `ink-2` lines. The lines draw themselves in one after another (1s each, 120ms apart), then the cone fades down, the carpet settles on `spring-settle` and a burst pops in last.

**What you provide:** an SVG on `viewBox 0 0 200 140` that uses the classes `ln` (with `pathLength="1"`), `dsh`, `cone`, `carpet` and `pop`. Add a title (Inter 600 18px) that says what is missing, one sentence that says what happens next and at most one button, then call `TEDxStage.drawArt(svg)`.

**Scenes the portal already has:** you can reuse the clipboard (nothing assigned), the check with a burst (all done), the paper plane (no requests), the calendar dots (nothing that day), the microphone on a stand (no announcements), the magnifier (no matches), the struck cloud (offline), one lit person with two dashed (no one matches), and the stanchions and rope (no access).

**Rules:** never use two red buttons. Write the title as a plain fact and the body as what happens next, not as an apology.

**Reduced motion:** the drawing is shown complete, with no draw-in.

## Working markup

```html
<div class="tx-frame">
  <div class="tx-empty">
    <svg class="tx-art" id="art" viewBox="0 0 200 140" aria-hidden="true">
      <defs><linearGradient id="cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".14"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>
      <radialGradient id="carpet"><stop offset="0" stop-color="#eb0028" stop-opacity=".34"/><stop offset=".55" stop-color="#eb0028" stop-opacity=".12"/><stop offset="1" stop-color="#eb0028" stop-opacity="0"/></radialGradient>
      <filter id="blur"><feGaussianBlur stdDeviation="2.4"/></filter></defs>
      <path class="cone" d="M90 0h20l48 118H42Z" fill="url(#cone)" filter="url(#blur)"/>
      <ellipse class="carpet" cx="100" cy="118" rx="66" ry="11" fill="url(#carpet)"/>
      <path class="ln" pathLength="1" d="M100 112V66"/>
      <path class="ln" pathLength="1" d="M86 112h28"/>
      <path class="ln" pathLength="1" d="M92 44a8 8 0 0 1 16 0v14a8 8 0 0 1-16 0z"/>
      <path class="ln" pathLength="1" d="M86 54a14 14 0 0 0 28 0"/>
      <g class="pop"><path class="dsh" d="M126 40l8-6M128 52h10M126 64l8 6"/></g>
    </svg>
    <h3>No announcements yet</h3>
    <p>Speakers will be listed here once they are confirmed.</p>
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Replay</button>
  </div>
</div>
<script>
var a = TEDxStage.drawArt('#art'); document.querySelector('[data-replay]').onclick = function () { a && a.replay(); };
</script>
```
