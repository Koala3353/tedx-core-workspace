# ProgrammeBoard

The programme board shows what is on stage in letters that flip over, as they do on the boards in older railway stations. Only the letters that differ are turned, and they settle from left to right in about one second.

**What you provide:** an element containing the first line of text, then `TEDxStage.board(el, { cols, lines })`. It returns `set(text)`, which turns the board to the new text. `cols` is the longest row, 20 by default, and `lines` reserves the height so that the page does not move when a longer title arrives.

**Rules**
- Call `set()` only when the programme moves on. A board that flips for decoration soon becomes tiring.
- Place it on the event day page or on a lobby screen, together with the Agenda, which carries the full programme.
- Keep titles under 40 characters. Long titles wrap between words, and narrow phones use shorter rows.
- Write the text in its usual case, so that "TEDxAteneodeManilaU" keeps its correct form.
- Screen readers receive the plain text rather than the separate letters. If the change should be announced, place the board in an element with `aria-live="polite"`.

**Reduced motion:** the new text fades in, and nothing flips.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<div class="tx-frame" style="max-width:560px">
  <div class="tx-board">
    <div><p class="tx-board__label">On stage now</p><div id="now">Session one: Beginnings</div></div>
    <div><p class="tx-board__label">Next, at <span id="at">3:15 PM</span></p><div id="next">Break in the lobby</div></div>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Show the next session</button>
</div>
<script>
var S = window.TEDxStage, i = 0;
var day = [['2:00 PM', 'Session one: Beginnings'], ['3:15 PM', 'Break in the lobby'], ['3:35 PM', 'Session two: Turning points'], ['5:00 PM', 'Closing remarks'], ['5:15 PM', 'Doors close']];
var now = S.board('#now', { cols: 20, lines: 2 }), next = S.board('#next', { cols: 20, lines: 2 });
document.querySelector('[data-replay]').onclick = function () {
  i = (i + 1) % (day.length - 1);
  now.set(day[i][1]); next.set(day[i + 1][1]); document.getElementById('at').textContent = day[i + 1][0];
};
</script>
```
