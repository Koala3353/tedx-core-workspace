# DatePicker

The date picker lets someone choose one day from a calendar, either in a popover under a field or inline on the page.

The field looks like a text input with a calendar icon, and it opens a calendar card that rises 6px out of the field, scales up from 0.96 and comes into focus. On phones under 480px wide, the same calendar slides up as a bottom sheet over a dimmed page. The month title is set in Inter, the week starts on Sunday, and today carries a small dot under its number. Days from the next and previous months are muted, while days you cannot pick are crossed out with a thin slash. The chosen day fills with an `inverse` circle that springs in on `spring-pop`, and hovering a day shows a soft `fill-2` circle first. Changing the month slides the grid 12px in the direction you are going, with a short fade.

**What you provide:** a label element with an id, an empty `div` that points to it with `aria-labelledby`, and a call to `TEDxStage.datePicker(div, { name, min, max, value, month, onChange, inline, note })`. Dates are `YYYY-MM-DD` strings or `Date` objects, and `onChange(date, label)` receives a label such as "Saturday, 17 April 2027".

**Rules**
- Write the chosen date in full, as "Saturday, 17 April 2027", so nobody has to count weekdays.
- When you set `min` or `max`, say why in a sentence near the calendar with `note`, because crossed-out days with no reason feel like a bug.
- Keep selected days in `inverse`, not red, so the page's one red action stays the main thing to press.
- The grid is a real `role="grid"`: arrow keys move by day and week, Home and End go to the start and end of the week, PageUp and PageDown change the month (add Shift for a year), Enter picks, and Escape closes and returns focus to the field.

**In a form:** pass `name` and the answer is submitted with the form. Pass `required`, `disabled`, `emptyMessage` or `validate(value)` as well when you need them. A form reset restores the first value, and the helper returns `value`, `set()`, `reset()`, `disable()`, `validate()` and `destroy()`. A date is sent as `2027-04-17`.

**A typed date:** for a date that people know by heart, such as a date of birth, use `TEDxStage.typedDate(fieldset, { name, min, max, required, birthday: true })`. It has three short fields for the day, the month and the year, and it submits `2005-04-17` in the same way. A whole date may be pasted into any of them. Each message names what is wrong, such as "Please enter a month between 1 and 12." The focus never jumps ahead while someone types. Ask for a date of birth only when the event needs it, and ask for an age group when that is enough.

**Keyboard:** Enter opens the calendar. The arrow keys move by day and week, Home and End go to the ends of the week, Page Up and Page Down change the month, Enter selects, and Escape closes the calendar and returns to the field.

**Reduced motion:** the popover and the sheet fade in place, the month changes with a fade only, and the selected circle appears without the spring.

_Intentional addition: the portal has no date picker, so we designed this for the public site._

## Working markup

```html
<style>
  .demo { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 28px 32px; align-items: start; }
  .col { display: grid; gap: 22px; align-content: start; }
</style>
<div class="tx-frame">
  <div class="demo">
    <div class="col">
      <div class="tx-field">
        <span class="tx-label" id="l1">Available date</span>
        <div id="dp1" aria-labelledby="l1"></div>
        <p class="tx-hint">You will be assigned to a team that requires support on that day.</p>
      </div>
      <div class="tx-field">
        <span class="tx-label" id="l2">Request date</span>
        <div id="dp2" aria-labelledby="l2"></div>
        <p class="tx-hint">If you are unable to attend, you may send a request until 10 April 2027.</p>
      </div>
      <fieldset class="tx-dob" id="dob"><legend>Date of birth</legend><p class="tx-hint">For example, 17 4 2005.</p></fieldset>
    </div>
    <div class="tx-field">
      <span class="tx-label" id="l3">Rehearsal day in Leong Hall</span>
      <div id="dp3" aria-labelledby="l3"></div>
    </div>
  </div>
</div>
<script>
var S = window.TEDxStage;
S.datePicker('#dp1', { name: 'available', required: true, onChange: function (d, label) { S.toast('You have selected ' + label + '.'); } });
S.datePicker('#dp2', {
  name: 'request',
  max: '2027-04-10', month: '2027-04-01', min: new Date(),
  note: 'Days after 10 April are crossed out, because this sample closes requests a week before the event.'
});
S.typedDate('#dob', { name: 'birthday', birthday: true, min: '1900-01-01', max: new Date().toLocaleDateString('en-CA'), maxMessage: 'Please enter a date in the past.' });
S.datePicker('#dp3', { inline: true, name: 'rehearsal', value: '2027-04-16', month: '2027-04-01', min: new Date() });
</script>
```
