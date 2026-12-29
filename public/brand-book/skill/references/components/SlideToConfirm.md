# Slide to confirm

A slider for the few actions that are final. When the slide is complete, the red bar breaks into particles that circle while the work is saved, and they then settle into a red circle with a white check that fills the pop-up.

Use it for something finished or accepted, such as completing a task, approving a request or confirming attendance. Everything else remains a **Button**, and an action that removes something uses hold to confirm in **Button motion**, because the finish celebrates and a cancellation does not.

**Never leave a slider on a page.** Show a normal button first, and let it open a **Dialog** that says what will happen and holds the slider with a Cancel button. The slider appears only once someone has chosen the action.

**What you provide:** an empty `<button class="tx-slide">` and then `TEDxStage.slide(btn, { action, onConfirm, onDone, doneLabel, onError })`.

- `action` completes the words "Slide to", for example "confirm attendance".
- `onConfirm` saves the work and returns a promise. The check forms only after that promise resolves. If it rejects or resolves to `false`, the particles run back into the slider and nothing is marked as done.
- `onDone` runs once the check has been seen. Close the pop-up or move to the next page there, and never in `onConfirm`.
- `onError` receives the reason, so tell the visitor what happened and what to do next.
- `doneLabel` is one or two words below the check, such as "Confirmed".

**What it covers:** the finish fills the dialog, card or next step that holds the slider, or an element marked `data-finish`. Otherwise, it fills the screen. `cover` names another element.

**Rules**
- The slider counts as the red element of the view, so nothing else in that pop-up is red.
- Say beforehand whether the action can be undone.
- Never show the check for work that has not been saved.

**Keyboard and screen readers:** dragging is never required, and the slider announces itself when it needs a second press. A tap, Enter or Space asks for a second press within four seconds, and that second press confirms.

**Reduced motion:** the particles are skipped. The slider shows "Saving" and then a check with the label.

**Without the slider:** `TEDxStage.finish(el, { label })` plays the same finish from any element. Call `gather()` when the work is saved, `back()` when it is not, and `leave()` to fade it out.

## Working markup

```html
<style>
.demo-pop { box-sizing: border-box; width: min(100%, 440px); margin-inline: auto; padding: 24px; border-radius: var(--r-lg); background: var(--s2); box-shadow: var(--e3); }
</style>
<div class="tx-frame">
  <div class="demo-pop" data-finish>
    <h3 class="tx-dlg__title">Confirm that you will attend</h3>
    <p class="tx-dlg__text">Your seat is then held for you. If your plans change, you may still release it.</p>
    <div class="tx-dlg__foot"><button class="tx-slide" type="button" id="inline"></button></div>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="open">Confirm attendance</button>
    <button class="tx-btn tx-btn--quiet" type="button" id="fail">See a save that fails</button>
  </div>
  <p class="tx-cap">The panel shows what the pop-up holds. On a page, a button like the one above opens it.</p>
</div>

<dialog class="tx-dlg" id="d" aria-labelledby="dt" aria-describedby="dd">
  <div class="tx-dlg__panel">
    <h2 class="tx-dlg__title" id="dt">Confirm that you will attend</h2>
    <p class="tx-dlg__text" id="dd">Your seat is then held for you. If your plans change, you may still release it.</p>
    <div class="tx-dlg__foot">
      <button class="tx-slide" type="button" id="slide"></button>
      <button class="tx-btn tx-btn--quiet tx-btn--block" type="button" data-close data-autofocus>Cancel</button>
    </div>
  </div>
</dialog>
<script>
var S = window.TEDxStage, broken = false, dialog = S.dialog('#d');
/* This wait stands in for your own server. */
function save() { return new Promise(function (ok, no) { setTimeout(function () { if (broken) no(new Error('offline')); else ok(); }, 900); }); }
var inline = S.slide('#inline', { action: 'confirm attendance', doneLabel: 'Confirmed', onConfirm: function () { broken = false; return save(); }, onDone: function () { setTimeout(function () { inline.reset(); }, 300); } });
var slide = S.slide('#slide', {
  action: 'confirm attendance', doneLabel: 'Confirmed', onConfirm: save,
  onDone: function () { dialog.close(); },
  onError: function () { dialog.close(); S.toaster.error('Your attendance was not saved, because the connection failed. Please try again.'); }
});
document.getElementById('open').onclick = function () { broken = false; slide.reset(); dialog.open(this); };
document.getElementById('fail').onclick = function () { broken = true; slide.reset(); dialog.open(this); };
</script>
```
