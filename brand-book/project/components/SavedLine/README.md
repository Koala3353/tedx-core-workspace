# SavedLine

The saved line reassures people that a long form is keeping their answers, so they can stop and return without starting again.

It waits until someone pauses, saves the answers through your function, and then shows the time, such as "Saved at 2:14 PM". The word "Saved" appears only after your function succeeds. If saving fails, the line says so and offers "Try again", and it also tries once more by itself when the connection returns.

**What you provide:** an empty `div` near the form, and `TEDxStage.savedLine(el, { form, save, wait, savedAt })`. `save(data)` receives a `FormData` object and must return a promise. `savedAt` shows the time of an earlier save when someone returns.

**Rules**
- Use it only for a form that takes more than about three minutes, such as a speaker application. A short registration does not need it.
- Never report a save that did not happen. If you have no server for drafts, leave this component out.
- Do not keep drafts in the browser of a shared computer, because the next person could read them.
- Give drafts an end date, and mention them in the privacy notice.
- Saving is not sending. Keep the last button of the form, and name its result.

**Keyboard:** the line is announced when it changes, and Tab reaches "Try again" when it appears. Leaving the page with unsaved answers asks for confirmation first.

**Reduced motion:** the small ring turns slowly, and the tick appears at once.

_Intentional addition: the portal saves each change separately, so we designed this for long public forms._
