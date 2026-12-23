# TextEffects

Three text animations for headlines and numbers: a scramble that resolves into a headline, a word that rolls in place inside a sentence, and an odometer for stats.

The scramble shows quiet grey glyphs that settle into the real letters from left to right, each letter coming into focus as it lands, and it takes about a second. The word roll swaps one word in a sentence, such as "ideas", "stories" and "voices", by lifting the old word out and the new one in, while the gap around it springs to the new width. It runs through the words twice, then rests on the first one. The odometer rolls each digit of a number to its value with a small stagger and keeps the commas still, so "1,200 people registered" reads cleanly the whole time.

**What you provide:** an element with the final text, then `TEDxStage.scramble(el, { ms })`, `TEDxStage.wordRoll(el, words, { ms, cycles })` or `TEDxStage.odometer(el, value)`. Call `odometer` again with a new value to roll to it, and call `replay()` on what `scramble` or `wordRoll` returns to play it again.

**Rules**
- Use one text effect per view, and only on a headline, a single word or a number.
- The real text is always available to screen readers through `aria-label` or hidden text, so the effect never hides the words.
- Keep the scramble glyphs grey and the landed letters in `ink`. The rolling word may use `accent-ink`, because red text is allowed where a red fill is not.
- Numbers use Inter with tabular figures, so the width never jumps while digits roll.
- Never loop forever. The word roll stops after two rounds and pauses while it is off screen.

**Reduced motion:** the headline appears whole, the word stays on the first choice, and numbers change without rolling.

_Intentional addition: the portal has no text effects like these, so we designed them for the public site._

## Working markup

```html
<div class="tx-frame" style="gap:24px">
  <div style="display:grid;gap:10px">
    <h2 class="tx-h" id="scr" style="font-size:clamp(28px,6vw,40px);line-height:1.05">The programme begins at 2:00 PM</h2>
    <p style="margin:0;color:var(--ink-2);font-size:18px">Attend for the <span id="roll">ideas</span>, and stay for the conversations that follow.</p>
  </div>
  <div class="tx-stats">
    <div class="tx-stat"><span class="tx-stat__n" id="o1">0</span><span class="tx-stat__l">days until the event</span></div>
    <div class="tx-stat"><span class="tx-stat__n" id="o2">0</span><span class="tx-stat__l">minutes at most for each talk</span></div>
    <div class="tx-stat"><span class="tx-stat__n" id="o3">0</span><span class="tx-stat__l">afternoon at Leong Hall</span></div>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="replay">Play it again</button>
    <button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="more">Show the next day</button>
  </div>
</div>
<script>
var S = window.TEDxStage;
var count = S.timeLeft('2027-04-17T13:00:00+08:00').d;
var scr = S.scramble('#scr');
var roll = S.wordRoll('#roll', ['ideas', 'stories', 'voices'], { ms: 2400 });
function stats() { S.odometer('#o1', count); S.odometer('#o2', 18); S.odometer('#o3', 1); }
stats();
document.getElementById('replay').onclick = function () {
  scr.replay(); roll.replay();
  ['#o1', '#o2', '#o3'].forEach(function (s) { var el = document.querySelector(s); el.removeAttribute('data-shape'); });
  stats();
};
document.getElementById('more').onclick = function () { count = Math.max(0, count - 1); S.odometer('#o1', count); };
</script>
```
