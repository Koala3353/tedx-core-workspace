# Progress

Progress shows how far along something is, with a bar, a ring and a step tracker for forms that take more than one screen.

The bar fills on `spring-soft` and turns green with a tick and the word "Done" when it reaches the end. When the length of the wait is unknown, a soft spotlight sweeps across the track instead, the same light that moves across the skeleton. The ring draws its arc while the percentage rolls digit by digit, and the step tracker marks each finished step with a drawn tick and fills the line to the next one.

**What you provide:** a `.tx-prog` with a `.tx-prog__head`, a `[data-prog-val]` value and a `.tx-prog__track[role="progressbar"]` holding `.tx-prog__bar`, or a `.tx-ring` with its SVG and `.tx-ring__digits`. Call `TEDxStage.progress(el).set(0.64)`, and pass `null` for the spotlight sweep. For forms, build an `<ol>` of `.tx-steps__item` blocks under a `.tx-steps__cap` caption and call `TEDxStage.steps(el).go(index)`, which also gives you `.next()` and `.back()`.

**Rules**
- Always label the bar with what is happening, such as "Uploading your photo", and show the number beside it.
- Use the sweep only when you cannot measure progress, and switch to a number as soon as you can.
- The caption reads "Step 2 of 4: Ticket type", so the position never relies on the dots alone. On phones, only the current step keeps its label.
- Progress fills use `inverse`, and completion uses `ok`, so the one red element on the screen stays free for the main action.
- Keep forms to four steps or fewer, and let people go back without losing what they typed.

**Reduced motion:** values land without sliding, the sweep becomes a still, dim bar, and ticks appear without drawing.

_Intentional addition: the portal has no progress bar, ring or step tracker, so we designed these for the public site._

## Working markup

```html
<style>.demo-split { display: flex; flex-wrap: wrap; gap: 20px; align-items: center; } .demo-split > .tx-prog { flex: 1 1 220px; } .demo-col { display: grid; gap: 18px; max-width: 520px; }
</style>
<div class="tx-frame demo-col">
  <div class="tx-prog" id="up">
    <div class="tx-prog__head"><span id="upl">Uploading your photo</span><span class="tx-prog__val" data-prog-val>0%</span></div>
    <div class="tx-prog__track" role="progressbar" aria-labelledby="upl"><div class="tx-prog__bar"></div></div>
  </div>
  <div class="tx-prog" id="busy" data-value="indeterminate">
    <div class="tx-prog__head"><span id="bsl">Checking availability</span><span class="tx-prog__val" data-prog-val></span></div>
    <div class="tx-prog__track" role="progressbar" aria-labelledby="bsl"><div class="tx-prog__bar"></div></div>
  </div>
  <div class="demo-split">
    <div class="tx-ring" id="ring" role="progressbar" aria-label="Volunteer shifts filled">
      <svg viewBox="0 0 48 48" aria-hidden="true"><circle class="tx-ring__track" cx="24" cy="24" r="20"/><circle class="tx-ring__arc" cx="24" cy="24" r="20" pathLength="100"/></svg>
      <span class="tx-ring__num" aria-hidden="true"><span class="tx-ring__digits"></span><small>%</small></span>
    </div>
    <div style="display:grid;gap:10px;flex:1 1 200px">
      <p class="tx-cap">Volunteer shifts filled so far</p>
      <div class="tx-row"><button class="tx-btn tx-btn--secondary" type="button" id="go">Upload a photo</button><button class="tx-btn tx-btn--quiet" type="button" id="rf">Refresh the count</button></div>
    </div>
  </div>
  <div class="tx-steps" id="st">
    <p class="tx-steps__cap" aria-live="polite"></p>
    <ol class="tx-steps__list">
      <li class="tx-steps__item"><span class="tx-steps__dot"><span class="tx-steps__n">1</span></span><span class="tx-steps__lab">Your details</span></li>
      <li class="tx-steps__item" aria-current="step"><span class="tx-steps__dot"><span class="tx-steps__n">2</span></span><span class="tx-steps__lab">Ticket type</span></li>
      <li class="tx-steps__item"><span class="tx-steps__dot"><span class="tx-steps__n">3</span></span><span class="tx-steps__lab">Volunteer shift</span></li>
      <li class="tx-steps__item"><span class="tx-steps__dot"><span class="tx-steps__n">4</span></span><span class="tx-steps__lab">Confirm</span></li>
    </ol>
    <div class="tx-row" style="justify-content:space-between">
      <button class="tx-btn tx-btn--quiet" type="button" id="back">Go back</button>
      <button class="tx-btn tx-btn--primary" type="button" id="next"></button>
    </div>
  </div>
</div>
<script>
var S = window.TEDxStage;
var up = S.progress('#up'), busy = S.progress('#busy', { busyText: 'Looking it up' }), ring = S.progress('#ring'), st = S.steps('#st');
up.set(0); ring.set(0);
setTimeout(function () { ring.set(0.68); }, 300);
var timer = null;
document.getElementById('go').onclick = function () {
  clearInterval(timer); var v = 0; up.set(0);
  timer = setInterval(function () { v = Math.min(1, v + 0.06 + Math.random() * 0.14); up.set(v); if (v >= 1) clearInterval(timer); }, 380);
};
var counts = [0.68, 0.74, 0.81, 0.93, 1];
var ci = 0;
document.getElementById('rf').onclick = function () { ci = (ci + 1) % counts.length; ring.set(counts[ci]); };
var labels = ['Continue to ticket type', 'Continue to shift', 'Review details', 'Reserve a seat', 'Start again'];
var next = document.getElementById('next'), back = document.getElementById('back');
function paint() { var i = st.index(); next.textContent = labels[i]; back.disabled = i === 0 || i >= 4; }
next.onclick = function () { if (st.index() >= 4) st.go(0); else st.next(); paint(); };
back.onclick = function () { st.back(); paint(); };
paint();
setTimeout(function () { busy.set(null); }, 0);
</script>
```
