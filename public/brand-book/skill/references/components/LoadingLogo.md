# Loading logo

The loading logo is the same loader the Core Workspace shows while a page gets its data: the lockup comes into focus behind a soft wipe, a red glow warms behind the x, and then a band of light passes over the artwork every few seconds until the content is ready.

Use it wherever people wait for more than about half a second, such as the first load of the site, a section that fetches speakers, or the moment after someone submits the sign-up form. For waits that are shorter than that, use a skeleton instead, because a logo that flashes for a moment feels like a glitch.

**What you provide:** a `div` with `tx-loader` that holds the lockup (`.tx-logo` with both images), then call `TEDxStage.loader(el, { label, short })`. It returns `replay()` and `done()`, and `done()` crossfades the loader out while the lockup eases toward the viewer, then removes it. Add `tx-loader--sm` inside cards, `tx-loader--lg` on a full stage, and `tx-loader--cover` to lay it over a section while that section loads.

**Rules**
- Use the supplied artwork only, because the loader animates the logo as it is and never redraws or recolours it.
- Play the full version on the first load and `short: true` after that, so people who come back are not held up.
- Always give a label that says what is loading, such as "Loading speakers", since screen readers announce it.
- Never hold content back to finish the animation. Call `done()` as soon as the data arrives, and the crossfade takes care of the rest.
- On a stage, it sits on `--stage-black`; in a card or section, it sits on solid black, or on solid white in the light theme, because TED permits the logo on no other ground.

**Reduced motion:** the lockup and label simply fade in, and nothing sweeps, glows or loops.

## Working markup

```html
<style>
.demo-stage { position: relative; min-height: 240px; border-radius: var(--r-lg); display: grid; place-items: center; overflow: hidden; }
.demo-card { position: relative; min-height: 150px; display: grid; place-items: center; }
.demo-card { background: #000; } [data-theme="light"] .demo-card { background: #fff; }
.demo-card p { margin: 0; color: var(--ink-2); }
</style>
<div class="tx-frame">
  <div class="tx-stage demo-stage">
    <div class="tx-loader tx-loader--lg" id="l1"><span class="tx-logo"><img class="tx-logo__dark" src="tedx-logo-on-dark.png" width="2087" height="322" alt=""><img class="tx-logo__light" src="tedx-logo-on-light.png" width="2087" height="322" alt=""></span></div>
  </div>
  <div class="tx-row" style="align-items:stretch">
    <div class="tx-card demo-card" style="flex:2 1 280px"><div class="tx-loader" id="l3"><span class="tx-logo"><img class="tx-logo__dark" src="tedx-logo-on-dark.png" width="2087" height="322" alt=""><img class="tx-logo__light" src="tedx-logo-on-light.png" width="2087" height="322" alt=""></span></div></div>
    <div class="tx-card demo-card" style="flex:1 1 200px"><div class="tx-loader tx-loader--sm" id="l4"><span class="tx-logo"><img class="tx-logo__dark" src="tedx-logo-on-dark.png" width="2087" height="322" alt=""><img class="tx-logo__light" src="tedx-logo-on-light.png" width="2087" height="322" alt=""></span></div></div>
  </div>
  <div class="tx-row" style="align-items:stretch">
    <div class="tx-card demo-card" style="flex:1 1 260px" id="card">
      <p>The eight confirmed speakers are listed below, together with their talks.</p>
      <div class="tx-loader tx-loader--sm tx-loader--cover" id="l2"><span class="tx-logo"><img class="tx-logo__dark" src="tedx-logo-on-dark.png" width="2087" height="322" alt=""><img class="tx-logo__light" src="tedx-logo-on-light.png" width="2087" height="322" alt=""></span></div>
    </div>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="replay">Replay</button>
    <button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="reload">Load the section again</button>
  </div>
</div>
<script>
var S = window.TEDxStage, big = S.loader('#l1', { label: 'Loading the programme' });
var card = document.getElementById('card'), small;
function section() { small = S.loader(card.querySelector('.tx-loader'), { label: 'Loading speakers', short: true }); setTimeout(function () { small.done(); }, 2600); }
section();
var mid = S.loader('#l3', { label: 'Standard size' }), sm = S.loader('#l4', { label: 'Small size' });
document.getElementById('replay').onclick = function () { big.replay(); mid.replay(); sm.replay(); };
document.getElementById('reload').onclick = function () {
  if (card.querySelector('.tx-loader')) return;
  var d = document.createElement('div'); d.className = 'tx-loader tx-loader--sm tx-loader--cover';
  d.innerHTML = document.querySelector('#l1 .tx-logo').outerHTML; card.appendChild(d); section();
};
</script>
```
