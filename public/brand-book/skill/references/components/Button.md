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

## Working markup

```html
<style>
.jobs { width: 100%; max-width: 860px; gap: 0; }
.job { display: grid; grid-template-columns: 168px minmax(0, 1fr); gap: 12px 28px; padding: 22px 0; border-top: 1px solid var(--line); }
.job:first-child { border-top: 0; }
.job h3 { margin: 0; padding-top: 14px; font: 500 0.9375rem/1.4 var(--font-body); color: var(--ink-2); }
.job .tx-row { gap: 12px; justify-content: flex-start; }
@media (max-width: 640px) { .job { grid-template-columns: minmax(0, 1fr); } .job h3 { padding-top: 0; } }
</style>
<div class="tx-frame jobs">
  <section class="job"><h3>On a page</h3><div><div class="tx-row"><button class="tx-btn tx-btn--primary" type="button">Register to attend</button><button class="tx-btn tx-btn--secondary" type="button">View the programme</button><a class="tx-btn tx-btn--quiet tx-btn--arrow" href="#venue">Plan the journey <svg class="tx-btn__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></a></div></div></section>
  <section class="job"><h3>Between the steps of a form</h3><div><div class="tx-actions"><button class="tx-btn tx-btn--quiet tx-btn--arrow tx-btn--back" type="button"><svg class="tx-btn__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>Back</button><button class="tx-btn tx-btn--inverse tx-btn--arrow" type="button">Continue <svg class="tx-btn__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg></button></div></div></section>
  <section class="job"><h3>Smaller jobs inside a form</h3><div><div class="tx-row"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="M12 5v14"/></svg>Add another guest</button><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>Upload a photograph</button><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="code">Send a new code</button><button class="tx-btn tx-btn--quiet tx-btn--sm" type="button">Clear the answers</button></div></div></section>
  <section class="job"><h3>The last step</h3><div><div class="tx-actions"><button class="tx-btn tx-btn--quiet" type="button">Save and finish later</button><button class="tx-btn tx-btn--primary" type="button" id="send">Reserve a seat</button></div><p class="tx-btnnote">The button works while the request is sent, and then confirms it.</p></div></section>
  <section class="job"><h3>After registering</h3><div><div class="tx-row"><button class="tx-btn tx-btn--inverse" type="button" id="cal"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 18h6"/><path d="M16 2v3"/><path d="M19 15v6"/><path d="M21 11.5V5a2 2 0 00-2-2H5a2 2 0 00-2 2v14a2 2 0 002 2h8.3"/><path d="M3 9h18"/><path d="M8 2v3"/></svg>Add to calendar</button><button class="tx-btn tx-btn--secondary" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg>Get directions</button><button class="tx-btn tx-btn--secondary" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/></svg>Download the ticket</button></div></div></section>
  <section class="job"><h3>When it fails, or cannot be used</h3><div><div class="tx-row"><button class="tx-btn tx-btn--secondary" type="button" id="fail">Try a failed request</button><button class="tx-btn tx-btn--secondary" type="button" disabled aria-describedby="why">Seats are full</button></div><p class="tx-btnnote" id="why" role="status">Every seat has been reserved, so registration is closed for now.</p></div></section>
  <section class="job"><h3>Icon only</h3><div><div class="tx-row"><button class="tx-btn tx-btn--secondary tx-btn--icon" type="button" aria-label="Previous speaker" data-tip="Previous speaker"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><button class="tx-btn tx-btn--secondary tx-btn--icon" type="button" aria-label="Next speaker" data-tip="Next speaker"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button><button class="tx-btn tx-btn--secondary tx-btn--icon" type="button" aria-label="Share" data-tip="Share"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/></svg></button><button class="tx-btn tx-btn--secondary tx-btn--icon" type="button" aria-label="Print the ticket" data-tip="Print the ticket"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/></svg></button><button class="tx-btn tx-btn--secondary tx-btn--icon" type="button" aria-label="Close" data-tip="Close"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div></div></section>
  <section class="job"><h3>Sizes</h3><div><div class="tx-row"><button class="tx-btn tx-btn--inverse tx-btn--lg" type="button">Large, 56px</button><button class="tx-btn tx-btn--inverse" type="button">Standard, 48px</button><button class="tx-btn tx-btn--inverse tx-btn--sm" type="button">Small, 36px</button></div></div></section>
</div>
<script>
var S = window.TEDxStage;
function by(id) { return document.getElementById(id); }
/* The waits below only stand in for a real request to your server. */
by('send').onclick = function () { S.morph(this, new Promise(function (r) { setTimeout(r, 1300); }), { doneLabel: 'Seat reserved' }); };
by('fail').onclick = function () { S.morph(this, new Promise(function (r, no) { setTimeout(no, 900); })).catch(function () { by('why').textContent = 'The request could not be sent. Please check your connection and try again.'; }); };
S.resend('#code', { seconds: 30 });
S.addToCalendar('#cal', { title: 'TEDxAteneodeManilaU', start: '2027-04-17T13:00:00+08:00', where: 'Leong Hall, Ateneo de Manila University' });
S.tooltip(document);
</script>
```
