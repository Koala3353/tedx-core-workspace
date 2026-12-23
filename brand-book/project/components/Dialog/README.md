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
