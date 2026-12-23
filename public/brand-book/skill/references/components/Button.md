# Button

The button has softly rounded 12px corners (`r-control`) and is set in Inter 600 at 16px, with no glow or coloured shadow. The red primary marks the one thing on the page you want people to do.

**What you provide:** a `<button>` or `<a>` with `tx-btn` plus one variant: `--primary`, `--secondary`, `--quiet` or `--inverse`. The sizes are `--sm` (36px), the default (48px, though 44px on laptops is fine) and `--lg` (56px, for the hero only), and `--block` makes it full width on phones.

**Rules**
- **Exactly one red button per view.** A second action is `--secondary` or `--quiet`, and on the stage the secondary is `--inverse`.
- Labels are in sentence case, start with a verb and run two to four words, such as "Register to attend", "Reserve a seat" or "View the programme". Never use "Click here", "Submit" or exclamation marks.
- A press scales to 0.97 in 110ms and springs back on `spring-snappy`. Hover only changes colour, and only on a mouse.
- For anything that talks to a server, use `TEDxStage.morph(button, promise, { doneLabel })`. The button collapses to a circle with a spinner, then springs out green with a drawn tick and the done label, holds 1.4s and returns. A failure nudges it side to side (240ms) and leaves it as it was, so put the error text beside it.
- A disabled button is 42% opacity with no shadow, though explaining why is better than disabling.
- The focus ring is 2px `focus` with a 3px offset.

**Keyboard:** Tab reaches each button, and Enter or Space presses it. A busy button keeps the focus and ignores further presses until the work ends.

## Working markup

```html
<div class="tx-frame">
  <div class="tx-row">
    <button class="tx-btn tx-btn--primary" type="button">Register to attend</button>
    <button class="tx-btn tx-btn--secondary" type="button">View the programme</button>
    <button class="tx-btn tx-btn--quiet" type="button">Not now</button>
    <button class="tx-btn tx-btn--inverse" type="button">Watch the talks</button>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--primary tx-btn--lg" type="button" id="m1">Reserve a seat</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="m2">Try a failure</button>
    <button class="tx-btn tx-btn--primary tx-btn--sm" type="button">Small</button>
    <button class="tx-btn tx-btn--primary" type="button" disabled>Sold out</button>
  </div>
  <p class="tx-cap">Press and hold any button to feel the spring. Tap "Reserve a seat" for the morph.</p>
</div>
<script>
var S = window.TEDxStage;
document.getElementById('m1').onclick = function () { S.morph(this, new Promise(function (r) { setTimeout(r, 1300); }), { doneLabel: 'Seat reserved' }); };
document.getElementById('m2').onclick = function () { S.morph(this, new Promise(function (r, j) { setTimeout(j, 900); })).catch(function () {}); };
</script>
```
