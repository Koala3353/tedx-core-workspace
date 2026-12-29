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
