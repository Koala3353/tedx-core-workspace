# VenueBlock

The venue block gives the address, the way there, arrival times and access information in one place.

The address and its two actions sit on the left, and a ruled list of practical details sits on the right. On phones they stack in that order. "Open in Maps" is a plain link, so no map loads on the page and no visitor is tracked, while "Copy address" turns into a tick once the address is copied.

**What you provide:** the address, a map link, and a `dt` and `dd` for each detail. For the copy button, call `TEDxStage.copyButton(btn, address, { said: 'The address has been copied.' })`.

**Rules**
- Always include access information, because some visitors decide whether to attend from that line alone.
- Mark anything unconfirmed with `.tx-tbc` and never guess it. Remove every such mark before the page is published.
- Write times in Manila time, and state the day in full.
- If you add a photograph of the venue, keep it clear of text and credit the photographer beside it.

**Keyboard:** Tab reaches the map link and then the copy button, and the result of copying is announced.

**Reduced motion:** the copy icon changes without the spring.

_Intentional addition: the portal has no venue page, so we designed this for the public site._
