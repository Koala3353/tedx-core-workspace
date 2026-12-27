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

## Working markup

```html
<div class="tx-frame">
  <div class="tx-hero" style="display:grid;gap:14px;justify-items:start;padding:28px 24px">
    <h3 class="tx-h" style="font-size:24px">Ideas that stay with you</h3>
    <p style="margin:0;max-width:44ch">The event takes place at Leong Hall on Saturday, 17 April 2027, and presents its talks in one afternoon.</p>
    <button class="tx-btn tx-btn--primary tx-btn--lg tx-btn--shine" type="button" id="magnet">Register to attend</button>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="hold">Hold to cancel registration</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="copy">
      <span class="tx-swap" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
      <span class="tx-swap-label"><span>Copy event link</span><span aria-hidden="true">Copied</span></span>
    </button>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary tx-like" type="button" id="like" aria-pressed="false">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/></svg>
      <span>Save for later</span><span class="tx-like__n" id="like-n"></span>
    </button>
    <a class="tx-btn tx-btn--quiet tx-btn--arrow" href="#programme">View the programme <svg class="tx-btn__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
  </div>
  <div class="tx-share" id="share">
    <button class="tx-btn tx-btn--inverse tx-share__btn" type="button" aria-expanded="false" aria-controls="share-menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Share</button>
    <div class="tx-share__menu" id="share-menu" role="group" aria-label="Share options" hidden>
      <button class="tx-share__item" type="button" style="--i:0" aria-label="Copy link"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg></button>
      <button class="tx-share__item" type="button" style="--i:1" aria-label="Send by email"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M4 7l8 6 8-6"/></svg></button>
      <button class="tx-share__item" type="button" style="--i:2" aria-label="Send as a message"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5c0 4.1-3.6 7.5-8 7.5-1.2 0-2.3-.2-3.3-.6L4 19.5l1.2-3.6A7.2 7.2 0 0 1 4 11.5C4 7.4 7.6 4 12 4s8 3.4 8 7.5z"/></svg></button>
    </div>
  </div>
  <p class="tx-cap">Move the pointer near "Register to attend", and press and hold the cancel button for 1.5 seconds.</p>
</div>
<script>
var S = window.TEDxStage;
S.magnetic('#magnet');
var holdBtn = document.getElementById('hold'), holdLabel = holdBtn.firstChild;
var h = S.hold(holdBtn, { ms: 1500, onConfirm: function () {
  holdLabel.textContent = 'Registration cancelled';
  S.toast('Your registration is cancelled, and the seat has been released.', { action: 'Undo', onAction: function () { h.reset(); holdLabel.textContent = 'Hold to cancel registration'; } });
  setTimeout(function () { h.reset(); holdLabel.textContent = 'Hold to cancel registration'; }, 4200);
} });
S.copyButton('#copy', 'https://tedxateneodemanilau.com/2027');
var likes = 127, like = document.getElementById('like');
S.odometer('#like-n', likes);
like.onclick = function () {
  var on = like.getAttribute('aria-pressed') !== 'true';
  like.setAttribute('aria-pressed', on); likes += on ? 1 : -1; S.odometer('#like-n', likes);
  like.classList.remove('is-pop'); void like.offsetWidth;
  if (on) { like.classList.add('is-pop'); S.burst(like); }
};
var share = document.getElementById('share'), sb = share.querySelector('.tx-share__btn'), menu = document.getElementById('share-menu');
function setShare(open, focusBack) {
  sb.setAttribute('aria-expanded', open); menu.hidden = !open;
  if (open) menu.querySelector('button').focus(); else if (focusBack) sb.focus();
}
sb.onclick = function () { setShare(sb.getAttribute('aria-expanded') !== 'true'); };
share.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && !menu.hidden) { setShare(false, true); return; }
  var items = Array.prototype.slice.call(menu.querySelectorAll('button')), i = items.indexOf(document.activeElement);
  if (i < 0) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); items[(i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length].focus(); }
});
document.addEventListener('pointerdown', function (e) { if (!share.contains(e.target) && !menu.hidden) setShare(false); });
menu.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; setShare(false, true); S.toast(b.getAttribute('aria-label') === 'Copy link' ? 'The event link has been copied.' : 'A draft message has been opened.'); });
</script>
```
