# Save bar

The save bar appears as soon as an answer on a settings page changes, and it goes away once the change is saved or discarded. People therefore never wonder whether something was kept.

**What you provide:** a `form`, and a `.tx-savebar` with a sentence, a `data-discard` button and a `data-save` button. Call `TEDxStage.saveBar(bar, form, { onSave })`, where `onSave(formData)` returns your own request as a promise.

**Rules**
- "Saved" appears only after the promise succeeds. If it fails, the bar stays, keeps the answers and says so.
- Use it on pages with several settings. A single switch saves by itself, and a short form keeps its own button.
- Leaving the page with unsaved changes makes the browser ask first.

**Reduced motion:** the bar fades instead of rising.
