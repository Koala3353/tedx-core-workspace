# FileDrop

A drop zone for uploading a photo, which lifts when a file is dragged over it and lists each file with its state.

The whole zone is a label for a real file input, so a click, a tap, or Enter and Space from the keyboard all open the picker. When a file is dragged over, the zone rises a few pixels and its border turns solid with a soft glow. Each accepted file appears as a row with a thumbnail, its name and its size. A remove button sits on every row. A file of the wrong type, or one that is too large, is turned away with an amber sentence that says what to do instead.

**What you provide:** a wrapper holding a `label.tx-drop` with a file input, an icon, a title and a hint inside it, and an empty `ul.tx-files` after it. Then call `TEDxStage.fileDrop(el, options)`. There are two ways to use it:
- **With the form:** leave `upload` out. Files show "Selected" and stay in the native input, so a normal submit sends them.
- **Straight away:** pass `upload(file, { progress, signal })`, which sends the file to your own server and returns a promise. Call `progress(0.4)` as it moves, stop the request when `signal` aborts, and resolve with the file's id. The id is then submitted under `name`. The row says "Uploaded" only after your promise resolves, and a rejected promise shows "Not uploaded" with a "Try again" button.

Other options are `accept` (types or extensions), `maxBytes`, `maxFiles`, `required`, `onFiles`, `onError` and `text`, which replaces any built-in wording.

**Rules**
- The hint names the types and the size limit in a full sentence, before anyone picks a file.
- Errors are amber and say what to do, such as "This file is 7.8 MB, so please choose one that is no larger than 5 MB."
- This component never uploads anything by itself. Your server must check the type and the size again, because a browser check can be bypassed.
- After a row is removed, focus moves to the next remove button, or back to the picker.
- Ask only for the files the event needs, and say who will see them.

**Keyboard:** Tab reaches the drop zone, and Enter or Space opens the file picker. Each file then has its own Remove button, and "Try again" appears when an upload fails.

**Reduced motion:** the zone changes colour on drag without lifting, and rows appear and leave without moving.

_Intentional addition: the portal has no file upload, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame" style="max-width:500px">
  <div id="drop" style="display:grid;gap:10px">
    <span class="tx-label" id="drop-l">Portrait photograph</span>
    <label class="tx-drop">
      <input type="file" multiple aria-labelledby="drop-l" aria-describedby="drop-h">
      <span class="tx-drop__icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5M7.5 9.5L12 5l4.5 4.5"/><path d="M5 15v2.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V15"/></svg></span>
      <span class="tx-drop__t">Drop a photograph here, or <u>choose one</u></span>
      <span class="tx-drop__s" id="drop-h">JPG, PNG and WebP images up to 5 MB are accepted, and a clear portrait is preferred.</span>
    </label>
    <ul class="tx-files"></ul>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="demo-ok">Try a sample photo</button>
    <button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="demo-bad">Try a PDF</button>
    <button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="demo-big">Try a large photo</button>
  </div>
</div>
<script>
var S = window.TEDxStage;
/* This preview pretends to upload, so nothing leaves the page. The first try of every third file fails,
   which shows the "Try again" button. In your own page, send the file to your server here instead. */
var tries = 0;
function pretend(file, o) {
  var fail = ++tries % 3 === 0;
  return new Promise(function (resolve, reject) {
    var v = 0, t = setInterval(function () { v += 0.08; o.progress(v); if (fail && v > 0.6) { clearInterval(t); reject(new Error('Sample failure')); } else if (v >= 1) { clearInterval(t); resolve('sample-' + tries); } }, 90);
    o.signal.addEventListener('abort', function () { clearInterval(t); });
  });
}
var drop = S.fileDrop('#drop', { name: 'photo', accept: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * 1024 * 1024, upload: pretend });
function sample(name, type, bytes, cb) {
  if (type.indexOf('image/') !== 0) return cb(new File([new Uint8Array(bytes)], name, { type: type }));
  var c = document.createElement('canvas'); c.width = c.height = 88; var x = c.getContext('2d');
  var g = x.createRadialGradient(44, 20, 4, 44, 44, 70); g.addColorStop(0, '#fff4e8'); g.addColorStop(0.5, '#6b5a52'); g.addColorStop(1, '#111'); x.fillStyle = g; x.fillRect(0, 0, 88, 88);
  x.fillStyle = '#2a2a2f'; x.beginPath(); x.arc(44, 38, 14, 0, 7); x.fill(); x.fillRect(22, 58, 44, 30);
  c.toBlob(function (b) { var pad = new Uint8Array(Math.max(0, bytes - b.size)); cb(new File([b, pad], name, { type: type })); }, type);
}
document.getElementById('demo-ok').onclick = function () { sample('maria-santos-headshot.png', 'image/png', 1400000, function (f) { drop.add([f]); }); };
document.getElementById('demo-bad').onclick = function () { sample('nomination-letter.pdf', 'application/pdf', 220000, function (f) { drop.add([f]); }); };
document.getElementById('demo-big').onclick = function () { sample('stage-photo-raw.png', 'image/png', 7800000, function (f) { drop.add([f]); }); };
</script>
```
