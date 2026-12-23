# Toaster

The toaster shows short, typed messages that stack at the bottom of the screen and confirm what just happened.

Each toast carries an icon and a word for its type, so the meaning never rests on colour alone. A new toast rises 28px out of a soft blur on `spring-snappy`, and up to three stay visible, with older ones tucked behind and scaled down. When you hover or focus the stack, it spreads out and every timer pauses, and you can drag any toast sideways, by touch or with a mouse, to send it away. A loading toast keeps its place and morphs into its result, so the spinner gives way to a drawn tick or an amber mark.

**What you provide:** one full sentence that says what is now true, plus an optional action ("View ticket", "Undo"). Call `TEDxStage.toaster.success(message, { action, onAction, close, ms })`, or use `.info`, `.warn` and `.error` in the same way. For work in progress, `const t = TEDxStage.toaster.loading(message)` returns `t.done(message)` and `t.fail(message)`, and `TEDxStage.toaster.promise(promise, { loading, success, error })` does the same for a promise. For a plain confirmation, `TEDxStage.toast(message, { action, onAction, ms })` is the short form, and it joins the same stack.

**Rules**
- Use toasts for confirmations and light notes. An error that needs a fix stays next to the field that caused it.
- Success says "Done" in green, info says "Information" in blue, a warning says "Check this" in amber, and a failure says "Not completed" in amber, because errors are never red.
- A toast stays 4 seconds, or 6 seconds when it has an action or a warning. Warnings and failures also get a close button.
- Never show a toast on page load, and never stack more than three, since older ones wait behind the third.
- The stack sits full width at the bottom on phones and at the bottom right (380px) on laptops, and it lives in the top layer so a dialog never hides it.

**Keyboard:** toasts never take the focus. Tab reaches the action and Close buttons, and every timer pauses while the focus is inside the stack.

**Reduced motion:** toasts fade in and out in place, the spinner becomes a still ring, and the stack spreads without sliding.

_Intentional addition: the portal has no typed or stacking toaster, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame">
  <p class="tx-cap">Try each type, then hover the stack to spread it out, or drag a toast sideways to dismiss it.</p>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="ok">Reserve a seat</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="info">Show a note</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="warn">Show a warning</button>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="load">Save a shift</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="prom">Check the waitlist</button>
    <button class="tx-btn tx-btn--quiet" type="button" id="plain">Copy the event link</button>
  </div>
</div>
<script>
var S = window.TEDxStage, T = S.toaster, n = 0;
document.getElementById('ok').onclick = function () {
  T.success('Your seat is reserved, and your ticket has been sent by email.', { action: 'View ticket', onAction: function () { T.info('Your ticket opens in a new tab on the real site.'); } });
};
document.getElementById('info').onclick = function () { T.info('Doors open at 1:00 PM, and the first talk begins at 2:00 PM.'); };
document.getElementById('warn').onclick = function () { T.warn('Registration closes soon, so please complete the form to keep your seat.'); };
document.getElementById('load').onclick = function () {
  var t = T.loading('Saving your volunteer shift now.');
  setTimeout(function () { t.done('Your shift is confirmed for 1:00 PM to 4:00 PM.'); }, 1600);
};
document.getElementById('prom').onclick = function () {
  var ok = n++ % 2 === 0;
  T.promise(new Promise(function (res, rej) { setTimeout(ok ? res : rej, 1500); }), {
    loading: 'Checking the waitlist.',
    success: 'A seat has become available and will be held for you for 15 minutes.',
    error: 'The waitlist could not be reached. Please try again in one minute.'
  }).catch(function () {});
};
document.getElementById('plain').onclick = function () { S.toast('The link has been copied.'); };
</script>
```
