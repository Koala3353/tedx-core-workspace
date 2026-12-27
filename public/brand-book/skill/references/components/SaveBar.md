# Save bar

The save bar appears as soon as an answer on a settings page changes, and it goes away once the change is saved or discarded. People therefore never wonder whether something was kept.

**What you provide:** a `form`, and a `.tx-savebar` with a sentence, a `data-discard` button and a `data-save` button. Call `TEDxStage.saveBar(bar, form, { onSave })`, where `onSave(formData)` returns your own request as a promise.

**Rules**
- "Saved" appears only after the promise succeeds. If it fails, the bar stays, keeps the answers and says so.
- Use it on pages with several settings. A single switch saves by itself, and a short form keeps its own button.
- Leaving the page with unsaved changes makes the browser ask first.

**Reduced motion:** the bar fades instead of rising.

## Working markup

```html
<style>.demo{position:relative;display:grid;justify-items:center;width:100%;min-height:340px;overflow:hidden}
</style>
<div class="demo"><form class="tx-frame" id="set" style="max-width:520px;width:100%;box-sizing:border-box;gap:20px">
  <div class="tx-field"><label for="sn">Name shown to the team</label><input class="tx-input" id="sn" name="name" value="Bea Navarro" autocomplete="off"></div>
  <div class="tx-field"><label for="sc">Best way to reach you</label><input class="tx-input" id="sc" name="reach" value="Telegram" autocomplete="off"></div>
  <p class="tx-hint">Change either answer and the bar appears. Nothing is sent from this preview.</p>
</form>
<div class="tx-savebar tx-savebar--in" id="bar" role="region" aria-label="Unsaved changes"><p role="status">You have changes that are not saved.</p><button class="tx-btn tx-btn--quiet" type="button" data-discard>Discard</button><button class="tx-btn tx-btn--primary" type="button" data-save>Save</button></div></div>
<style>.demo{position:relative;display:grid;justify-items:center;width:100%;min-height:340px;overflow:hidden}</style>
<script>
var S = window.TEDxStage;
S.saveBar('#bar', '#set', { onSave: function () { return new Promise(function (r) { setTimeout(r, 900); }); } });
setTimeout(function () { var i = document.getElementById('sn'); if (i.value === 'Bea Navarro') { i.value = 'Bea N.'; i.dispatchEvent(new Event('input', { bubbles: true })); } }, 900); /* preview only */
</script>
```
