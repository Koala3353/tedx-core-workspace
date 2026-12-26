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
