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

## Working markup

```html
<div class="tx-frame" style="width:100%;box-sizing:border-box;padding-inline:0">
  <div class="tx-notice" id="n1" role="region" aria-label="Notice">
    <div class="tx-notice__in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.8v.2"/></svg><p>Registration opens soon, and the date will be announced on this page. <a href="#programme">View the programme</a></p><button class="tx-notice__x" type="button" aria-label="Dismiss this notice"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
  </div>
  <div class="tx-notice tx-notice--warn" role="region" aria-label="Important notice">
    <div class="tx-notice__in"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.2"/></svg><p>The starting time has changed, so doors now open at 1:30 PM. <a href="#programme">View the new times</a></p></div>
  </div>
  <div class="tx-row" style="justify-content:center"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="again">Show the first notice again</button></div>
</div>
<script>
var n = TEDxStage.notice('#n1'); /* add an id, such as { id: 'registration-1' }, so that it stays dismissed */
document.getElementById('again').onclick = n.show;
document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */
</script>
```
