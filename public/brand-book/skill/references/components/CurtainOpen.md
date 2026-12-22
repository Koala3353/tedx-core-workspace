# CurtainOpen

The curtain opens a wide picture from the centre outward as it is scrolled into view. It begins at about half its width with rounded corners, and it reaches full width, with square corners, at the centre of the screen. The picture itself settles from 1.1 to its true scale.

**What you provide:** a `.tx-curtain` with a title in `.tx-curtain__head`, a `figure` holding the picture in `.tx-curtain__photo`, and a `figcaption`. Then call `TEDxStage.curtainOpen(el)`. Give the section the full width of the page, and supply a photograph at least 2000px wide.

**Rules**
- The title is placed above the picture and never on it, because TED does not permit text on photographs. The caption credits the photographer.
- Use our own event or venue photographs, never images from TED conferences. The drawing in the example is only a placeholder.
- Use it once on a page, since a second curtain weakens the first.

**Reduced motion:** the picture is shown at full width from the start. The same applies when scripts are unavailable.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<style>
  .demo { height: 400px; overflow-y: auto; border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--app-bg); }
  .demo:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
  .tx-curtain { padding: 150px 0 12px; }
</style>
<div class="tx-frame" style="max-width:660px">
  <div class="demo" id="box" tabindex="0" role="region" aria-label="Scrolling example">
    <section class="tx-curtain" id="cu">
      <div class="tx-curtain__head"><h2 class="h1" style="margin:0">The stage at Leong Hall</h2><p class="lead" style="margin:12px 0 0;color:var(--ink-2)">The curtain opens as the reader scrolls, and the picture reaches full width at the centre of the screen.</p></div>
      <figure><div class="tx-curtain__photo"><svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Placeholder drawing of a lit stage in front of rows of seats"><defs><linearGradient id="bm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4e8" stop-opacity=".75"/><stop offset="1" stop-color="#fff4e8" stop-opacity=".06"/></linearGradient><linearGradient id="wl" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1817"/><stop offset="1" stop-color="#3a302c"/></linearGradient></defs><rect width="1600" height="900" fill="url(#wl)"/><path d="M0 0h260c-20 220-60 420-150 620H0zM1600 0h-260c20 220 60 420 150 620h110z" fill="#4a1a20"/><path d="M80 0c0 230-20 420-60 620M170 0c-6 230-40 420-90 620M1520 0c0 230 20 420 60 620M1430 0c6 230 40 420 90 620" stroke="#2c0f13" stroke-width="10" fill="none"/><path d="M760 0h80l230 640H530z" fill="url(#bm)"/><path d="M110 620h1380l110 110H0z" fill="#574338"/><ellipse cx="800" cy="668" rx="270" ry="34" fill="#a3202f"/><circle cx="800" cy="478" r="26" fill="#171312"/><path d="M764 650l10-116q26-22 52 0l10 116z" fill="#171312"/><g fill="#0f0d0d"><rect x="-10" y="760" width="88" height="120" rx="26"/><rect x="94" y="760" width="88" height="120" rx="26"/><rect x="198" y="760" width="88" height="120" rx="26"/><rect x="302" y="760" width="88" height="120" rx="26"/><rect x="406" y="760" width="88" height="120" rx="26"/><rect x="510" y="760" width="88" height="120" rx="26"/><rect x="614" y="760" width="88" height="120" rx="26"/><rect x="718" y="760" width="88" height="120" rx="26"/><rect x="822" y="760" width="88" height="120" rx="26"/><rect x="926" y="760" width="88" height="120" rx="26"/><rect x="1030" y="760" width="88" height="120" rx="26"/><rect x="1134" y="760" width="88" height="120" rx="26"/><rect x="1238" y="760" width="88" height="120" rx="26"/><rect x="1342" y="760" width="88" height="120" rx="26"/><rect x="1446" y="760" width="88" height="120" rx="26"/><rect x="1550" y="760" width="88" height="120" rx="26"/><rect x="-62" y="838" width="88" height="120" rx="26"/><rect x="42" y="838" width="88" height="120" rx="26"/><rect x="146" y="838" width="88" height="120" rx="26"/><rect x="250" y="838" width="88" height="120" rx="26"/><rect x="354" y="838" width="88" height="120" rx="26"/><rect x="458" y="838" width="88" height="120" rx="26"/><rect x="562" y="838" width="88" height="120" rx="26"/><rect x="666" y="838" width="88" height="120" rx="26"/><rect x="770" y="838" width="88" height="120" rx="26"/><rect x="874" y="838" width="88" height="120" rx="26"/><rect x="978" y="838" width="88" height="120" rx="26"/><rect x="1082" y="838" width="88" height="120" rx="26"/><rect x="1186" y="838" width="88" height="120" rx="26"/><rect x="1290" y="838" width="88" height="120" rx="26"/><rect x="1394" y="838" width="88" height="120" rx="26"/><rect x="1498" y="838" width="88" height="120" rx="26"/><rect x="1602" y="838" width="88" height="120" rx="26"/></g></svg></div><figcaption>A caption and the photographer's credit belong here. Photograph: [Name]</figcaption></figure>
    </section>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Play the scroll</button>
</div>
<script>
var S = window.TEDxStage;
S.curtainOpen('#cu');
/* demo only: scrolls the box so the effect can be seen without a wheel */
var box = document.getElementById('box');
document.querySelector('[data-replay]').onclick = function () {
  var from = performance.now(), end = box.scrollHeight - box.clientHeight;
  if (S.reduced()) { box.scrollTop = end; return; }
  (function go(now) { var p = Math.min(1, (now - from) / 2600); box.scrollTop = end * (p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p)); if (p < 1) requestAnimationFrame(go); })(from);
};
box.scrollTop = 150;
</script>
```
