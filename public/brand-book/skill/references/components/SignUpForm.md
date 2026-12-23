# SignUpForm

**This is a sample pattern, not a finished form.** It shows how the form components work together, and nothing in it is sent or stored. Copy it as a starting point, and then set your own fields, wording and request.

This is the full sign-up and ticket form for the public site, and it is built from the same floating-label fields as TextField, so every form on the site looks and behaves alike. Each field checks itself when focus leaves it, and the whole form is checked again on submit with `TEDxStage.validateForm`. A broken field turns **amber** (`warn`) with a soft amber wash, its message appears under it with an icon, and the field shakes so it is obvious which one needs attention. Errors are never red, because red belongs to the brand and the one primary action. On a failed submit, a summary at the top lists every problem as a link, and focus moves to the first one. Once each problem is fixed, its message and its line in the summary disappear on their own. On success, `TEDxStage.reserve` turns the page into the confirmation described below.

**What you provide:** the fields you need, keeping it to name, email, mobile and at most two more, with real `autocomplete` values. Also provide a `validate` function for each field that returns a sentence or an empty string, the consent text, and the submit handler as a promise.

**The ending:** call `TEDxStage.reserve(form, promise, options)` on submit, and resolve the promise with `{ name, email, seat, reference }`. The sequence takes about three seconds:
1. The button shows that it is busy, and then turns green with "Seat reserved".
2. The form lifts away and a black stage opens in its place.
3. The spotlight strikes, a tick is drawn and the attendee is greeted by first name.
4. The ticket rises into the light, and the seat number is stamped onto the red stub as the confetti falls.
5. A band of light crosses the ticket, and then "Add to calendar" appears, which downloads a calendar file.

If the request fails, the form stays as it was with every answer intact, and a message asks the person to try again. The confirmation email is described under **Confirmation email**.

**Data validation in the demo**
- **Name:** required, needs a surname, and cannot contain numbers.
- **Email:** required, must have an @ and a domain, and flags common typos such as gmial.com.
- **Mobile:** required, 10 digits starting with 9, and a leading 0 or 63 is stripped for you.
- **Ticket type, "How did you hear", consent:** each must be answered before the seat is saved.

**Rules**
- Label every field, because placeholders are examples, not labels.
- Check a field when focus leaves it and again on submit, never on every keystroke, so people are not told off while still typing.
- Write each error as what to do next, in a full sentence: "Please include your surname, because the guest list is arranged by full name."
- Never ask for anything the event does not need. Consent is its own unticked checkbox.
- The submit label says what they get, such as "Reserve a seat" or "Get my ticket", and never "Submit".
- Always check the same rules again on the server, because anyone can skip the browser's checks.

**Keyboard:** when the form is submitted with errors, focus moves to the first one, and the summary links lead to each of the others.

**Reduced motion:** fields do not shake. Instead their amber outline pulses once, and there is no confetti or morph spring, and the confirmation fades in complete. Every state still changes.

## Working markup

