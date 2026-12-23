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
