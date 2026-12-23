# Countdown

The countdown comes in three sizes that all state the same fact. The **chip** (`.tx-chip`) is a small label with a 6px red dot that reads "117 days to go", for headers. The **hero number** (`.tx-count`) is Inter 700 up to 72px, tabular, over a 2px red rule. In the **rolling** version (`.tx-roll`), each digit is a 0 to 9 column that rolls to its value on `spring-snappy` (460ms). On load, every digit starts at 0 and they all roll up together, and then the seconds tick.

**What you provide:** the target time, which is doors open (`2027-04-17T13:00:00+08:00`), and elements marked `data-d`, `data-h`, `data-m` and `data-s`. Then call `TEDxStage.countdown(el, iso)`.

**Rules**
- Always count in Manila time, whatever the visitor's time zone.
- Write "1 day to go", "117 days to go" and "Event day", but never "0 days".
- The ticking version stops updating while the tab is hidden and has `role="timer"`, so screen readers get the value rather than every tick.

**Reduced motion:** the digits change in place without rolling.

**Rounding:** every figure is rounded down to whole units. For a "days to go" label, use `TEDxStage.timeLeft(iso).d`, so that it always agrees with the running countdown.

## Working markup

```html
<div class="tx-frame">
  <div class="tx-row"><span class="tx-chip"><span class="tx-chip__dot"></span><span id="chip">117 days to go</span></span></div>
  <div class="tx-count" style="max-width:20rem"><span class="tx-count__n" id="hero">117</span><span class="tx-count__cap">days until 17 April 2027</span></div>
  <div class="tx-stage" style="border-radius:var(--r-xl);padding:24px;display:grid;gap:8px" id="cd">
    <div class="tx-roll" role="timer" aria-label="Time until the event">
      <div class="tx-roll__unit"><span class="tx-roll__num tx-roll__num--big" data-d></span><span class="tx-roll__lab">days</span></div>
      <div class="tx-roll__unit"><span class="tx-roll__num tx-roll__num--sm" data-h></span><span class="tx-roll__lab">hours</span></div>
      <div class="tx-roll__unit"><span class="tx-roll__num tx-roll__num--sm" data-m></span><span class="tx-roll__lab">min</span></div>
      <div class="tx-roll__unit"><span class="tx-roll__num tx-roll__num--sm" data-s></span><span class="tx-roll__lab">sec</span></div>
    </div>
    <span class="tx-roll__lab">until doors open, 1 PM Manila time</span>
  </div>
</div>
<script>
var S = window.TEDxStage, d = S.timeLeft('2027-04-17T13:00:00+08:00').d;
document.getElementById('chip').textContent = d === 0 ? 'Event day' : d + (d === 1 ? ' day' : ' days') + ' to go';
document.getElementById('hero').textContent = d;
S.stageLight('#cd', { haze: 4, breathe: true });
S.countdown('#cd', '2027-04-17T13:00:00+08:00');
</script>
```
