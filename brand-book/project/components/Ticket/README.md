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
