# Dialog

The dialog puts one focused task or decision in front of the page, and it comes in three forms: a modal, an alert dialog and a sheet.

All three use the native `<dialog>` element. The scrim fades in over 240ms with a slight blur, while a modal panel rises from 8px and scale 0.96 into focus on `spring-soft`. The alert dialog is the confirm step before something that cannot be undone, such as cancelling a ticket, and the sheet slides up from the bottom on phones and in from the right on laptops. While any of them is open, focus stays inside, the page behind cannot scroll, and Escape closes it and hands focus back to the button that opened it.

**What you provide:** a `<dialog class="tx-dlg">` with `aria-labelledby` and a `.tx-dlg__panel` inside it, which holds `.tx-dlg__title`, `.tx-dlg__text`, an optional `.tx-dlg__body` and a `.tx-dlg__foot` for the buttons. Add `role="alertdialog"` for a confirm step, or `tx-dlg--sheet` and a `.tx-dlg__grab` handle for a sheet. Call `TEDxStage.dialog(el).open()` and `.close(value)`, or `TEDxStage.sheet(el)` with the same methods. Any button with `data-close="value"` closes it, and the dialog fires `tx-close` with that value in `event.detail`.

**Rules**
- The title names the task in sentence case, and the text says what happens next in one or two full sentences.
- In an alert dialog, the safe choice comes first and takes focus, and the confirm is a secondary button that names the outcome, such as "Cancel registration". It never says "Yes" or "OK", and the scrim does not close it.
- A modal or sheet can hold one red primary action, which then is the only red thing in view.
- On phones the footer buttons stack full width in reverse order, so the button on the right sits on top, and a sheet can be dragged down by its handle to close.
- Keep dialogs rare. If the task fits on the page, put it on the page.

**Keyboard:** focus moves into the dialog when it opens and stays there. Escape closes it, and focus returns to the button that opened it.

**Reduced motion:** the scrim and panel fade in and out in place, with no rise, scale or slide.

_Intentional addition: the portal has no shared dialog or sheet, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame">
  <p class="tx-cap">Each one traps focus, closes with Escape and hands focus back to the button that opened it.</p>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="o1">Edit the badge name</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="o3">Select a volunteer shift</button>
    <button class="tx-btn tx-btn--quiet" type="button" id="o2">Cancel registration</button>
  </div>
</div>

<dialog class="tx-dlg" id="d1" aria-labelledby="d1t" aria-describedby="d1d">
  <form class="tx-dlg__panel" id="d1f" novalidate>
    <button class="tx-dlg__x" type="button" data-close aria-label="Close this window"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <h2 class="tx-dlg__title" id="d1t">Change the name on your badge</h2>
    <p class="tx-dlg__text" id="d1d">This name will be printed on your badge, so please enter it as it should appear.</p>
    <div class="tx-dlg__body">
      <div class="tx-field"><label for="bn">Name on your badge</label><input class="tx-input" id="bn" value="Andrea Santos" autocomplete="name" data-autofocus></div>
    </div>
    <div class="tx-dlg__foot">
      <button class="tx-btn tx-btn--quiet" type="button" data-close>Keep it as is</button>
      <button class="tx-btn tx-btn--primary" type="submit">Save the name</button>
    </div>
  </form>
</dialog>

<dialog class="tx-dlg" id="d2" role="alertdialog" aria-labelledby="d2t" aria-describedby="d2d">
  <div class="tx-dlg__panel">
    <span class="tx-dlg__mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 4.2 2.9 17.1A2 2 0 0 0 4.6 20h14.8a2 2 0 0 0 1.7-2.9L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4M12 16.8v.1"/></svg></span>
    <h2 class="tx-dlg__title" id="d2t">Cancel your registration</h2>
    <p class="tx-dlg__text" id="d2d">If you cancel, seat F12 will be offered to the next person on the waitlist, and this action cannot be reversed.</p>
    <div class="tx-dlg__foot">
      <button class="tx-btn tx-btn--inverse" type="button" data-close="keep" data-autofocus>Keep registration</button>
      <button class="tx-btn tx-btn--secondary" type="button" data-close="cancel-ticket">Cancel registration</button>
    </div>
  </div>
</dialog>

<dialog class="tx-dlg tx-dlg--sheet" id="d3" aria-labelledby="d3t" aria-describedby="d3d">
  <form class="tx-dlg__panel" id="d3f" novalidate>
    <div class="tx-dlg__grab" aria-hidden="true"></div>
    <button class="tx-dlg__x" type="button" data-close aria-label="Close this panel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <h2 class="tx-dlg__title" id="d3t">Select a volunteer shift</h2>
    <p class="tx-dlg__text" id="d3d">Each shift lasts three hours on Saturday, 17 April 2027, and full details are sent by email the day before.</p>
    <fieldset class="tx-dlg__body" style="border:0;padding:0;margin-inline:0">
      <legend class="tx-sr">Volunteer shifts</legend>
      <label class="tx-check"><input type="radio" name="shift" value="Registration desk, 11:00 AM to 2:00 PM" checked><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Registration desk, 11:00 AM to 2:00 PM</span></label>
      <label class="tx-check"><input type="radio" name="shift" value="Ushering in Leong Hall, 1:00 PM to 4:00 PM"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Ushering in Leong Hall, 1:00 PM to 4:00 PM</span></label>
      <label class="tx-check"><input type="radio" name="shift" value="Speaker green room, 2:00 PM to 5:00 PM"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Speaker green room, 2:00 PM to 5:00 PM</span></label>
      <label class="tx-check"><input type="radio" name="shift" value="Clean-up crew, 5:00 PM to 8:00 PM"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Clean-up crew, 5:00 PM to 8:00 PM</span></label>
    </fieldset>
    <div class="tx-dlg__foot"><button class="tx-btn tx-btn--primary tx-btn--block" type="submit">Confirm shift</button></div>
  </form>
</dialog>

<script>
var S = window.TEDxStage;
var d1 = S.dialog('#d1'), d2 = S.dialog('#d2'), d3 = S.sheet('#d3');
document.getElementById('o1').onclick = function () { d1.open(this); };
document.getElementById('o2').onclick = function () { d2.open(this); };
document.getElementById('o3').onclick = function () { d3.open(this); };
document.getElementById('d1f').onsubmit = function (e) {
  e.preventDefault(); var v = document.getElementById('bn');
  if (!v.value.trim()) { S.nudge(v); v.setAttribute('aria-invalid', 'true'); v.focus(); return; }
  v.removeAttribute('aria-invalid'); d1.close('save');
  S.toaster.success('Your badge will read ' + v.value.trim() + '.');
};
document.getElementById('d2').addEventListener('tx-close', function (e) {
  if (e.detail === 'cancel-ticket') S.toaster.info('Your registration is cancelled, and seat F12 has been released to the waitlist.');
});
document.getElementById('d3f').onsubmit = function (e) {
  e.preventDefault(); var c = this.querySelector('input[name="shift"]:checked');
  d3.close('save'); S.toaster.success('You are down for ' + c.value + '.');
};
</script>
```
