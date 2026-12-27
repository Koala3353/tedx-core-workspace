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
