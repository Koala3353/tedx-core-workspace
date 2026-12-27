# Ticket

The ticket is the confirmation that appears once a registration succeeds. It looks like a printed one: white card with black ink in both themes, the event logo, the name, a short ruled list and a stub with the seat. The perforation is a row of real holes. It rises 24px into place with a slight tilt that straightens over 900ms on `ease-stage`.

**What you provide:** the name, the date, the time the doors open, the venue and the seat. A reference can run up the edge of the stub in `.tx-ticket__serial`. The entry code belongs on the stub, as described below.

**States**
- **With an entry code:** add `tx-ticket--qr` and place the code in the stub as `.tx-ticket__qr`. It is 176px wide, and on phones the stub moves below the ticket so that it never shrinks.
- **On the waiting list:** the stub shows "Waiting list" and the place in line instead of a seat. Leave the entry code out, because this ticket does not open the door.
- **Cancelled:** add `tx-ticket--void`. The details are struck through and the stub says "Cancelled". The logo keeps its full colour, since it may never be altered. Remove the entry code here as well.
- **Printed:** `TEDxStage.printTicket(ticket)` prints the ticket on a page of its own, without the rest of the website.

**Rules:** the card stays pure white, because the logo sits on it. The ticket holds no red apart from the logo, so the page may still have one red button. Show the entrance once only, and never for a cancelled ticket. The code must be made on your server and checked there at the door, because anyone can copy a picture.

**Reduced motion:** the ticket fades in, with no drop or tilt.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<div class="tx-frame" style="max-width:520px;width:100%;box-sizing:border-box">
  <div class="tx-ticket is-new" id="tk">
    <div class="tx-ticket__main"><div class="tx-ticket__logo" role="img" aria-label="TEDxAteneodeManilaU"></div><strong class="tx-ticket__name">Juan dela Cruz</strong><dl class="tx-ticket__rows"><div><dt>Date</dt><dd>Saturday, 17 April 2027</dd></div><div><dt>Doors</dt><dd>1:00 PM</dd></div><div><dt>Venue</dt><dd>Leong Hall, Ateneo de Manila University</dd></div></dl></div>
    <div class="tx-ticket__stub"><span><small>Seat</small><b>B14</b></span><span class="tx-ticket__serial" aria-hidden="true">ADMU-2714</span></div>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Replay</button>
  <p class="tx-cap" style="margin-top:20px">With the entry code, and a button to print it</p>
  <div class="tx-ticket tx-ticket--qr" id="qr">
    <div class="tx-ticket__main"><div class="tx-ticket__logo" role="img" aria-label="TEDxAteneodeManilaU"></div><strong class="tx-ticket__name">Juan dela Cruz</strong><dl class="tx-ticket__rows"><div><dt>Date</dt><dd>Saturday, 17 April 2027</dd></div><div><dt>Doors</dt><dd>1:00 PM</dd></div><div><dt>Venue</dt><dd>Leong Hall, Ateneo de Manila University</dd></div></dl></div>
    <div class="tx-ticket__stub"><img class="tx-ticket__qr" src="[Address of the entry code]" width="176" height="176" alt="Entry code. If it does not load, give your name at the door."><span><small>Seat</small><b>B14</b></span></div>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="print" style="justify-self:center">Print this ticket</button>
  <p class="tx-cap" style="margin-top:20px">On the waiting list</p>
  <div class="tx-ticket tx-ticket--wait">
    <div class="tx-ticket__main"><div class="tx-ticket__logo" role="img" aria-label="TEDxAteneodeManilaU"></div><strong class="tx-ticket__name">Juan dela Cruz</strong><dl class="tx-ticket__rows"><div><dt>Date</dt><dd>Saturday, 17 April 2027</dd></div><div><dt>Doors</dt><dd>1:00 PM</dd></div><div><dt>Venue</dt><dd>Leong Hall, Ateneo de Manila University</dd></div></dl></div>
    <div class="tx-ticket__stub"><span><small>Waiting list</small><b>12</b></span></div>
  </div>
  <p class="tx-cap" style="margin-top:20px">Cancelled</p>
  <div class="tx-ticket tx-ticket--void">
    <div class="tx-ticket__main"><div class="tx-ticket__logo" role="img" aria-label="TEDxAteneodeManilaU"></div><strong class="tx-ticket__name">Juan dela Cruz</strong><dl class="tx-ticket__rows"><div><dt>Date</dt><dd>Saturday, 17 April 2027</dd></div><div><dt>Doors</dt><dd>1:00 PM</dd></div><div><dt>Venue</dt><dd>Leong Hall, Ateneo de Manila University</dd></div></dl></div>
    <div class="tx-ticket__stub"><span class="tx-ticket__state">Cancelled<small>Not valid for entry</small></span></div>
  </div>
</div>
<script>
document.querySelector('[data-replay]').onclick = function () { var t = document.getElementById('tk'); t.classList.remove('is-new'); void t.offsetWidth; t.classList.add('is-new'); };
document.getElementById('print').onclick = function () { TEDxStage.printTicket('#qr'); };
</script>
```
