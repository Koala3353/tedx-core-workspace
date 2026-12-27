# SpeakerProfile

A speaker card opens into a full profile, and its photograph travels from the card into its new place over 620ms on `ease-stage`. Closing sends the photograph back to the card it came from.

**What you provide:** ordinary `.tx-speaker` cards with `data-profile="id"`, and for each card one hidden element with that id that holds the biography. Then call `TEDxStage.speakerProfile(root)`. It takes the photograph, name, role and talk from the card, so nothing is written twice. Give each card a real `href` to the speaker's own page, because the link still works without the script and when it is opened in a new tab.

**Rules**
- The photograph stays clear of text, because TED does not permit anything on top of it. The details sit beside it on a laptop and below it on a phone.
- Keep the biography to two or three sentences, and publish it only after the speaker has approved it. Never write one on their behalf.
- Speakers may not sell products, campaign or promote a religion in their biography.

**Keyboard:** Enter opens the profile and the left and right arrow keys move between speakers. Escape closes it and returns to the card.

**Reduced motion:** the profile appears at once. Browsers without View Transitions also open it directly.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
