# RegistrationStatus

This block tells visitors whether they can register, and it always offers the action that suits the moment.

It holds five prepared messages: opening soon, open, few seats left, waiting list and closed. Only one is shown at a time. The helper chooses it from the dates and from the seats that remain, so the message changes by itself at the right minute.

**What you provide:** the five messages in their `data-when` blocks, then `TEDxStage.registrationStatus(el, { opens, closes, left, few, waitlist, onChange })`. `left` is the number of seats from your server, and `few` is the number at which the third message appears, which is 10 unless you change it. Any element with `data-left` shows the number, such as "6 seats". Call `update({ left })` when the number changes, or pass `state` to choose a message yourself.

**Rules**
- Show the real number of seats or none at all. A false shortage misleads people, and they stop believing the page once they notice it.
- Check the state again on the server when a registration arrives, because a page may have been open for an hour.
- Pass `waitlist: false` when there is no waiting list, so that a full event shows the closed message.
- Write the opening time in Manila time, and include `+08:00` in the dates that you pass.
- Only the "open" and "few" messages have a red button.

**Keyboard:** the only stop is the button of the message that is shown. A change is announced with its heading.

**Reduced motion:** the message changes in place.

_Intentional addition: the portal has no public registration, so we designed this for the event site._
