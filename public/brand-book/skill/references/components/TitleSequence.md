# TitleSequence

The title sequence is the opener for the first visit to the home page. Two black bars part on an empty stage, the light comes up with one flicker and goes out, and the logo then comes into focus on plain black. A single band of light crosses the logo, and everything rests.

**What you provide:** a container with a height, which the sequence fills, and optionally a `mode`. Call `TEDxStage.boot(el, { mode: 'full' | 'short' })`.

**Beats (full):** the bars part over 760ms on `ease-shutter`, starting at 100ms. The light strikes at 160ms and is out by 1130ms. The logo comes into focus from 940ms to 1700ms while a wipe uncovers it, and one band of light crosses it at 1600ms. Nothing loops afterwards. The stage and the logo are never shown together, because TED permits the logo only on solid black or white.

**When**
- Play `full` on the first visit only. Store a flag (`localStorage['tedx-intro-seen']`) and play `short` after that, which skips the bars and uses a 520ms focus.
- Never play it on every route change, and never block content for longer than 1.7s. Fade the whole stage out over 420ms (`cubic-bezier(0.4,0,0.2,1)`) while the mark scales to 1.06.
- Pause on `visibilitychange`, and wait for the logo to decode before starting, so it never plays on a blank image.

**Reduced motion:** the logo fades in on black, with no bars, stage or band of light.

## Working markup

```html
<div style="display:grid;gap:12px;padding:16px">
  <div class="tx-row"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-mode="full">Full (1.7s)</button><button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" data-mode="short">Short (0.8s)</button></div>
  <div id="boot" style="height:240px;border-radius:var(--r-xl);overflow:hidden"></div>
</div>
<script>
var S = window.TEDxStage, host = document.getElementById('boot');
function run(mode) { host.className = ''; S.boot(host, { mode: mode }); }
run('full');
document.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { run(b.dataset.mode); }; });
</script>
```
