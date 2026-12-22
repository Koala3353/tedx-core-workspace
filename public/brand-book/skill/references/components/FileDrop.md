# FileDrop

A drop zone for uploading a photo, which lifts when a file is dragged over it and lists each file with a thumbnail and a progress bar.

The whole zone is a label for a real file input, so a click, a tap, or Enter and Space from the keyboard all open the picker. When a file is dragged over, the zone rises a few pixels and its border turns solid with a soft glow. Each accepted file appears as a row with a thumbnail, its name, its size and a progress bar that fills and then turns green with "Uploaded". A remove button sits on every row. A file of the wrong type, or one that is too large, is turned away with an amber sentence that says what to do instead.

**What you provide:** a wrapper holding a `label.tx-drop` with a file input, an icon, a title and a hint inside it, and an empty `ul.tx-files` after it. Then call `TEDxStage.fileDrop(el, { accept, maxBytes, onFiles })`, where `accept` is a list of MIME types and `onFiles(files)` receives the files that passed. The returned `add(files)` adds files from your own code.

**Rules**
- The hint names the types and the size limit in a full sentence, before anyone picks a file.
- Errors are amber and say what to do, such as "That photo is 7.8 MB, so please choose one under 5 MB."
- Replace the simulated progress with your real upload progress, and keep the bar `inverse` until it finishes.
- After a row is removed, focus moves to the next remove button, or back to the picker.
- Ask only for the files the event needs, and say who will see them.

**Reduced motion:** the zone changes colour on drag without lifting, and rows appear and leave without moving.

_Intentional addition: the portal has no file upload, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame" style="max-width:500px">
  <div id="drop" style="display:grid;gap:10px">
    <span class="tx-label" id="drop-l">Upload a photo for your speaker nomination</span>
    <label class="tx-drop">
      <input type="file" multiple aria-labelledby="drop-l" aria-describedby="drop-h">
      <span class="tx-drop__icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5M7.5 9.5L12 5l4.5 4.5"/><path d="M5 15v2.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V15"/></svg></span>
      <span class="tx-drop__t">Drop a photo here, or <u>choose one</u></span>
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
var drop = S.fileDrop('#drop', { accept: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * 1024 * 1024 });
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
