# PrivacyChoice

This notice asks whether the website may measure how it is used, and remembers the answer on that device.

It rests at the foot of the screen without covering the page or stopping anyone from reading. "Decline" and "Accept" have the same size, colour and distance, because consent only counts when both answers are equally easy.

**What you provide:** the markup, a link to the privacy notice, and `TEDxStage.privacyChoice(el, { id, onAccept, onDecline })`. Start any tracking inside `onAccept`, which also runs on later visits by someone who accepted. Change the `id` when the purpose changes, so that people are asked again. Remove `tx-consent--inline` on your page, since that class is for this preview.

**Rules**
- Add this only if the website tracks visitors. A website without tracking needs no notice, and that is the better choice.
- Load nothing from an analytics or advertising company before someone accepts.
- Say what is collected and why in one or two sentences, and avoid "to improve your experience" without a detail.
- Keep a link in the footer that calls `open()`, because people may change their minds.
- Ask the team's privacy custodian to approve the words before the website is published.

**Keyboard:** the notice follows the page in the tab order and does not trap the focus. After an answer, the focus returns to the link that opened it.

**Reduced motion:** the notice appears in place.

_Intentional addition: the portal has no visitors to ask, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame" style="width:100%;box-sizing:border-box;max-width:560px">
  <section class="tx-consent tx-consent--inline" id="c" aria-labelledby="ct">
    <div><h2 id="ct">May we measure how this website is used?</h2><p>We would count visits and the pages people read, so that we can improve the website. The website works in the same way if you decline. <a href="#">Read the privacy notice</a></p></div>
    <div class="tx-consent__acts"><button class="tx-btn tx-btn--secondary" type="button" data-choice="no">Decline</button><button class="tx-btn tx-btn--secondary" type="button" data-choice="yes">Accept</button></div>
  </section>
  <button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="again" style="justify-self:center">Change your privacy choice</button>
</div>
<script>
try { localStorage.removeItem('tx-privacy-preview'); } catch (e) { /* preview only */ }
var c = TEDxStage.privacyChoice('#c', { id: 'preview', onAccept: function () { /* start measuring here, and nowhere else */ } });
document.getElementById('again').onclick = function () { c.open(); };
document.querySelector('#c a').onclick = function (e) { e.preventDefault(); }; /* preview only */
</script>
```