```html
<style>[hidden] { display: none !important; }
</style>
<div class="tx-frame" style="max-width:480px">
  <p class="tx-cap">Sample pattern: nothing on this form is sent or stored.</p>
  <form id="f" novalidate style="display:grid;gap:18px">
    <p class="tx-sum" id="sum" role="alert" hidden></p>
    <div class="tx-tf" id="tf-name">
      <div class="tx-tf__box">
        <input class="tx-tf__input" id="name" name="name" autocomplete="name" required>
        <label class="tx-tf__label" for="name">Full name</label>
        <span class="tx-tf__tools"><button class="tx-tf__clear" type="button" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></span>
      </div>
      <p class="tx-hint">This name will be printed on your ticket and should match your identification.</p>
    </div>
    <div class="tx-tf" id="tf-email">
      <div class="tx-tf__box">
        <input class="tx-tf__input" id="email" name="email" type="email" autocomplete="email" required>
        <label class="tx-tf__label" for="email">Email address</label>
        <span class="tx-tf__tools"><span class="tx-tf__ok" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></span>
      </div>
      <p class="tx-hint">Your ticket and QR code will be sent to this address.</p>
    </div>
    <div class="tx-tf tx-tf--pre" id="tf-phone" data-float>
      <div class="tx-tf__box">
        <span class="tx-tf__pre" aria-hidden="true">+63</span>
        <input class="tx-tf__input" id="phone" name="mobile" type="tel" autocomplete="tel-national" placeholder="917 123 4567" required>
        <label class="tx-tf__label" for="phone" style="left:15px">Mobile number</label>
      </div>
      <p class="tx-hint">This number is used only on the event day, if the programme changes.</p>
    </div>
    <fieldset class="tx-fs" id="fs-ticket">
      <legend>Ticket type</legend>
      <div class="tx-rcards">
      <label class="tx-rcard"><input type="radio" name="ticket" value="Student"><span class="tx-rcard__t">Student</span><span class="tx-rcard__p">Free</span><span class="tx-rcard__d">A valid Ateneo ID is required on entry.</span><span class="tx-rcard__tick" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span></label>
      <label class="tx-rcard"><input type="radio" name="ticket" value="Guest"><span class="tx-rcard__t">Guest</span><span class="tx-rcard__p">₱000</span><span class="tx-rcard__d">For guests from outside the university.</span><span class="tx-rcard__tick" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span></label>
      </div>
    </fieldset>
    <div class="tx-field" id="fd-heard">
      <label for="heard">How did you hear about us?</label>
      <div id="heard-sel">
        <select id="heard" name="heard">
          <option value="">Choose one</option>
          <option value="instagram">Instagram</option>
          <option value="friend">A friend</option>
          <option value="org">Organisation or class</option>
          <option value="other">Other</option>
        </select>
      </div>
    </div>
    <label class="tx-check" id="consent"><input type="checkbox" name="consent" value="yes" required><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>I agree to the event privacy notice and consent to being photographed in the audience.</span></label>
    <div class="tx-switchrow">
      <div><span class="tx-switchrow__t" id="sw-l">Send a reminder the day before</span><p class="tx-hint" id="sw-h">You will receive one email, and your address will not be used for any other purpose.</p></div>
      <button class="tx-switch" type="button" role="switch" aria-checked="true" aria-labelledby="sw-l" aria-describedby="sw-h"></button>
    </div>
    <button class="tx-btn tx-btn--primary tx-btn--block" type="submit" id="go">Reserve a seat</button>
    <p class="tx-hint" style="text-align:center">Press Reserve a seat with the form empty to see every error at once.</p>
  </form>
  <div class="tx-row"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="see">See the confirmation</button>
  <span id="tools" class="tx-row" hidden><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="replay">Replay</button><button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="back">Return to the form</button></span></div>
</div>
<script>
var S = window.TEDxStage;
var fName = S.field('#tf-name', { emptyMessage: 'Please enter your full name as it should appear on your ticket.', validate: function (v) {
  v = v.trim(); if (!v) return 'Please enter your full name as it should appear on your ticket.';
  if (v.split(/\s+/).length < 2) return 'Please include your surname, because the guest list is arranged by full name.';
  return /[0-9]/.test(v) ? 'Please enter your name without numbers.' : '';
} });
var fEmail = S.field('#tf-email', { validate: function (v) {
  v = v.trim(); if (!v) return 'Please enter your email address, because your ticket will be sent to it.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Please enter a complete email address, such as name@example.com.';
  return /@(gmial|gmal|yaho|yahooo)\./i.test(v) ? 'Please check the spelling after the @ symbol, because it appears to contain an error.' : '';
} });
var ph = S.phone('#phone');
var fPhone = S.field('#tf-phone', { validate: function (v) { return v ? ph.check(v) : 'Please enter your mobile number, which is used only on the event day.'; } });
S.select('#heard-sel');
S.toggle('.tx-switch', { name: 'reminder' });
var form = S.validateForm('#f', {
  fields: [fName, fEmail, fPhone],
  groups: [
    { el: '#fs-ticket', message: 'Please select a ticket type.' },
    { el: '#heard-sel', message: 'Please indicate how you heard about the event.' },
    { el: '#consent', label: 'Privacy notice', message: 'Please agree to the privacy notice, because it is required for registration.' }
  ],
  summary: '#sum', noun: 'reserve your seat'
});
/* This is a sample pattern, and nothing is sent. In your own form, return the real request here and
   let it resolve with what your server saved. new FormData(form) already holds every answer. */
function send() { return new Promise(function (r) { setTimeout(function () { r({ name: fName.input.value.trim(), email: fEmail.input.value.trim(), seat: 'B14', reference: 'ADMU-2714' }); }, 1200); }); }
var options = { when: 'Saturday, 17 April 2027, 1:00 PM', where: 'Leong Hall, Ateneo de Manila University', start: '2027-04-17T13:00:00+08:00', more: { label: 'View the programme', href: '#' } };
var ended = null, tools = document.getElementById('tools');
function finished(x) { ended = x; tools.hidden = false; document.getElementById('see').hidden = true; }
document.getElementById('f').onsubmit = function (e) {
  e.preventDefault();
  if (form.check()) S.reserve('#f', send(), options).then(finished, function () {});
};
/* These buttons belong to this preview only. */
document.getElementById('see').onclick = function () {
  S.reserve('#f', Promise.resolve({ name: 'Juan dela Cruz', email: 'juan@example.com', seat: 'B14', reference: 'ADMU-2714' }), Object.assign({ preview: true }, options)).then(finished);
};
document.getElementById('replay').onclick = function () { ended.replay(); };
document.getElementById('back').onclick = function () { ended.reset(); tools.hidden = true; document.getElementById('see').hidden = false; };
</script>
```
