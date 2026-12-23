# TearTicket

This is the Ticket with a stub that tears away along its perforation. The stub turns from its lower corner as it is dragged, and once it has been pulled 72px it comes free and rests beside the ticket, with the seat still readable. If it is released earlier, it returns to its place.

**What you provide:** the markup of the Ticket component, a button, and `TEDxStage.tearTicket(el, { button, onTear })`. The function returns `tear()` and `reset()`. Use `onTear` to record the check-in and to state the result in an element with `role="status"`.

**Rules**
- Always include the button, because dragging is not possible for everyone.
- Use it for one meaningful moment, such as checking in at the door. Tearing is presented as final, so never use it for something that people may wish to undo.
- If the check-in has to reach a server, wait for the reply before stating that it succeeded, and call `reset()` with an explanation if it fails.
- The stub is the one red fill in the view, so the button beside it is secondary.

**Keyboard:** Tab reaches the button, and Enter tears the stub, so dragging is never required. The button keeps the focus afterwards.

**Reduced motion:** the stub moves to its torn position at once, without turning on the way.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<div class="tx-frame" style="max-width:480px">
  <div class="tx-ticket" id="tk">
    <div class="tx-ticket__main"><span class="tx-cap" id="cap">Admit one</span><strong style="font-family:var(--font-display);font-size:20px;letter-spacing:-0.02em">Juan dela Cruz</strong><span style="color:var(--ink-2);font-size:14px">Saturday, 17 April 2027, 1:00 PM</span><span style="color:var(--muted);font-size:13px">Leong Hall, Ateneo de Manila University</span></div>
    <div class="tx-ticket__stub"><span><small>SEAT</small><b>B14</b></span></div>
  </div>
  <div class="tx-row" style="justify-content:center"><button class="tx-btn tx-btn--secondary" type="button" id="tear">Tear off the stub</button><button class="tx-btn tx-btn--quiet" type="button" id="again" hidden>Start again</button></div>
  <p class="tx-hint" id="said" role="status" style="margin:0;text-align:center">Drag the stub to the right, or use the button.</p>
</div>
<script>
var said = document.getElementById('said'), again = document.getElementById('again'), cap = document.getElementById('cap');
var ticket = TEDxStage.tearTicket('#tk', { button: '#tear', onTear: function () {
  cap.textContent = 'Checked in'; again.hidden = false;
  said.textContent = 'Seat B14 is checked in. Please keep the stub until the event ends.';
} });
again.onclick = function () { ticket.reset(); cap.textContent = 'Admit one'; again.hidden = true; document.getElementById('tear').focus(); said.textContent = 'Drag the stub to the right, or use the button.'; };
</script>
```
