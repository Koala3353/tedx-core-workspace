# RegistrationStatus

This block tells visitors whether they can register, and it always offers the action that suits the moment.

It holds five prepared messages: opening soon, open, few seats left, waiting list and closed. Only one is shown at a time. The helper chooses it from the dates and from the seats that remain, so the message changes by itself at the right minute.

**What you provide:** the five messages in their `data-when` blocks, then `TEDxStage.registrationStatus(el, { opens, closes, left, few, waitlist, onChange })`. `left` is the number of seats from your server, and `few` is the number at which the third message appears, which is 10 unless you change it. Any element with `data-left` shows the number, such as "6 seats". Call `update({ left })` when the number changes, or pass `state` to choose a message yourself.

**Rules**
- Show the real number of seats or none at all. A false shortage misleads people, and they stop believing the page once they notice it.
- Check the state again on the server when a registration arrives, because a page may have been open for an hour.
- Pass `waitlist: false` when there is no waiting list, so that a full event shows the closed message.
- Write the opening time in Manila time, and include `+08:00` in the dates that you pass.
- Only the "open" and "few" messages have a red button.

**Keyboard:** the only stop is the button of the message that is shown. A change is announced with its heading.

**Reduced motion:** the message changes in place.

_Intentional addition: the portal has no public registration, so we designed this for the event site._

## Working markup

```html
<div class="tx-frame" style="width:100%;box-sizing:border-box;max-width:760px;gap:24px">
  <section class="tx-reg" id="reg" data-state="open" aria-label="Registration">
    <div data-when="soon"><h3>Registration opens soon</h3><p>Registration opens on <span class="tx-tbc">date to be confirmed</span>. Each registration covers one seat.</p><div class="tx-reg__go"><a class="tx-btn tx-btn--secondary" href="#">Read about the event</a></div></div>
    <div data-when="open"><h3>Registration is open</h3><p>Seats are given in the order in which registrations arrive.</p><div class="tx-reg__go"><a class="tx-btn tx-btn--primary" href="#">Register to attend</a></div></div>
    <div data-when="few"><h3>Only <span data-left>a few seats</span> left</h3><p>Once these are taken, new registrations join the waiting list.</p><div class="tx-reg__go"><a class="tx-btn tx-btn--primary" href="#">Register to attend</a></div></div>
    <div data-when="waitlist"><h3>Every seat is taken</h3><p>You may still join the waiting list. If a seat becomes free, we will write to you in the order in which people joined.</p><div class="tx-reg__go"><a class="tx-btn tx-btn--inverse" href="#">Join the waiting list</a></div></div>
    <div data-when="closed"><h3>Registration has closed</h3><p>Thank you for your interest. The talks will be published after the event.</p><div class="tx-reg__go"><a class="tx-btn tx-btn--secondary" href="#">Read about the talks</a></div></div>
  </section>
  <div class="tx-filter" role="group" aria-label="Choose a state to preview" style="justify-content:center"><button type="button" data-s="soon">Opening soon</button><button type="button" data-s="open">Open</button><button type="button" data-s="few">Few seats left</button><button type="button" data-s="waitlist">Waiting list</button><button type="button" data-s="closed">Closed</button></div>
</div>
<script>
/* On your page, the state follows from the dates and the seats:
   TEDxStage.registrationStatus('#reg', { opens: '2027-02-01T09:00:00+08:00', closes: '2027-04-10T23:59:00+08:00', left: seatsFromYourServer }); */
var reg = TEDxStage.registrationStatus('#reg', { state: 'open', left: 6 }), choices = document.querySelectorAll('[data-s]');
function choose(s) { reg.update({ state: s }); choices.forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.s === s)); }); }
choices.forEach(function (b) { b.onclick = function () { choose(b.dataset.s); }; }); choose('open');
document.getElementById('reg').addEventListener('click', function (e) { if (e.target.closest('a')) e.preventDefault(); }); /* preview only */
</script>
```
