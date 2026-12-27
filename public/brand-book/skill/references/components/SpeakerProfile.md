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

## Working markup

```html
<div class="tx-frame" id="sp" style="width:100%;max-width:800px;box-sizing:border-box;gap:20px">
 <div style="display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(148px,1fr))">
  <a class="tx-speaker" data-tone="plum" href="#speaker-3" data-profile="bio-3" data-tx-reveal="rise" style="--i:0"><div class="tx-speaker__photo"><img src="stage/photo-3.webp" width="800" height="1000" alt="[Describe the photograph]"></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker one</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">The title of the talk</p></div></a>
  <a class="tx-speaker" data-tone="blue" href="#speaker-2" data-profile="bio-2" data-tx-reveal="rise" style="--i:1"><div class="tx-speaker__photo"><img src="stage/photo-2.webp" width="800" height="1000" alt="[Describe the photograph]"></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker two</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">The title of the talk</p></div></a>
  <a class="tx-speaker" data-tone="teal" href="#speaker-5" data-profile="bio-5" data-tx-reveal="rise" style="--i:2"><div class="tx-speaker__photo"><img src="stage/photo-5.webp" width="800" height="1000" alt="[Describe the photograph]"></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker three</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">The title of the talk</p></div></a>
 </div>
</div>
<div id="bio-3" hidden><p>Two or three sentences introduce the speaker here. They say what the speaker works on, why it matters, and what the talk will ask of the audience.</p><p>The biography comes from the speaker, and they approve it before it is published.</p></div>
<div id="bio-2" hidden><p>Two or three sentences introduce the speaker here. They say what the speaker works on, why it matters, and what the talk will ask of the audience.</p><p>The biography comes from the speaker, and they approve it before it is published.</p></div>
<div id="bio-5" hidden><p>Two or three sentences introduce the speaker here. They say what the speaker works on, why it matters, and what the talk will ask of the audience.</p><p>The biography comes from the speaker, and they approve it before it is published.</p></div>
<script>
TEDxStage.reveal(document.body);
TEDxStage.speakerLight('#sp');
TEDxStage.speakerProfile('#sp');
</script>
```
