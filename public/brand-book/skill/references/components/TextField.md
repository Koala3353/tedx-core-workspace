# TextField

A text field with a label that sits inside the box and rises out of the way when you type, so the form stays calm and compact.

The label floats up and shrinks on `spring-snappy` when the field has focus or a value. A clear button appears once there is text, an email field shows a soft green tick once the address looks right, and a mobile field keeps a fixed +63 and formats the number as you type. The textarea grows with its content, and its counter turns amber near the limit and nudges if you go over. Errors are amber and appear only after you leave a field, so nobody is scolded mid-word.

**What you provide:** a `.tx-tf` wrapper with a `.tx-tf__box` that holds the `.tx-tf__input`, then the `.tx-tf__label` after it, and optional `.tx-tf__tools` for a clear button, a show toggle or the tick. Add a `.tx-hint` under the box. Then call `TEDxStage.field(wrapper, { validate, emptyMessage })`, `TEDxStage.counter(textarea, { max })` and `TEDxStage.phone(input)`, whose `check()` you can pass to `validate`.

**Rules**
- Give every field sample text in `placeholder`, such as "Example: Juan dela Cruz", so people see the kind of answer you expect. It appears in grey when the field has focus, after the label has moved up, and it disappears once they type. Never put a rule or an instruction only there, because it is gone when they need it.
- The label is the field's name, while the hint answers the question the field raises in one full sentence.
- Errors say what to do next, such as "Please enter your full name as it should appear on your ticket." They show after blur, then clear the moment the value is fixed.
- Use the "Show" toggle for access codes and other short secrets, and never for a real password on the public site.
- Give every field a real `autocomplete` value, and keep the +63 outside the input, so people type only the 10 digits.
- Focus turns the border to `ink`, never red, and the caret is the only red in a field.

**Keyboard:** Tab moves through the fields. The Clear button returns focus to its field, and Show switches the password in place.

**Reduced motion:** the label moves without the spring, the clear button and tick fade instead of popping, and nothing nudges.

_Intentional addition: the portal has no floating-label field, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame" style="max-width:460px">
  <form id="f" novalidate style="display:grid;gap:16px">
    <div class="tx-tf" id="tf-name">
      <div class="tx-tf__box">
        <input class="tx-tf__input" id="name" placeholder="Example: Juan dela Cruz" autocomplete="name" required>
        <label class="tx-tf__label" for="name">Full name</label>
        <span class="tx-tf__tools"><button class="tx-tf__clear" type="button" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></span>
      </div>
      <p class="tx-hint">This name will be printed on your ticket and should match your identification.</p>
    </div>
    <div class="tx-tf" id="tf-email">
      <div class="tx-tf__box">
        <input class="tx-tf__input" id="email" type="email" placeholder="Example: juan@gmail.com" autocomplete="email" required>
        <label class="tx-tf__label" for="email">Email address</label>
        <span class="tx-tf__tools"><span class="tx-tf__ok" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></span>
      </div>
      <p class="tx-hint">Your ticket will be sent to this address.</p>
    </div>
    <div class="tx-tf tx-tf--pre" id="tf-phone" data-float>
      <div class="tx-tf__box">
        <span class="tx-tf__pre" aria-hidden="true">+63</span>
        <input class="tx-tf__input" id="phone" type="tel" placeholder="917 123 4567">
        <label class="tx-tf__label" for="phone" style="left:15px">Mobile number</label>
      </div>
      <p class="tx-hint">This number is used only on the event day, if the programme changes.</p>
    </div>
    <div class="tx-tf" id="tf-code">
      <div class="tx-tf__box">
        <input class="tx-tf__input" id="code" type="password" placeholder="Example: LION-2027" autocomplete="off" spellcheck="false">
        <label class="tx-tf__label" for="code">Access code</label>
        <span class="tx-tf__tools"><button class="tx-tf__show" type="button" aria-label="Show access code">Show</button></span>
      </div>
      <p class="tx-hint">This code is held by your organisation's representative and applies to reserved group seating.</p>
    </div>
    <div class="tx-tf" id="tf-why">
      <div class="tx-tf__box">
        <textarea class="tx-tf__input" id="why" rows="3" placeholder="Example: I would like to hear how other students started their projects."></textarea>
        <label class="tx-tf__label" for="why">Why do you want to attend?</label>
      </div>
      <div class="tx-tf__meta"><p class="tx-hint">This is optional, although it assists us in planning the programme.</p><p class="tx-tf__count"></p></div>
    </div>
    <button class="tx-btn tx-btn--primary tx-btn--block" type="submit" id="go">Reserve a seat</button>
  </form>
</div>
<script>
var S = window.TEDxStage;
var fName = S.field('#tf-name', { emptyMessage: 'Please enter your full name as it should appear on your ticket.' });
var fEmail = S.field('#tf-email', { emptyMessage: 'Please enter your email address, because your ticket will be sent to it.' });
var ph = S.phone('#phone');
var fPhone = S.field('#tf-phone', { validate: function (v) { return ph.check(v); } });
var fCode = S.field('#tf-code', { validate: function (v) { return v && v.length < 6 ? 'Access codes are 6 letters or more, so check the one your org leader sent.' : ''; } });
var fWhy = S.field('#tf-why');
var count = S.counter('#why', { max: 280 });
document.getElementById('f').onsubmit = function (e) {
  e.preventDefault();
  var ok = [fName, fEmail, fPhone, fCode].map(function (f) { return f.validate(); });
  if (count.over()) { ok.push(false); S.nudge(document.querySelector('.tx-tf__count')); }
  var first = ok.indexOf(false);
  if (first > -1) { [fName, fEmail, fPhone, fCode, fWhy][first].input.focus(); return; }
  S.morph(document.getElementById('go'), new Promise(function (r) { setTimeout(r, 1100); }), { doneLabel: 'Seat reserved' });
};
</script>
```
