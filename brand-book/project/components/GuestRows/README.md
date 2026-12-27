# GuestRows

Guest rows let one person register several people, and add or remove each of them without leaving the form.

A new row rises into place and its first field receives the focus. When a row is removed, the rows below it are renumbered, so the server always receives `guest_1_name`, `guest_2_name` and so on without a gap. If the removed row held any answers, a message offers to undo the removal.

**What you provide:** a `fieldset` with a legend, an empty list, the "Add a guest" button and a `<template>` for one row, in which `{n}` stands for the number of the guest. Then call `TEDxStage.guestRows(el, { max, min, start, title, onChange })`. Set the message for an empty field in its `data-empty` attribute.

**Rules**
- State the limit before people reach it, because a button that stops working without a reason looks broken.
- Ask only for what each guest needs. A name and an email address are usually enough.
- Collect a guest's details only when the event uses them, and mention guests in the privacy notice.
- Check the number of guests again on the server, together with the seats that remain.

**In a form:** pass the result to `validateForm()` in `fields`, together with the other fields. Guests who are added later are then checked as well. A form reset returns to the first number of rows.

**Keyboard:** Tab moves through every field and button. After a removal, the focus moves to the next "Remove" button, or to "Add a guest" when none is left.

**Reduced motion:** a new row appears in place.

_Intentional addition: the portal registers one person at a time, so we designed this for the public site._
