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
