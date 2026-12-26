# Ticket

The ticket is the confirmation that appears once a registration succeeds. It looks like a printed one: white card with black ink in both themes, the event logo, the name, a short ruled list and a stub with the seat. The perforation is a row of real holes. It rises 24px into place with a slight tilt that straightens over 900ms on `ease-stage`.

**What you provide:** the name, the date, the time the doors open, the venue and the seat. A reference can run up the edge of the stub in `.tx-ticket__serial`. If there is a QR code, place it below the ticket at no less than 160px.

**Rules:** the card stays pure white, because the logo sits on it. The ticket holds no red apart from the logo, so the page may still have one red button. Show the entrance once only.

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
</div>
<script>
document.querySelector('[data-replay]').onclick = function () { var t = document.getElementById('tk'); t.classList.remove('is-new'); void t.offsetWidth; t.classList.add('is-new'); };
</script>
```
