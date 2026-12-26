# Countdown

The countdown comes in three forms that all state the same fact. The **running** form (`.tx-roll`) sets days, hours, minutes and seconds in four equal columns with fine rules between them. Each digit is a 0 to 9 column that rolls to its value in 460ms. The **single figure** (`.tx-count`) states only the days, in Inter 700 up to 72px. The **line** (`.tx-chip`) is one short sentence with a red dot, for a header.

**What you provide:** the target time, which is doors open (`2027-04-17T13:00:00+08:00`), and elements marked `data-d`, `data-h`, `data-m` and `data-s`. Then call `TEDxStage.countdown(el, iso)`.

**Rules**
- Always count in Manila time, whatever the visitor's time zone.
- Write "1 day to go", "117 days to go" and "Event day", but never "0 days".
- The ticking version stops updating while the tab is hidden and has `role="timer"`, so screen readers get the value rather than every tick.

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
</div>
<script>
var S = window.TEDxStage, d = S.timeLeft('2027-04-17T13:00:00+08:00').d;
document.getElementById('chip').textContent = d === 0 ? 'Event day' : d + (d === 1 ? ' day' : ' days') + ' to go';
document.getElementById('hero').textContent = d;
S.countdown('#cd', '2027-04-17T13:00:00+08:00');
</script>
```
