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
