# Button

A button does one job, and its look tells the reader how important that job is. It has softly rounded 12px corners (`r-control`) and is set in Inter 600 at 16px, with no glow or coloured shadow.

**What you provide:** a `<button>` for an action or an `<a>` for a new page, with `tx-btn` and one variant.

| Variant | When to use it |
|---|---|
| `--primary` (red) | The one thing on the page you want people to do. There is **exactly one per view** |
| `--inverse` (white on black) | A strong action that is not the main one, such as "Continue" or "Add to calendar" |
| `--secondary` | A useful alternative beside a stronger button |
| `--quiet` | An action that few people need, such as "Back" or "Clear the answers" |

**On a page**
- The hero has one red button and at most one other. The other may be a quiet link with an arrow (`--arrow` with a `.tx-btn__arrow` icon), which is calmer than a second filled button.
- The header holds one small button. When the hero shows the same action, the header's button is secondary.
- A section ends with a quiet arrow link, such as "View every speaker".

**In a form**

| Job | Button | Details |
|---|---|---|
| Next step | "Continue", `--inverse --arrow` | Not red, because the form is not finished yet |
| Previous step | "Back", `--quiet --arrow --back` | The icon comes first. Answers are kept |
| Last step | "Reserve a seat", `--primary` | Red, and it names the result. Never write "Submit" |
| Leave and return | "Save and finish later", `--quiet` | Only if the answers are really saved |
| Add a row | "Add another guest", `--secondary --sm` with a plus | It moves the focus to the new field |
| Upload | "Upload a photograph", `--secondary --sm` | For a larger area, use **File drop** |
| Send a code | "Send a new code", `--secondary --sm` | `TEDxStage.resend(btn, { seconds })` counts down before it can be pressed again |
| Clear | "Clear the answers", `--quiet --sm` | Ask first, or offer Undo in a toast |
| Remove or cancel | Hold to confirm, in **Button motion** | For anything that is hard to undo |

Place the last two buttons of a step inside `.tx-actions`. Back then sits on the left and forward on the right, and on a phone the forward button comes first at full width. Set `type="button"` on every button except the one that sends the form.

**After registering**
- `TEDxStage.addToCalendar(btn, { title, start, end, where, note })` opens a menu with Google Calendar, Apple Calendar, Outlook and a file for any other calendar. Write the times with their time zone, for example `2027-04-17T13:00:00+08:00`. Include the end time once it is confirmed.
- "Get directions" is a link to a map, and "Download the ticket" is a link with `download`.

**States**
- **Working:** `TEDxStage.morph(btn, promise, { doneLabel })` turns the button into a ring, and then shows a tick and the result for 1.4 seconds.
- **Failed:** the button moves from side to side once and returns to normal. Explain what happened beside it in a `.tx-btnnote`.
- **Cannot be used:** set `disabled` and say why in a `.tx-btnnote` linked with `aria-describedby`. In a form, leave the button active and show what is missing when it is pressed.

**Sizes:** `--lg` (56px) is for the hero only, the standard is 48px, and `--sm` (36px) is for actions inside a component. `--block` fills the width, and `--icon` is square. An icon button always needs an `aria-label`, and `data-tip` shows the same words on hover.

**Labels** are in sentence case, begin with a verb and have two to four words, such as "View the programme". Never write "Click here" or "Submit", and never use an exclamation mark.

**Keyboard:** Tab reaches each button, and Enter or Space presses it. A busy button keeps the focus and ignores further presses. In the calendar menu, the arrow keys move and Escape closes it.
