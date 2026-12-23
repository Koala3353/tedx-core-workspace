# TimePicker

The time picker comes in two forms: a grid of time slots for choosing a shift, and a compact time field you can type into or pick from a list.

In the slot grid, each time is a bordered cell, and the selected one is marked by an `inverse` fill that slides between choices on `spring-snappy`. A full slot stays in place but is struck through, with an amber "Full" tag, so people can see the shift exists and is taken. In the time field, the hour, minute and AM or PM are separate segments: you can type "930p" straight through, or move with the arrow keys. The clock button opens a list in 15-minute steps that scrolls the chosen time into the middle when it opens.

**What you provide:** for slots, a `role="radiogroup"` of `.tx-pk-slot` buttons with `role="radio"` and `data-value`, then `TEDxStage.timeSlots(el, { onChange })`. For the field, an empty `div` with `aria-labelledby`, then `TEDxStage.timeField(el, { step, onChange })`, where `onChange(minutes, label)` gets minutes after midnight and a label such as "1:15 PM".

**Rules**
- Always show "Manila time (UTC+8)" in the helper text, because guests and speakers may join from abroad.
- Write times as "2:00 PM", with the minutes, a space and capital AM or PM.
- Never hide a full slot, because a missing time makes people think the schedule is wrong. Disable it and say "Full".
- The slots are a radio group, so arrow keys move and choose at once. The segments are `spinbutton`s, so Up and Down change the value, Left and Right move between them, and A or P sets the half of the day.

**In a form:** pass `name` and the answer is submitted with the form. Pass `required`, `disabled`, `emptyMessage` or `validate(value)` as well when you need them. A form reset restores the first value, and the helper returns `value`, `set()`, `reset()`, `disable()`, `validate()` and `destroy()`. A time is sent as `14:30`.

**Keyboard:** the arrow keys move between slots. In the time field, type the digits or use the up and down arrow keys, press A or P for AM or PM, and press Enter on the clock button for the list.

**Reduced motion:** the selection marker jumps instead of sliding, and the digits change without rising.

_Intentional addition: the portal has no time picker, so we designed this for the public site._

## Working markup

```html
<style>
  .demo { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 28px 40px; align-items: start; }
  .said { margin: 2px 0 0; font-size: 14px; color: var(--ink-2); min-height: 1.5em; }
  .said b { font-family: var(--font-display); font-weight: 600; color: var(--ink); }
</style>
<div class="tx-frame">
  <div class="demo">
    <div class="tx-field">
      <span class="tx-label" id="ls">Your volunteer shift on 17 April</span>
      <div id="slots" role="radiogroup" aria-labelledby="ls" aria-describedby="hs">
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="08:00"><span class="tx-pk-slot__t">8:00 AM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="true" data-value="09:00"><span class="tx-pk-slot__t">9:00 AM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="10:00"><span class="tx-pk-slot__t">10:00 AM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" aria-disabled="true" data-value="11:00"><span class="tx-pk-slot__t">11:00 AM</span><span class="tx-pk-slot__tag">Full</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="12:00"><span class="tx-pk-slot__t">12:00 PM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="13:00"><span class="tx-pk-slot__t">1:00 PM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="14:00"><span class="tx-pk-slot__t">2:00 PM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="15:00"><span class="tx-pk-slot__t">3:00 PM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="16:00"><span class="tx-pk-slot__t">4:00 PM</span></button>
      </div>
      <p class="tx-hint" id="hs">All shifts are in Manila time (UTC+8), and each one runs for two hours.</p>
      <p class="said" id="so" aria-live="polite"></p>
    </div>
    <div class="tx-field">
      <span class="tx-label" id="lt">Arrival time</span>
      <div id="tf" aria-labelledby="lt" aria-describedby="ht"></div>
      <p class="tx-hint" id="ht">Type a time or choose one from the list, and keep it in Manila time (UTC+8).</p>
      <p class="said" id="to" aria-live="polite"></p>
    </div>
  </div>
</div>
<script>
var S = window.TEDxStage;
function end(v) { var h = +v.slice(0, 2) + 2; return ((h % 12) || 12) + ':00 ' + (h >= 12 ? 'PM' : 'AM'); }
function say(v, btn) { document.getElementById('so').innerHTML = 'You have selected the <b>' + btn.querySelector('.tx-pk-slot__t').textContent + '</b> shift, which ends at ' + end(v) + '.'; }
var slots = S.timeSlots('#slots', { name: 'shift', onChange: say });
say('09:00', document.querySelector('[data-value="09:00"]'));
S.timeField('#tf', { name: 'arrival', step: 15, onChange: function (mins, label) {
  document.getElementById('to').innerHTML = mins < 13 * 60 ? 'You will arrive at <b>' + label + '</b>, before the doors open at 1:00 PM.' : 'You will arrive at <b>' + label + '</b>, after the doors open at 1:00 PM.';
} });
</script>
```
