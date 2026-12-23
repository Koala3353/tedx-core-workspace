# SpeakerCard

The speaker card is a 4:5 portrait with the speaker's name, role and talk below it. At rest, the photo is black and white and slightly dark, as if the speaker is waiting in the wings. On hover or focus, a narrow spotlight cone falls on them, the photo warms to colour and scales to 1.06 over 900ms (`ease-stage`), the card lifts 4px and the talk title turns red.

**What you provide:** the photo, the name, the role and organisation, and the talk title. The photo is a real portrait cropped to head and shoulders, at least 800px tall, with no cutouts. The whole card is one link to the speaker's page.

**Rules:** nothing is placed on the photograph, because TED does not permit text, labels or logos on photos. The name is Inter 700 19px below the picture, and it stays the person's name as they write it. Never use stock photos or AI faces. Lay the cards out in a `repeat(auto-fit, minmax(148px, 1fr))` grid with a gap of 16 to 24px, and enter them with `data-tx-reveal="rise"` and a `--i` stagger.

**Keyboard:** Tab reaches each linked card, which lights up as it does on hover, and Enter opens the speaker.

**Reduced motion:** there is no scale or lift, but the colour change still happens.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
