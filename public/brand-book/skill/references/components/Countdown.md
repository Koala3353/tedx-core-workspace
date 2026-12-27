# Countdown

The countdown comes in three forms that all state the same fact. The **running** form (`.tx-roll`) sets days, hours, minutes and seconds in four equal columns with fine rules between them. Each digit is a 0 to 9 column that rolls to its value in 460ms. The **single figure** (`.tx-count`) states only the days, in Inter 700 up to 72px. The **line** (`.tx-chip`) is one short sentence with a red dot, for a header.

**What you provide:** the target time, which is doors open (`2027-04-17T13:00:00+08:00`), and elements marked `data-d`, `data-h`, `data-m` and `data-s`. Then call `TEDxStage.countdown(el, iso)`.

**Rules**
- Always count in Manila time, whatever the visitor's time zone.
- Write "1 day to go", "117 days to go" and "Event day", but never "0 days".
- The ticking version stops updating while the tab is hidden and has `role="timer"`, so screen readers get the value rather than every tick.

**During and after the event:** a countdown that has reached zero has nothing left to say. Place it in a `.tx-phase` with three blocks, `data-phase="before"`, `"during"` and `"after"`, and call `TEDxStage.eventPhase(el, { opens, ends })`. The block changes by itself when the doors open and again when the event ends. On the day, lead with where to go. Afterwards, thank the audience and say where the talks will appear, and give a date only once it is confirmed.

**Reduced motion:** the digits change in place without rolling.

**Rounding:** every figure is rounded down to whole units. For a "days to go" label, use `TEDxStage.timeLeft(iso).d`, so that it always agrees with the running countdown.

## Working markup

```html
<div class="tx-frame" style="grid-template-columns:minmax(0,1fr);justify-content:stretch;gap:40px;max-width:720px;width:100%;box-sizing:border-box">
  <div id="cd" style="width:100%">
    <div class="tx-roll" role="timer" aria-label="Time until the event">
      <div class="tx-roll__unit"><span class="tx-roll__num" data-d></span><span class="tx-roll__lab">days</span></div>
      <div class="tx-roll__unit"><span class="tx-roll__num" data-h></span><span class="tx-roll__lab">hours</span></div>
      <div class="tx-roll__unit"><span class="tx-roll__num" data-m></span><span class="tx-roll__lab">minutes</span></div>
      <div class="tx-roll__unit"><span class="tx-roll__num" data-s></span><span class="tx-roll__lab">seconds</span></div>
    </div>
    <p class="tx-roll__lab" style="margin:24px 0 0;padding-top:16px;border-top:1px solid var(--line)">Doors open at 1:00 PM on Saturday, 17 April 2027, Manila time.</p>
  </div>
  <div class="tx-row" style="gap:24px 48px;justify-self:start"><div class="tx-count"><span class="tx-count__n" id="hero">0</span><span class="tx-count__cap">days until 17 April 2027</span></div><span class="tx-chip"><span class="tx-chip__dot"></span><span id="chip"></span></span></div>
  <section class="tx-phase" id="phase" aria-label="What the countdown becomes" style="padding-top:32px;border-top:1px solid var(--line)">
    <div data-phase="before"><h3 class="tx-phase__title">Doors open at 1:00 PM</h3><p class="tx-phase__text">Before the event, the countdown stands here.</p></div>
    <div data-phase="during"><h3 class="tx-phase__title">The event is on now</h3><p class="tx-phase__text">Registration is at the Leong Hall lobby. The programme shows what is on stage.</p></div>
    <div data-phase="after"><h3 class="tx-phase__title">Thank you for coming</h3><p class="tx-phase__text">The talks will appear on TED's TEDx channel on YouTube. The date is to be confirmed.</p></div>
    <div class="tx-filter" role="group" aria-label="Choose a moment to preview"><button type="button" data-p="before">Before</button><button type="button" data-p="during">On the day</button><button type="button" data-p="after">Afterwards</button></div>
  </section>
</div>
<script>
var S = window.TEDxStage, d = S.timeLeft('2027-04-17T13:00:00+08:00').d;
document.getElementById('chip').textContent = d === 0 ? 'Event day' : d + (d === 1 ? ' day' : ' days') + ' to go';
document.getElementById('hero').textContent = d;
S.countdown('#cd', '2027-04-17T13:00:00+08:00');
/* Changes by itself at each time. preview() is only for looking at the other messages. */
var phase = S.eventPhase('#phase', { opens: '2027-04-17T13:00:00+08:00', ends: '2027-04-17T18:00:00+08:00' }), moments = document.querySelectorAll('[data-p]');
function look(p) { phase.preview(p); moments.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.p === p)); }); }
moments.forEach(function (b) { b.onclick = function () { look(b.dataset.p); }; }); look('during');
</script>
```
