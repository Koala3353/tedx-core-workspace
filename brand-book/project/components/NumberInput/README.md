# NumberInput

A stepper, a slider, a two-thumb range and a star rating for answers that are numbers or scores.

The stepper's digit rolls up or down as it changes, and its minus or plus button dims at the limit and nudges the value if pressed. The slider is a native range input with a filled track, and a value bubble follows the thumb on a spring. Two range inputs on one track make a time or price range that keeps a minimum gap. The star rating is five real radios, so arrow keys move through it, a mouse hover previews the score, and the chosen stars fill on `spring-pop` with a short label such as "Loved it".

**What you provide:** for the stepper, a `.tx-step` with two `.tx-step__btn` buttons (`data-step="-1"` and `data-step="1"`) around a `.tx-step__val`, then `TEDxStage.stepper(el, { min, max, text })`. For a slider, a `.tx-slider` with a bubble, a track and one or two range inputs, then `TEDxStage.slider(el, { format, gap })`. For a rating, a `fieldset.tx-rate` with five `label.tx-rate__star` radios and a `.tx-rate__say`, then `TEDxStage.rating(el, { labels, onChange })`.

**Rules**
- Every number has a plain label and a hint that says the limit in a sentence, such as "The largest number is 4 guests."
- Give each value readable text through `format` or `text`, so a screen reader hears "12 km" or "11:00 AM to 3:00 PM" rather than a bare number.
- Filled tracks and stars use `inverse`, never red, so the submit button stays the only red thing.
- The stepper value is a `spinbutton`, so the arrow keys, Home and End work on it as well as the buttons.
- Use a star rating only after the talk, and always say thanks once someone rates.

**In a form:** pass `name` and the answer is submitted with the form. Pass `required`, `disabled`, `emptyMessage` or `validate(value)` as well when you need them. A form reset restores the first value, and the helper returns `value`, `set()`, `reset()`, `disable()`, `validate()` and `destroy()`. This applies to the stepper. The sliders and the rating are native inputs, so give those a `name` in the markup.

**Keyboard:** the arrow keys change the stepper, the slider and the rating by one, and Home and End go to the limits.

**Reduced motion:** digits change without rolling, the bubble jumps to the thumb, and stars fill without the pop.

_Intentional addition: the portal has no steppers, sliders or ratings, so we designed these for the public site._
