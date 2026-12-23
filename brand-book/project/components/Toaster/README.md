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
