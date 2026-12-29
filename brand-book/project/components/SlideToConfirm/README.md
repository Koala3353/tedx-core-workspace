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
