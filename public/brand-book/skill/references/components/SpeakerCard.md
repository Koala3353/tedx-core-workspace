# SpeakerCard

The speaker card is a 4:5 portrait with the speaker's name, role and talk below it. At rest, the photo is black and white and slightly dark, as if the speaker is waiting in the wings. On hover or focus, a narrow spotlight cone falls on them, the photo warms to colour and scales to 1.06 over 900ms (`ease-stage`), the card lifts 4px and the talk title turns red.

**What you provide:** the photo, the name, the role and organisation, and the talk title. The photo is a real portrait cropped to head and shoulders, at least 800px tall, with no cutouts. The whole card is one link to the speaker's page.

**Rules:** nothing is placed on the photograph, because TED does not permit text, labels or logos on photos. The name is Inter 700 19px below the picture, and it stays the person's name as they write it. Never use stock photos or AI faces. Lay the cards out in a `repeat(auto-fit, minmax(148px, 1fr))` grid with a gap of 16 to 24px, and enter them with `data-tx-reveal="rise"` and a `--i` stagger.

**Keyboard:** Tab reaches each linked card, which lights up as it does on hover, and Enter opens the speaker.

**Reduced motion:** there is no scale or lift, but the colour change still happens.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<div class="tx-frame" style="grid-template-columns:repeat(auto-fit,minmax(148px,1fr))">
  <a class="tx-speaker" href="#" data-tx-reveal="rise" style="--i:0"><div class="tx-speaker__photo"><svg viewBox="0 0 160 200" aria-hidden="true"><rect width="160" height="200" fill="#2a2a2f"/><circle cx="80" cy="78" r="34" fill="#6d6d70"/><path d="M18 200c4-46 30-72 62-72s58 26 62 72z" fill="#55555a"/></svg></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker name</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">Talk title goes here</p></div></a>
  <a class="tx-speaker" href="#" data-tx-reveal="rise" style="--i:1"><div class="tx-speaker__photo"><svg viewBox="0 0 160 200" aria-hidden="true"><rect width="160" height="200" fill="#26262a"/><circle cx="84" cy="80" r="32" fill="#7a7a7d"/><path d="M22 200c6-44 30-70 62-70s56 26 60 70z" fill="#4c4c50"/></svg></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker name</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">Talk title goes here</p></div></a>
  <a class="tx-speaker" href="#" data-tx-reveal="rise" style="--i:2"><div class="tx-speaker__photo"><svg viewBox="0 0 160 200" aria-hidden="true"><rect width="160" height="200" fill="#2c2c30"/><circle cx="78" cy="76" r="35" fill="#68686b"/><path d="M14 200c6-48 32-74 64-74s58 26 64 74z" fill="#58585c"/></svg></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker name</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">Talk title goes here</p></div></a>
</div>
<script>
TEDxStage.reveal(document.body);
</script>
```
