# CheckAnswers

This list shows every answer before the last step of a form, so that people can correct a mistake while it is still easy.

Each row has the question, the answer and a "Change" button. An answer that has just been changed is highlighted for a moment. Questions that were left empty stay in the list with muted words, because a missing answer is also worth checking.

**What you provide:** an empty `div`, and `TEDxStage.review(el, { form, items, onEdit })`. Each item has a `name` and a `label`, and may have `format(value)` for codes that need words and `empty` for the text of an unanswered question. An item with only `part` starts a new group. Call `update()` each time this step opens.

**Rules**
- Use it when a form has more than one step, or when a mistake would cost someone their seat.
- Write each label as it appears on the form, so that people recognise the question.
- Place the primary button below the list, and name its result, such as "Confirm your registration".
- After someone changes an answer, bring them back to this list and not through the remaining steps again.
- If the question sits on another step, show that step in `onEdit(name)`. The helper then moves the focus to the question, unless `onEdit` returns `false`.

**Keyboard:** Tab moves between the "Change" buttons, and each one names its question for a screen reader.

**Reduced motion:** a changed answer is replaced without the highlight.

_Intentional addition: the portal has no form with a final check, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame" style="width:100%;box-sizing:border-box;max-width:640px">
  <div class="tx-review" id="review" role="group" aria-label="Your answers"></div>
  <p class="tx-cap" id="note" role="status">These are sample answers. Nothing is sent or stored.</p>
</div>
<script>
TEDxStage.review('#review', {
  values: { name: 'Juan dela Cruz', email: 'juan@example.com', ticket: 'student', needs: '' }, /* On your page, pass form: '#your-form' instead. */
  items: [
    { part: 'Your details' },
    { name: 'name', label: 'Full name' },
    { name: 'email', label: 'Email address' },
    { part: 'Your seat' },
    { name: 'ticket', label: 'Ticket type', format: function (v) { return v === 'student' ? 'Student' : 'General'; } },
    { name: 'needs', label: 'Access needs', empty: 'None given' }
  ],
  onEdit: function (name) {
    var label = { name: 'Full name', email: 'Email address', ticket: 'Ticket type', needs: 'Access needs' }[name];
    document.getElementById('note').textContent = 'On your form, this button returns to the question "' + label + '".';
  }
});
</script>
```
