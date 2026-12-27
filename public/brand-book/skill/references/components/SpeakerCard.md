# SpeakerCard

The speaker card is a 4:5 portrait with the name, role and talk below it. The photograph is always in full colour, and the panel below it takes the colour of the speaker's session. When the pointer enters, the portrait moves a little closer over 900ms on `ease-stage`. On a phone, this happens as the card reaches the middle of the screen.

Add `data-tone="blue"`, `"teal"` or `"plum"` for the session. Call `TEDxStage.speakerLight(root)` once so that the portrait moves towards the pointer. Without it, the portrait moves towards the face. To open a biography in place, use **SpeakerProfile**.

**What you provide:** the photo, the name, the role and organisation, and the talk title. The photo is a real portrait cropped to head and shoulders, at least 800px tall, with no cutouts. The whole card is one link to the speaker's page.

When a speaker is confirmed but not yet public, or a portrait has not arrived, use the open place described below. Never fill the space with a drawing, a silhouette or a stock photograph.

**Rules:** never show a speaker in black and white, darken the portrait or use a black ground with black clothes, because the result reads as a memorial. Ask for portraits with colour in the clothes or the background. Nothing is placed on the photograph, because TED does not permit text, labels or logos on photos. The name is Inter 700 19px below the picture, and it stays the person's name as they write it. Never publish stock photos or AI faces; the portraits in this preview are models and stand in for real speakers. Lay the cards out in a `repeat(auto-fit, minmax(148px, 1fr))` grid with a gap of 16 to 24px, and enter them with `data-tx-reveal="rise"` and a `--i` stagger.

**Keyboard:** Tab reaches each linked card, which moves closer as it does on hover, and Enter opens the speaker.

**To be announced:** add `tx-speaker--tba` to a `div` and place a short line in `.tx-speaker__open`. The place stays plain, with no silhouette and no stock photograph, because either would suggest a person who has not been named. It is not a link, since there is nothing to open. Use at most three at once, and give a date for the announcement when your team has confirmed one.

**Reduced motion:** the portrait stays still.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<div class="tx-frame" style="width:100%;max-width:800px;box-sizing:border-box;gap:20px">
 <div style="display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(148px,1fr))">
  <a class="tx-speaker" data-tone="blue" href="#speaker-2" data-tx-reveal="rise" style="--i:0"><div class="tx-speaker__photo"><img src="stage/photo-2.webp" width="800" height="1000" alt="[Describe the photograph]"></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker one</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">The title of the talk</p></div></a>
  <a class="tx-speaker" data-tone="teal" href="#speaker-1" data-tx-reveal="rise" style="--i:1"><div class="tx-speaker__photo"><img src="stage/photo-1.webp" width="800" height="1000" alt="[Describe the photograph]"></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker two</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">The title of the talk</p></div></a>
  <a class="tx-speaker" data-tone="plum" href="#speaker-4" data-tx-reveal="rise" style="--i:2"><div class="tx-speaker__photo"><img src="stage/photo-4.webp" width="800" height="1000" alt="[Describe the photograph]"></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker three</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">The title of the talk</p></div></a>
  <div class="tx-speaker tx-speaker--tba" data-tone="blue" data-tx-reveal="rise" style="--i:3"><div class="tx-speaker__photo"><p class="tx-speaker__open"><span><b>Speaker four</b>This place is reserved.</span></p></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">To be announced</p><p class="tx-speaker__role">Date to be confirmed</p></div></div>
 </div>
</div>
<script>
TEDxStage.reveal(document.body);
TEDxStage.speakerLight(document.body);
document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */
</script>
```
