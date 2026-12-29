# Loading logo

The whole logo stays still above a row of small dots and one line of text that says what is happening. A short red run travels along the dots while the wait is unknown, and the dots fill with red from left to right when the progress is known. It matches the opening screen of the core team dashboard.

Use it wherever people wait for more than about half a second, such as the first load of the site, a section that fetches tasks, or the moment after someone submits a form. For shorter waits use a skeleton, because a logo that appears only for an instant looks like a fault.

**What you provide:** a `div` with `tx-loader` that holds the logo (`.tx-logo` with both images), and then a call to `TEDxStage.loader(el, { label, short })`. Add `tx-loader--sm` inside cards, `tx-loader--lg` on a full page, and `tx-loader--cover` to lay it over a section while that section loads.

**What it returns**
- `say('Loading the programme')` changes the line of text as the work moves on.
- `done()` fades the loader out and removes it. Call it as soon as the data arrives.
- `progress(0.4)` shows a real figure, both as red dots and in the label. Never call it with an estimate.
- `replay()` starts it again.

**Rules**
- The logo is always the complete supplied picture. It is never cropped, masked, covered, wiped on or shown in parts, and it does not move. Only the dots below it move, outside the clear space.
- It sits on solid black, or on solid white in the light theme, because TED permits no other ground.
- Always give a label that says what is loading, such as "Loading your tasks", since screen readers announce it.
- In a space narrower than 160px, or between two pages, use the **Particle loader** instead, because the logo would be too small to read.

**Reduced motion:** the dots stand still and fade gently.

## Working markup

```html
<style>
.demo-ground { position: relative; display: grid; place-items: center; min-height: 260px; border-radius: var(--r-lg); background: #000; }
[data-theme="light"] .demo-ground { background: #fff; box-shadow: inset 0 0 0 1px var(--line); }
.demo-half { flex: 1 1 260px; min-height: 180px; }
.demo-card { position: relative; flex: 1 1 100%; min-height: 150px; display: grid; place-items: center; }
.demo-card p { margin: 0; color: var(--ink-2); }
</style>
<div class="tx-frame">
  <div class="demo-ground"><div class="tx-loader tx-loader--lg" id="big"><span class="tx-logo"><img class="tx-logo__dark" src="tedx-logo-on-dark.png" width="2087" height="322" alt=""><img class="tx-logo__light" src="tedx-logo-on-light.png" width="2087" height="322" alt=""></span></div></div>
  <div class="tx-row" style="align-items:stretch">
    <div class="demo-ground demo-half"><div class="tx-loader" id="known"><span class="tx-logo"><img class="tx-logo__dark" src="tedx-logo-on-dark.png" width="2087" height="322" alt=""><img class="tx-logo__light" src="tedx-logo-on-light.png" width="2087" height="322" alt=""></span></div></div>
    <div class="demo-ground demo-half"><div class="tx-loader tx-loader--sm" id="small"><span class="tx-logo"><img class="tx-logo__dark" src="tedx-logo-on-dark.png" width="2087" height="322" alt=""><img class="tx-logo__light" src="tedx-logo-on-light.png" width="2087" height="322" alt=""></span></div></div>
  </div>
  <div class="tx-card demo-card" id="card">
    <p>Your tasks are listed here, with the nearest date first.</p>
    <div class="tx-loader tx-loader--sm tx-loader--cover" id="over"><span class="tx-logo"><img class="tx-logo__dark" src="tedx-logo-on-dark.png" width="2087" height="322" alt=""><img class="tx-logo__light" src="tedx-logo-on-light.png" width="2087" height="322" alt=""></span></div>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Play again</button>
</div>
<script>
var S = window.TEDxStage, logo = document.querySelector('#over .tx-logo').cloneNode(true), timer;
var big = S.loader('#big', { label: 'Opening the site' }), small = S.loader('#small', { label: 'Loading your tasks' });
var known = S.loader('#known', { label: 'Loading your files' }), over = S.loader('#over', { label: 'Loading your tasks', short: true });
/* The figures here are only an example. On a real page they come from the request. */
function count() { var p = 0; clearInterval(timer); known.progress(0); timer = setInterval(function () { p += 0.04; known.progress(p); if (p >= 1) clearInterval(timer); }, 140); }
function cover() { setTimeout(function () { over.done(); }, 2600); }
/* Change the words when the work really moves on. */
var lines = ['Opening the site', 'Loading the programme', 'Almost ready'], at = 0;
setInterval(function () { big.say(lines[at = (at + 1) % lines.length]); }, 2200);
count(); cover();
document.querySelector('[data-replay]').onclick = function () {
  big.replay(); small.replay(); known.replay(); count();
  if (document.querySelector('#card .tx-loader')) return;
  var d = document.createElement('div'); d.className = 'tx-loader tx-loader--sm tx-loader--cover'; d.appendChild(logo.cloneNode(true));
  document.getElementById('card').appendChild(d); over = S.loader(d, { label: 'Loading your tasks', short: true }); cover();
};
</script>
```
