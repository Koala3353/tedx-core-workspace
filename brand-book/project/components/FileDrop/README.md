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
