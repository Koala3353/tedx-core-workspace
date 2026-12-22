# StageLight

The stage light is the standard background of every principal moment: a black stage, one warm tungsten beam from above, drifting haze motes, a pool of light on the floor and the red carpet glow at the foot. It is the visual idea behind the whole brand, which is a single speaker, lit, with the audience in the dark.

**What you provide:** a positioned container with the `tx-stage` class and a height. Call `TEDxStage.stageLight(el, { haze, swing, rig, dim, pool, breathe, follow })`. Content sits on top, while the light sits at `z-index: -1` and is `aria-hidden`.

**Variations**
- **Steady** (default): use it for the public-site hero, sign-up and ticket pages.
- **Breathe**: the beam widens and brightens over 7s, which suits pages people sit on, such as a live-stream page or the countdown.
- **Swing + rig**: the lamp hangs from a rig and searches side to side over 6.5s while the pool follows. Use it only for "not found".
- **Dim**: the lamp flickers on a stepped curve and settles at 55%. Use it only for errors and offline.
- **Follow** (new): the beam, pool and carpet ease toward the pointer over 900ms. Use it on one hero per site at most, and only on laptops.

**Rules**
- The light always sits on `stage-black`, in both themes. Text on the stage uses `.tx-stage`'s own white ink.
- Use one stage light per viewport, and never put one under body copy longer than three lines.
- The light pauses itself when it is off screen.

**Reduced motion:** the beam and pool stand still and the haze is hidden.

## Working markup

```html
<div style="display:grid;gap:10px;padding:16px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="steady" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Steady: hero and sign-up ground</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="breathe" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Breathe: 7s, for long-lived pages</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="swing" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Swing with rig: searching (404)</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="dim" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Dim: a failing lamp (errors)</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px;grid-column:1/-1"><div class="tx-stage" data-v="follow" style="height:190px;border-radius:var(--r-lg);display:grid;place-items:center;cursor:crosshair"><p style="margin:0;font-family:var(--font-display);font-weight: 600;color:var(--ink-2)">Move the pointer across</p></div><figcaption class="tx-cap">Follow: the beam tracks the pointer on a spring (new)</figcaption></figure>
</div>
<script>
var S = window.TEDxStage;
document.querySelectorAll('[data-v]').forEach(function (el) {
  var v = el.dataset.v;
  S.stageLight(el, { haze: 6, breathe: v === 'breathe', swing: v === 'swing', rig: v === 'swing', dim: v === 'dim', pool: v !== 'dim', follow: v === 'follow' });
});
</script>
```
