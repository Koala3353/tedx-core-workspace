# TitleSequence

The title sequence opens the first visit to the home page. The whole logo appears on solid black, a line of marks below it speaks one phrase from the centre outward, and the marks then settle into a quiet row.

**What you provide:** a container with a height, which the sequence fills, and optionally a `mode`. Call `TEDxStage.boot(el, { mode: 'full' | 'short' })`.

**Timing (full):** the logo fades in complete between 120ms and 640ms. The marks speak from 480ms and rest at about 2.1 seconds. Nothing loops afterwards.

**When**
- Play `full` on the first visit only. Store a flag (`localStorage['tedx-intro-seen']`) and play `short` after that, which shows the logo in 240ms and the marks at rest.
- Never play it on every change of page, and never hold content back for longer than 2 seconds. Fade the container out over 400ms when the page is ready.
- The sequence waits for the logo to load before it starts, and it pauses while the tab is hidden.

**Rules:** the logo is the complete supplied picture throughout. It is never cropped, masked, blurred, enlarged or shown in parts, and nothing else shares its ground.

**Reduced motion:** the logo and the resting marks fade in together.

## Working markup

```html
<div class="tx-frame">
  <div id="boot" style="height:280px;min-height:0;border-radius:var(--r-lg)"></div>
  <div class="tx-row"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-mode="full">Play in full</button><button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" data-mode="short">Play the short version</button></div>
</div>
<script>
var S = window.TEDxStage;
function run(mode) { S.boot('#boot', { mode: mode }); }
run('full');
document.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { run(b.dataset.mode); }; });
</script>
```
