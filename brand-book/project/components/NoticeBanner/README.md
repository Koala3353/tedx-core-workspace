# NoticeBanner

The notice banner is a single line above the page for something that every visitor must know, such as a change of time.

It sits above the site header and pairs an icon with a full sentence, so its meaning never relies on colour. When someone dismisses it, the line folds away and the page moves up with it. Give it an `id` and it stays dismissed on that device until you change the id.

**What you provide:** the markup with your sentence and an optional link, then `TEDxStage.notice(el, { id, onClose })`. Leave the dismiss button out when the message must stay, in which case no script is needed.

**Rules**
- Show one notice at a time, and remove it once it no longer applies.
- Use the plain style for information and `tx-notice--warn` for a change or a problem.
- Never use it for a sponsor, an advertisement or a countdown that adds pressure.
- Use a **Toast** instead when the message answers something the visitor has just done.

**Keyboard:** Tab reaches the link and the dismiss button. After a dismissal, focus moves to the first control below the banner.

**Reduced motion:** the banner disappears without folding.

_Intentional addition: the portal has no public notice, so we designed this for the public site._
