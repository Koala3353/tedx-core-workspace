# LineUp

The line-up presents the speakers side by side as narrow, darkened portraits. The chosen portrait widens over 580ms on `ease-stage` and gains its colour and settles from 1.12 to its true scale, while the name, role and talk rise into place below it, one after another.

**What you provide:** a `.tx-lineup__strip` with `role="tablist"`, one `.tx-lineup__p` button with `role="tab"` for each speaker, and a matching panel in `.tx-lineup__info`. Then call `TEDxStage.lineUp(el, { onChange })`. Mark the first speaker to show with `aria-selected="true"`.

**Rules**
- Nothing is placed on the photographs, because TED does not permit it. Names therefore stay below the strip, and each photographer is credited on the page.
- Use it for four to seven speakers. For more, use a grid of SpeakerCards.
- Photographs are real portraits at least 800px tall, with the face near the centre, because the narrow state shows only the middle of the picture.
- Pointing at a portrait chooses it on a laptop, and a tap does so on a phone. The arrow keys, Home and End move between speakers. On narrow screens, the strip scrolls sideways when the portraits do not fit.

**Keyboard:** the left and right arrow keys move between speakers, and Home and End go to the first and last.

**Reduced motion:** the widths change at once, and only the colour fades.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
