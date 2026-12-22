# Toast

The toast is a dark bar with 12px corners (`toast-bg`, dark in both themes, `e4`) that springs up 14px from the bottom on `spring-snappy`, stays 4 seconds and then slips away. It sits at the bottom of the screen on phones and at the bottom right (400px) on laptops.

**What you provide:** one sentence that confirms what just happened and, optionally, one action ("Undo", "View"). Call `TEDxStage.toast(message, { action, onAction })`.

**Rules:** use toasts only for confirmations, since errors that need a fix stay next to what caused them. Never show a toast on page load. One at a time is best, and there should never be more than three.

For typed toasts (success, info, warning, loading and promise) and a stack of up to three that you can swipe away, see Toaster, which this call now runs through.

## Working markup

```html
<div class="tx-frame"><div class="tx-row">
  <button class="tx-btn tx-btn--secondary" type="button" id="t1">Copy the event link</button>
  <button class="tx-btn tx-btn--quiet" type="button" id="t2">Add to calendar</button>
</div></div>
<script>
var S = window.TEDxStage;
document.getElementById('t1').onclick = function () { S.toast('The link is copied, so you can share it anywhere.'); };
document.getElementById('t2').onclick = function () { S.toast('Added to your calendar.', { action: 'Undo' }); };
</script>
```
