# DateRangePicker

The date range picker lets someone choose a first and a last day, and it shows the nights in between as one continuous band.

The first click sets the start, and from then on the band follows your pointer or your arrow keys, so you can see the range before you commit to it. The second click sets the end. Both ends are filled `inverse` circles that spring in, and the days between sit on a `fill-2` strip whose ends round off at the edges of each week. On laptops the popover shows two months side by side, while on phones it shows one month in a bottom sheet. Quick picks for "This weekend", "Next 7 days" and "Event week" (12 to 17 April 2027) jump straight to a range, and the footer counts the nights, as in "3 nights selected", next to Clear and Apply.

**What you provide:** a label with an id, an empty `div` that points to it with `aria-labelledby`, and `TEDxStage.dateRangePicker(div, { onChange, min, max })`. `onChange(start, end, nights)` runs when someone presses "Apply dates".

**Rules**
- Use it only when the two dates belong together, such as a hotel stay or a volunteer week, and use two date pickers when they do not.
- The footer always tells the person what to do next, so it reads "Pick the night you arrive" before the first click and "Now pick the day you leave" after it.
- Nothing changes until "Apply dates" is pressed, and Escape or a tap outside keeps the dates you had before.
- "Apply dates" is the one red button in the popover, so the range itself stays in `inverse` and `fill-2`.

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
  onChange: function (start, end, n) { S.toast('We saved ' + n + (n === 1 ? ' night' : ' nights') + ' for you.'); }
});
</script>
```
