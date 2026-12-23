# TimeWheel

The time wheel sets the hour, the minute and the half of the day on three wheels that turn under the finger and settle on a value. It is the third form of the TimePicker, and it suits phones, where a wheel is easier to use than a small field.

**What you provide:** an empty `div` with `aria-labelledby`, then `TEDxStage.timeWheel(el, { step, value, onChange })`. `value` is given in minutes after midnight, and `onChange(minutes, label)` receives the same number and a label such as "1:15 PM". The function returns `get()` and `set(minutes)`.

**Rules**
- Use it on phones, ideally inside a sheet, and use the time field on laptops, where typing is faster.
- Where only certain times are available, use the slot grid instead, because a wheel cannot show that a time is full.
- State the chosen time in words below the wheel, together with "Manila time (UTC+8)".
- Each wheel is a `spinbutton`. The Up and Down keys change the value, Left and Right move between the wheels, and the numbers, A and P may be typed.

**In a form:** pass `name` and the answer is submitted with the form. Pass `required`, `disabled`, `emptyMessage` or `validate(value)` as well when you need them. A form reset restores the first value, and the helper returns `value`, `set()`, `reset()`, `disable()`, `validate()` and `destroy()`. A time is sent as `14:30`. When the wheel has no starting value, a required one counts as answered only once it has been moved.

**Keyboard:** the up and down arrow keys change a wheel, Page Up and Page Down move three steps, Home and End go to the limits, and typing a number jumps to it.

**Reduced motion:** the numbers stay flat, and the wheel moves to a value without gliding.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
