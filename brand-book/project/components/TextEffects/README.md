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
