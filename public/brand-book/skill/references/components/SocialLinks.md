# SocialLinks

Social links lead to the accounts of the event. They are names and not logos, so that nobody has to recognise a symbol and no company's mark competes with ours.

A thin line draws itself under a name when the pointer reaches it, and the small arrow shows that the link leaves the website. The links take the colour of the text around them, so they work in the footer and on either theme.

**What you provide:** a list of links inside a `nav` with the label "Social media". Add `rel="noopener"` and `target="_blank"` when a link opens a new tab.

**Rules**
- List only accounts that belong to this event and that someone updates.
- Follow the name of the event exactly in each account, as the TEDx rules ask.
- Place the links in the footer or on the contact page, and not above the content.
- Do not add feeds or follow buttons from those companies, because they track visitors before anyone agrees to it.

**Keyboard:** Tab moves through the links, and the line appears for the keyboard as well.

**Reduced motion:** the line appears at once, and the arrow stays still.

_Intentional addition: the portal has no public links, so we designed this for the event site._

## Working markup

```html
<div class="tx-frame" style="width:100%;box-sizing:border-box;max-width:640px;justify-items:center">
  <nav aria-label="Social media"><ul class="tx-social">
    <li><a href="#">Instagram<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg></a></li><li><a href="#">Facebook<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg></a></li><li><a href="#">YouTube<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg></a></li><li><a href="#">LinkedIn<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg></a></li>
  </ul></nav>
</div>
<script>
document.addEventListener('click', function (e) { if (e.target.closest('a')) e.preventDefault(); }); /* preview only */
</script>
```
