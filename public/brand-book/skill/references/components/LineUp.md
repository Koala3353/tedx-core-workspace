# LineUp

The line-up presents the speakers side by side as narrow portraits in black and white. The chosen portrait widens over 580ms on `ease-stage` and gains its colour, while the name, role and talk appear below it.

**What you provide:** a `.tx-lineup__strip` with `role="tablist"`, one `.tx-lineup__p` button with `role="tab"` for each speaker, and a matching panel in `.tx-lineup__info`. Then call `TEDxStage.lineUp(el, { onChange })`. Mark the first speaker to show with `aria-selected="true"`.

**Rules**
- Nothing is placed on the photographs, because TED does not permit it. Names therefore stay below the strip, and each photographer is credited on the page.
- Use it for four to seven speakers. For more, use a grid of SpeakerCards.
- Photographs are real portraits at least 800px tall, with the face near the centre, because the narrow state shows only the middle of the picture.
- Pointing at a portrait chooses it on a laptop, and a tap does so on a phone. The arrow keys, Home and End move between speakers. On narrow screens, the strip scrolls sideways when the portraits do not fit.

**Keyboard:** the left and right arrow keys move between speakers, and Home and End go to the first and last.

**Reduced motion:** the widths change at once, and only the colour fades.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<div class="tx-frame">
  <div class="tx-lineup" id="lu">
    <div class="tx-lineup__strip" role="tablist" aria-label="Speakers">
      <button class="tx-lineup__p" role="tab" id="lt0" aria-controls="lp0" aria-selected="false" aria-label="Speaker one"><svg viewBox="0 0 160 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="160" height="200" fill="#2f2a28"/><circle cx="80" cy="78" r="33" fill="#a98a78"/><path d="M18 200c4-46 30-72 62-72s58 26 62 72z" fill="#5b4640"/></svg></button>
      <button class="tx-lineup__p" role="tab" id="lt1" aria-controls="lp1" aria-selected="false" aria-label="Speaker two"><svg viewBox="0 0 160 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="160" height="200" fill="#262b2e"/><circle cx="84" cy="78" r="33" fill="#8f7a6c"/><path d="M22 200c4-46 30-72 62-72s58 26 62 72z" fill="#3f5561"/></svg></button>
      <button class="tx-lineup__p" role="tab" id="lt2" aria-controls="lp2" aria-selected="true" aria-label="Speaker three"><svg viewBox="0 0 160 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="160" height="200" fill="#2e2b26"/><circle cx="78" cy="78" r="33" fill="#b39a80"/><path d="M16 200c4-46 30-72 62-72s58 26 62 72z" fill="#6b5a3c"/></svg></button>
      <button class="tx-lineup__p" role="tab" id="lt3" aria-controls="lp3" aria-selected="false" aria-label="Speaker four"><svg viewBox="0 0 160 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="160" height="200" fill="#282a30"/><circle cx="82" cy="78" r="33" fill="#9c7f70"/><path d="M20 200c4-46 30-72 62-72s58 26 62 72z" fill="#4a4c66"/></svg></button>
      <button class="tx-lineup__p" role="tab" id="lt4" aria-controls="lp4" aria-selected="false" aria-label="Speaker five"><svg viewBox="0 0 160 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="160" height="200" fill="#2b2a2a"/><circle cx="79" cy="78" r="33" fill="#a58c7c"/><path d="M17 200c4-46 30-72 62-72s58 26 62 72z" fill="#5a5050"/></svg></button>
    </div>
    <div class="tx-lineup__info">
      <div role="tabpanel" id="lp0" aria-labelledby="lt0"><p class="tx-lineup__name">Speaker one</p><p class="tx-lineup__role">Role, organisation</p><p class="tx-lineup__talk">Title of the first talk</p></div>
      <div role="tabpanel" id="lp1" aria-labelledby="lt1"><p class="tx-lineup__name">Speaker two</p><p class="tx-lineup__role">Role, organisation</p><p class="tx-lineup__talk">Title of the second talk</p></div>
      <div role="tabpanel" id="lp2" aria-labelledby="lt2"><p class="tx-lineup__name">Speaker three</p><p class="tx-lineup__role">Role, organisation</p><p class="tx-lineup__talk">Title of the third talk</p></div>
      <div role="tabpanel" id="lp3" aria-labelledby="lt3"><p class="tx-lineup__name">Speaker four</p><p class="tx-lineup__role">Role, organisation</p><p class="tx-lineup__talk">Title of the fourth talk</p></div>
      <div role="tabpanel" id="lp4" aria-labelledby="lt4"><p class="tx-lineup__name">Speaker five</p><p class="tx-lineup__role">Role, organisation</p><p class="tx-lineup__talk">Title of the fifth talk</p></div>
    </div>
  </div>
</div>
<script>
TEDxStage.lineUp('#lu');
</script>
```
