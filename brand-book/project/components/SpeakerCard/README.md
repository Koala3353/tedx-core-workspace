# SpeakerCard

The speaker card is a 4:5 portrait with the name, role and talk below it. At rest, the photograph is black and white and slightly dark. When the card is hovered over or focused, the photograph gains its colour and grows to 1.03 over 900ms on `ease-stage`, as if the light had come up on that person.

**What you provide:** the photo, the name, the role and organisation, and the talk title. The photo is a real portrait cropped to head and shoulders, at least 800px tall, with no cutouts. The whole card is one link to the speaker's page.

**Placeholders:** until a portrait arrives, use one of the five stage pictures in the `stage` folder (`photo-1.webp` to `photo-5.webp`). They show objects rather than people, so nobody mistakes them for a speaker.

**Rules:** nothing is placed on the photograph, because TED does not permit text, labels or logos on photos. The name is Inter 700 19px below the picture, and it stays the person's name as they write it. Never use stock photos or AI faces. Lay the cards out in a `repeat(auto-fit, minmax(148px, 1fr))` grid with a gap of 16 to 24px, and enter them with `data-tx-reveal="rise"` and a `--i` stagger.

**Keyboard:** Tab reaches each linked card, which lights up as it does on hover, and Enter opens the speaker.

**Reduced motion:** there is no change of scale, but the colour change still happens.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
