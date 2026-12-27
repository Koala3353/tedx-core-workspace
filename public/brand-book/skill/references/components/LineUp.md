# LineUp

The line-up presents the speakers side by side as narrow portraits in full colour. The chosen portrait widens over 580ms on `ease-stage` and settles from 1.12 to its true scale, while the name, role and talk rise into place below it, one after another.

**What you provide:** a `.tx-lineup__strip` with `role="tablist"`, one `.tx-lineup__p` button with `role="tab"` for each speaker, and a matching panel in `.tx-lineup__info`. Then call `TEDxStage.lineUp(el, { onChange })`. Mark the first speaker to show with `aria-selected="true"`.

**Rules**
- Nothing is placed on the photographs, because TED does not permit it. Names therefore stay below the strip, and each photographer is credited on the page.
- Use it for four to seven speakers. For more, use a grid of SpeakerCards.
- Photographs are real portraits at least 800px tall, with the face near the centre, because the narrow state shows only the middle of the picture.
- Pointing at a portrait chooses it on a laptop, and a tap does so on a phone. The arrow keys, Home and End move between speakers. On narrow screens, the strip scrolls sideways when the portraits do not fit.

**Keyboard:** the left and right arrow keys move between speakers, and Home and End go to the first and last.

**Reduced motion:** the widths change at once, and the portraits stay still.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<div class="tx-frame">
  <div class="tx-lineup" id="lu">
    <div class="tx-lineup__strip" role="tablist" aria-label="Speakers">
      <button class="tx-lineup__p" role="tab" id="lt0" aria-controls="lp0" aria-selected="false" aria-label="Speaker one"><img src="stage/photo-1.webp" width="800" height="1000" alt="[Describe the photograph]"></button>
      <button class="tx-lineup__p" role="tab" id="lt1" aria-controls="lp1" aria-selected="false" aria-label="Speaker two"><img src="stage/photo-2.webp" width="800" height="1000" alt="[Describe the photograph]"></button>
      <button class="tx-lineup__p" role="tab" id="lt2" aria-controls="lp2" aria-selected="true" aria-label="Speaker three"><img src="stage/photo-3.webp" width="800" height="1000" alt="[Describe the photograph]"></button>
      <button class="tx-lineup__p" role="tab" id="lt3" aria-controls="lp3" aria-selected="false" aria-label="Speaker four"><img src="stage/photo-4.webp" width="800" height="1000" alt="[Describe the photograph]"></button>
      <button class="tx-lineup__p" role="tab" id="lt4" aria-controls="lp4" aria-selected="false" aria-label="Speaker five"><img src="stage/photo-5.webp" width="800" height="1000" alt="[Describe the photograph]"></button>
    </div>
    <div class="tx-lineup__info">
      <div role="tabpanel" id="lp0" data-tone="blue" aria-labelledby="lt0"><p class="tx-lineup__name">Speaker one</p><p class="tx-lineup__role">Role, organisation</p><p class="tx-lineup__talk">Title of the first talk</p></div>
      <div role="tabpanel" id="lp1" data-tone="blue" aria-labelledby="lt1"><p class="tx-lineup__name">Speaker two</p><p class="tx-lineup__role">Role, organisation</p><p class="tx-lineup__talk">Title of the second talk</p></div>
      <div role="tabpanel" id="lp2" data-tone="teal" aria-labelledby="lt2"><p class="tx-lineup__name">Speaker three</p><p class="tx-lineup__role">Role, organisation</p><p class="tx-lineup__talk">Title of the third talk</p></div>
      <div role="tabpanel" id="lp3" data-tone="plum" aria-labelledby="lt3"><p class="tx-lineup__name">Speaker four</p><p class="tx-lineup__role">Role, organisation</p><p class="tx-lineup__talk">Title of the fourth talk</p></div>
      <div role="tabpanel" id="lp4" data-tone="plum" aria-labelledby="lt4"><p class="tx-lineup__name">Speaker five</p><p class="tx-lineup__role">Role, organisation</p><p class="tx-lineup__talk">Title of the fifth talk</p></div>
    </div>
  </div>
</div>
<script>
TEDxStage.lineUp('#lu');
</script>
```
