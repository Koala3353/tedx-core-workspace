# TitleSequence

The title sequence is the opener the portal plays while it loads, and the public site should play it on the first visit to the home page. It reads as a stage at curtain-up. Letterbox bars part like a shutter, a spotlight strikes from above with one flicker and a warm floor pool grows. The logo then comes into focus from a blur while a soft mask wipes it on left to right, and finally a red bloom breathes behind the x as a glint crosses the logo every 4.8 seconds.

**What you provide:** a container with a height, which the sequence fills, and optionally a `mode`. Call `TEDxStage.boot(el, { mode: 'full' | 'short' })`.

**Beats (full):** first, the bars part over 1000ms on `ease-shutter`, starting at 250ms. The beam strikes at 400ms and lasts 1100ms, and the pool of light follows at 550ms over 1200ms. At the same moment, the logo comes into focus over 1000ms while its wipe runs 950ms, and the bloom starts at 770ms and lasts 900ms. After that, three loops keep the stage alive: breathe (5.2s), push (9s, scale 1.03) and glint (4.8s).

**When**
- Play `full` on the first visit only. Store a flag (`localStorage['tedx-intro-seen']`) and play `short` after that, which skips the bars and uses a 520ms focus.
- Never play it on every route change, and never block content for longer than 1.7s. Fade the whole stage out over 420ms (`cubic-bezier(0.4,0,0.2,1)`) while the mark scales to 1.06.
- Pause on `visibilitychange`, and wait for the logo to decode before starting, so it never plays on a blank image.

**Reduced motion:** a still frame fades up, and only the beam breathes. There are no bars, wipe, push or glint.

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
