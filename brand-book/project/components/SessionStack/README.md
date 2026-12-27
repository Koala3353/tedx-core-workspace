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
