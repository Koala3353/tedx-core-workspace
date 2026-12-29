# Forms

These components are building blocks for a form, so they handle display, answers and checking in the browser. They never send or store anything. The page that uses them supplies the request and the server.

## What every control shares

| Option | What it does |
|---|---|
| `name` | Submits the answer with the form under this name |
| `required` | Counts an empty answer as an error |
| `disabled` | Starts disabled and leaves the answer out of the form |
| `emptyMessage` | The sentence shown when a required answer is missing |
| `validate(value)` | Returns a sentence when the answer is wrong, or an empty string |
| `onChange` | Runs after a person changes the answer, but not after `set()` |

Each helper returns the same methods: `value`, `set()`, `reset()`, `disable(true or false)`, `validate()`, `setError(message)` and `destroy()`. A native form reset works too. `fieldset disabled` also stops a control from opening.

## What is submitted

| Control | Example |
|---|---|
| Date picker | `available=2027-04-17` |
| Date range picker | `stay_from=2027-04-16` and `stay_to=2027-04-18` |
| Time slots, time field and time wheel | `arrival=14:30` |
| Tags | `talks=First talk` and `talks=Second talk`, one entry for each choice |
| Stepper | `guests=2` |
| Guest rows | `guest_1_name=Ana` and `guest_1_email=ana@example.com`, numbered without gaps |
| Typed date | `birthday=2005-04-17` |
| Switch | `reminder=yes` when it is on, and nothing when it is off |
| File upload | The files themselves, or the ids that your `upload` function returned |

## Checking a form

```js
var S = window.TEDxStage;
var email = S.field('#email-field', { required: true });
S.datePicker('#arrival', { name: 'arrival', required: true });

var checked = S.validateForm('#form', { fields: [email], summary: '#summary' });
form.addEventListener('submit', function (e) {
  e.preventDefault();
  if (!checked.check()) return;      // shows every error and moves to the first
  S.morph(button, fetch('/your-address', { method: 'POST', body: new FormData(form) }));
});
```

- Text fields go in `fields`. Pickers with `required` are found by themselves.
- Plain radio groups, checkboxes and native fields go in `groups`, as `{ el, message }`.
- `fetch` succeeds even when the server answers with an error, so check `response.ok` before you show a confirmation.

## React, Vue and Svelte

Call the helper once the element is on the page, and undo it when the component leaves. `TEDxStage.destroy(root)` undoes every helper inside an element and restores its markup.

```jsx
useEffect(() => {
  const picker = TEDxStage.datePicker(ref.current, { name: 'arrival', onChange: setArrival });
  return () => picker.destroy();
}, []);
```

## Rules

- Show sample text in every field that people type in. Start it with "Example:" unless it is a link or a number pattern, and keep the label and the hint as well.
- Repeat every check on the server, because anyone can bypass checks in a browser.
- Ask only for what the event needs, state why, and request consent where the Data Privacy Act requires it.
- Never state a price, a capacity or a deadline that the organising team has not confirmed.
