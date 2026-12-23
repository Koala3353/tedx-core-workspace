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
