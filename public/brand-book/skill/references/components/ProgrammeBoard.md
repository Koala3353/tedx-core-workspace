# ProgrammeBoard

The programme board is a split-flap sign, like the boards in older railway stations. Every tile is two flaps on a hinge: the upper flap falls, darkens as it turns away from the light, and the next letter lands below it. Only the letters that differ are turned, and a row settles from left to right in about one second. The first row is what is on stage now, and the rows after it are dimmer.

**What you provide:** a `.tx-board` with one `.tx-board__row` for each programme item, holding the time and the title, and `data-now` on the first. Call `TEDxStage.board(el, { cols, lines, min })` on each time and each title. It returns `set(text)`, which turns the tiles to the new text. `cols` is the longest row, 20 by default. `lines` reserves height for longer titles, and `min` is the narrowest tile in pixels, 17 by default.

**Rules**
- Call `set()` only when the programme moves on. A board that flips for decoration soon becomes tiring.
- Place it on the event day page or on a lobby screen, together with the Agenda, which carries the full programme.
- Keep titles within 15 characters, so that each one stays on a single row. Longer titles wrap between words.
- Write the text in its usual case. The sign shows capitals, as real boards do, so never set the event name on it. "TEDxAteneodeManilaU" must keep its correct form.
- Screen readers receive the plain text rather than the separate letters. If the change should be announced, place the board in an element with `aria-live="polite"`.

**Reduced motion:** the new text fades in, and nothing flips.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<div class="tx-frame" style="max-width:720px;width:100%;box-sizing:border-box">
  <div class="tx-board" id="board">
    <div class="tx-board__row tx-board__head"><span>Time</span><span>Leong Hall, 17 April</span></div>
    <div class="tx-board__row" data-now><div data-t>1:00</div><div data-w>Doors open</div></div>
    <div class="tx-board__row"><div data-t>2:00</div><div data-w>Session one</div></div>
    <div class="tx-board__row"><div data-t>3:15</div><div data-w>Coffee break</div></div>
    <div class="tx-board__row"><div data-t>3:35</div><div data-w>Session two</div></div>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Move to the next item</button>
</div>
<script>
var S = window.TEDxStage, i = 0;
var day = [['1:00', 'Doors open'], ['2:00', 'Session one'], ['3:15', 'Coffee break'], ['3:35', 'Session two'], ['5:00', 'Closing remarks'], ['5:15', 'Doors close']];
var rows = Array.prototype.map.call(document.querySelectorAll('.tx-board__row:not(.tx-board__head)'), function (r) {
  return [S.board(r.querySelector('[data-t]'), { cols: 4, min: 8 }), S.board(r.querySelector('[data-w]'), { cols: 15, min: 8 })];
});
document.querySelector('[data-replay]').onclick = function () {
  i = (i + 1) % day.length;
  rows.forEach(function (r, n) { var d = day[(i + n) % day.length]; setTimeout(function () { r[0].set(d[0]); r[1].set(d[1]); }, S.reduced() ? 0 : n * 140); });
};
</script>
```
