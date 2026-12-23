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

## Working markup

```html
<div class="tx-frame" style="max-width:480px;gap:28px">
  <div class="tx-field">
    <span class="tx-label" id="g-l">Number of guests</span>
    <div class="tx-step" id="guests">
      <button class="tx-step__btn" type="button" data-step="-1" aria-label="One fewer guest"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg></button>
      <span class="tx-step__val" aria-labelledby="g-l" aria-describedby="g-h" aria-valuenow="1"></span>
      <button class="tx-step__btn" type="button" data-step="1" aria-label="One more guest"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></button>
    </div>
    <p class="tx-hint" id="g-h">The minimum and maximum are set in the options, and this sample stops at 4.</p>
  </div>
  <div class="tx-field">
    <label class="tx-label" for="km">Distance travelled</label>
    <div class="tx-slider" id="dist">
      <span class="tx-slider__bubble" aria-hidden="true"></span>
      <span class="tx-slider__track"><span class="tx-slider__fill"></span></span>
      <input type="range" id="km" name="distance" min="0" max="50" step="1" value="12">
      <div class="tx-slider__ends" aria-hidden="true"><span>0 km</span><span>50 km</span></div>
    </div>
  </div>
  <fieldset class="tx-fs">
    <legend>Volunteer availability</legend>
    <div class="tx-slider" id="hours">
      <span class="tx-slider__bubble" aria-hidden="true"></span>
      <span class="tx-slider__track"><span class="tx-slider__fill"></span></span>
      <input type="range" aria-label="From" name="from" min="16" max="40" step="1" value="22">
      <input type="range" aria-label="Until" name="until" min="16" max="40" step="1" value="30">
      <div class="tx-slider__ends" aria-hidden="true"><span>8:00 AM</span><span>8:00 PM</span></div>
    </div>
    <p class="tx-hint">Each shift lasts at least two hours, and the range maintains that minimum.</p>
  </fieldset>
  <fieldset class="tx-fs tx-rate" id="rate">
    <legend>How was "Designing a city for walking"?</legend>
    <div class="tx-rate__stars">
      <label class="tx-rate__star"><input type="radio" name="rating" value="1"><span class="tx-sr">1 star, Poor</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg></label>
      <label class="tx-rate__star"><input type="radio" name="rating" value="2"><span class="tx-sr">2 stars, Fair</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg></label>
      <label class="tx-rate__star"><input type="radio" name="rating" value="3"><span class="tx-sr">3 stars, Good</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg></label>
      <label class="tx-rate__star"><input type="radio" name="rating" value="4"><span class="tx-sr">4 stars, Very good</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg></label>
      <label class="tx-rate__star"><input type="radio" name="rating" value="5"><span class="tx-sr">5 stars, Excellent</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg></label>
    </div>
    <p class="tx-rate__say" aria-hidden="true"></p>
  </fieldset>
</div>
<script>
var S = window.TEDxStage;
S.stepper('#guests', { name: 'guests', min: 0, max: 4, text: function (v) { return v === 1 ? '1 guest' : v + ' guests'; } });
S.slider('#dist', { format: function (v) { return v + ' km'; } });
function time(h) { var hr = Math.floor(h / 2), m = h % 2 ? '30' : '00', ap = hr >= 12 ? 'PM' : 'AM'; hr = hr % 12 || 12; return hr + ':' + m + ' ' + ap; }
S.slider('#hours', { format: time, gap: 4 });
S.rating('#rate', { onChange: function (n, label) { S.toast('Thank you for your rating, which will be shared with the speaker.'); } });
</script>
```
