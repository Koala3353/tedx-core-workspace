# ButtonMotion

Seven small button animations that sit beside the standard button, each one giving a little feedback for a specific job.

The magnetic button drifts a few pixels toward a nearby pointer and springs home when the pointer leaves, and it carries a shine that sweeps across on hover. That pairing is meant for the one red button in a hero. Hold to confirm fills the button while you press and springs back if you let go early, which suits actions that are hard to undo. The copy button swaps its icon for a tick and its label for "Copied", then returns. "Save for later" fills its heart, scatters a small burst of red and white dots and rolls its count. The arrow button nudges its arrow forward on hover, and "Share" springs open into three icon buttons.

**What you provide:** a normal `.tx-btn` with one of these helpers. `TEDxStage.magnetic(btn, { strength, radius })` adds the pull, and `.tx-btn--shine` adds the sweep. `TEDxStage.hold(btn, { ms, onConfirm })` adds hold to confirm, and `TEDxStage.copyButton(btn, text)` expects a `.tx-swap` with two icons and a `.tx-swap-label` with two spans. `TEDxStage.burst(btn)` plays the dots, `.tx-btn--arrow` with a `.tx-btn__arrow` icon adds the nudge, and the share fan is a `.tx-share` with a button and a `.tx-share__menu`.

**Rules**
- Keep exactly one red button in a view. Every other button here is secondary, quiet or inverse.
- Use one effect per button, apart from the hero's magnet and shine, which belong together.
- Hold to confirm is for actions that are hard to undo, such as cancelling a ticket, and it still shows an Undo toast afterwards.
- The copy and save buttons announce their result to screen readers, so the change is never visual only.
- The share fan closes on Escape or a click outside, and focus returns to "Share".

**Keyboard:** every button works with Enter and Space. For hold to confirm, keep the key pressed until the ring closes, and release it early to cancel.

**Reduced motion:** the magnet, shine and burst are off, the hold fill still shows progress, and the icons swap with a fade.

_Intentional addition: the portal has no magnetic, hold or share buttons, so we designed these for the public site._
