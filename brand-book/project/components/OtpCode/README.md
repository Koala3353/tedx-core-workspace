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
