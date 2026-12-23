# OtpCode

A six-box code entry for confirming an email address, which folds into a green "Verified" tick once the code is right.

Each box takes one digit and moves to the next, a paste or an autofilled code fills all six at once, and Backspace in an empty box steps back. Once the last digit is in, the code is checked straight away, so there is no button to press. A right code makes the boxes slide together and fade, and a "Verified" label springs in with a drawn tick. A wrong code shakes the boxes, turns them amber, explains what happened in a sentence and clears them for another try. The "Send a new code" link waits 30 seconds between sends and counts down while it waits.

**What you provide:** a `.tx-otp` holding an empty `.tx-otp__boxes` and a `.tx-err.tx-otp__msg` for the error, then `TEDxStage.otp(el, { length, onComplete })`, where `onComplete(code)` returns true, false or a promise of either. For the link, use a `.tx-linkbtn` and `TEDxStage.resend(button, { seconds, onSend })`.

**Rules**
- Say where the code went before the boxes, such as "We sent a 6-digit code to ana.reyes@example.com."
- The first box carries `autocomplete="one-time-code"`, so phones can offer the code from the message.
- A wrong code is amber with a sentence, never red, and the message says what to do next.
- Keep the resend wait visible as a number, so people know when they can try again.
- The boxes group has one label for the whole code, and each box says which digit it is.

**In a form:** pass `name` and the answer is submitted with the form. Pass `required`, `disabled`, `emptyMessage` or `validate(value)` as well when you need them. A form reset restores the first value, and the helper returns `value`, `set()`, `reset()`, `disable()`, `validate()` and `destroy()`.

**Keyboard:** each digit moves to the next box, Backspace returns to the previous one, the arrow keys move between boxes, and a pasted code fills them all.

**Reduced motion:** the boxes fade out without sliding, the label appears without the spring, and there is no shake.

_Intentional addition: the portal has no code entry, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame" style="max-width:460px">
  <div style="display:grid;gap:6px">
    <h3 class="tx-h" style="font-size:19px">Check your email</h3>
    <p style="margin:0;color:var(--ink-2)" id="otp-h">A 6-digit code has been sent to ana.reyes@example.com. Please enter it below to confirm your registration.</p>
  </div>
  <div class="tx-otp" id="otp">
    <div class="tx-otp__boxes" aria-label="Verification code, 6 digits" aria-describedby="otp-h"></div>
    <p class="tx-err tx-otp__msg"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.3v.2"/></svg><span></span></p>
  </div>
  <div class="tx-row" style="gap:4px 16px">
    <button class="tx-linkbtn" type="button" id="resend">Send a new code</button>
    <button class="tx-linkbtn" type="button" id="again">Start over</button>
  </div>
  <p class="tx-cap">In this demo, any code works except 000000. Try pasting 417202 into the first box.</p>
</div>
<script>
var S = window.TEDxStage;
var code = S.otp('#otp', { name: 'code', length: 6, onComplete: function (c) { return new Promise(function (r) { setTimeout(function () { r(c !== '000000'); }, 500); }); } });
S.resend('#resend', { seconds: 30, onSend: function () { S.toast('A new code has been sent, so please check your inbox.'); } });
document.getElementById('again').onclick = function () { code.reset(); };
</script>
```
