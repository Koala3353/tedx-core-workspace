# Ticket

The ticket is the confirmation that appears once a sign-up succeeds: a raised card with two punched notches and a perforated red stub carrying the seat. It drops in from 24px below with a slight tilt that straightens over 900ms on `ease-stage`.

**What you provide:** the name, the date and time, the venue, and the seat or ticket code. If there is a QR code, put it on the main part at no less than 160px, with a "Save to phone" action under the ticket.

**Rules:** the stub is the one red fill on this view, so the actions under it are secondary or quiet. Do not drop it in twice.

**Reduced motion:** the ticket fades in, with no drop or tilt.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<div class="tx-frame" style="max-width:460px">
  <div class="tx-ticket is-new" id="tk">
    <div class="tx-ticket__main"><span class="tx-cap">Your seat is reserved</span><strong style="font-family:var(--font-display);font-size:20px;letter-spacing:-0.02em">Juan dela Cruz</strong><span style="color:var(--ink-2);font-size:14px">Saturday, 17 April 2027, 1:00 PM</span><span style="color:var(--muted);font-size:13px">Leong Hall, Ateneo de Manila University</span></div>
    <div class="tx-ticket__stub" aria-label="Seat B 14"><span><small>SEAT</small><b>B14</b></span></div>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Replay</button>
</div>
<script>
document.querySelector('[data-replay]').onclick = function () { var t = document.getElementById('tk'); t.classList.remove('is-new'); void t.offsetWidth; t.classList.add('is-new'); };
</script>
```
