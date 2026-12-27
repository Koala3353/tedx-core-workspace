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

## Working markup

```html
<div class="tx-frame" style="width:100%;box-sizing:border-box;max-width:640px">
  <form id="f" novalidate style="display:grid;gap:20px">
    <fieldset class="tx-guests" id="guests">
      <legend>Your guests</legend>
      <p class="tx-hint">Each guest receives a separate ticket by email. You may add up to three.</p>
      <div class="tx-guests__list"></div>
      <template>
        <div class="tx-guests__row" role="group" aria-labelledby="guest-{n}-title">
          <div class="tx-guests__head"><p class="tx-guests__title" id="guest-{n}-title">Guest {n}</p><button class="tx-btn tx-btn--quiet tx-btn--sm tx-guests__remove" type="button" aria-label="Remove guest {n}">Remove</button></div>
          <div class="tx-guests__fields">
            <div class="tx-tf"><div class="tx-tf__box"><input class="tx-tf__input" id="guest-{n}-name" name="guest_{n}_name" type="text" autocomplete="off" required data-empty="Please enter this guest's full name."><label class="tx-tf__label" for="guest-{n}-name">Full name</label></div></div>
            <div class="tx-tf"><div class="tx-tf__box"><input class="tx-tf__input" id="guest-{n}-email" name="guest_{n}_email" type="email" autocomplete="off" required data-empty="Please enter an email address for this guest, because the ticket is sent to it."><label class="tx-tf__label" for="guest-{n}-email">Email address</label></div></div>
          </div>
        </div>
      </template>
      <div class="tx-guests__foot"><button class="tx-btn tx-btn--secondary tx-btn--sm tx-guests__add" type="button">Add a guest</button><p class="tx-hint tx-guests__note" aria-live="polite"></p></div>
    </fieldset>
  </form>
</div>
<script>
TEDxStage.guestRows('#guests', { max: 3, start: 1 });
/* In your form, pass what guestRows() returns to validateForm() together with the other fields:
   TEDxStage.validateForm(form, { fields: [name, email, guests] }); */
</script>
```
