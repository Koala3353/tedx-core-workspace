# DateRangePicker

The date range picker lets someone choose a first and a last day, and it shows the days in between as one continuous band.

The first click sets the start, and from then on the band follows your pointer or your arrow keys, so you can see the range before you commit to it. The second click sets the end. Both ends are filled `inverse` circles that spring in, and the days between sit on a `fill-2` strip whose ends round off at the edges of each week. On laptops the popover shows two months side by side, while on phones it shows one month in a bottom sheet. Quick picks for "This weekend" and "Next 7 days" jump straight to a range, and you can replace them with your own. The footer counts the length of the range next to Clear and Apply.

**What you provide:** a label with an id, an empty `div` that points to it with `aria-labelledby`, and `TEDxStage.dateRangePicker(div, { name, value, min, max, quick, text, onChange })`. `quick` is a list of `{ label, from, to }`, or `false` for none. `text` replaces any built-in wording, so a hotel stay can count nights where a volunteer week counts days. `onChange(start, end, nights)` runs when someone presses "Apply dates".

**Rules**
- Use it only when the two dates belong together, such as a hotel stay or a volunteer week, and use two date pickers when they do not.
- The footer always tells the person what to do next, so it reads "Please select the first date." before the first click and "Please select the last date." after it.
- Nothing changes until "Apply dates" is pressed, and Escape or a tap outside keeps the dates you had before.
- "Apply dates" is the one red button in the popover, so the range itself stays in `inverse` and `fill-2`.

**In a form:** pass `name` and the answer is submitted with the form. Pass `required`, `disabled`, `emptyMessage` or `validate(value)` as well when you need them. A form reset restores the first value, and the helper returns `value`, `set()`, `reset()`, `disable()`, `validate()` and `destroy()`. With the name `stay`, the dates are sent as `stay_from` and `stay_to`.

**Keyboard:** the calendar keys are those of the date picker. Enter sets the first day and then the last, Tab reaches the quick picks, Clear and Apply, and Escape keeps the earlier dates.

**Reduced motion:** the band and circles appear without the spring, the popover and sheet fade in place, and months change with a fade.

_Intentional addition: the portal has no date range picker, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame">
  <div class="tx-field" style="max-width:400px">
    <span class="tx-label" id="lr">Dates of stay</span>
    <div id="dr" aria-labelledby="lr"></div>
    <p class="tx-hint">Accommodation near campus is arranged for visiting speakers. Please select your arrival and departure dates.</p>
  </div>
</div>
<script>
var S = window.TEDxStage;
S.dateRangePicker('#dr', {
  name: 'stay',
  quick: [
    { label: 'Event weekend', from: '2027-04-16', to: '2027-04-18' },
    { label: 'Event week', from: '2027-04-12', to: '2027-04-18' }
  ],
  /* A stay is counted in nights here, so the wording replaces the built-in one. */
  text: { start: 'Please select your arrival date.', end: 'Please select your departure date.', unit: function (n) { return n + (n === 1 ? ' night' : ' nights'); } },
  onChange: function (start, end, n) { S.toast('You have selected ' + n + (n === 1 ? ' night.' : ' nights.')); }
});
</script>
```
