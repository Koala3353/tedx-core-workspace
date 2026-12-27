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

## Working markup

```html
<div class="tx-frame" style="width:100%;max-width:940px;box-sizing:border-box">
  <section class="tx-venue" aria-labelledby="vn">
    <figure class="tx-venue__pic"><img src="stage/seats.webp" width="1600" height="900" alt="[Describe the photograph]"><figcaption>Photograph: [Name]</figcaption></figure>
    <div>
      <h3 id="vn">Leong Hall</h3>
      <address>Ateneo de Manila University<br>Katipunan Avenue, Loyola Heights<br>Quezon City, Philippines</address>
      <div class="tx-venue__acts">
        <a class="tx-btn tx-btn--inverse" href="https://www.google.com/maps/search/?api=1&amp;query=Leong%20Hall%20Ateneo%20de%20Manila%20University" target="_blank" rel="noopener">Open in Maps</a>
        <button class="tx-btn tx-btn--secondary" type="button" id="cp"><span class="tx-swap" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A1.5 1.5 0 0 1 6.5 5H15"/></svg><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span><span class="tx-swap-label"><span>Copy address</span><span>Copied</span></span></button>
      </div>
    </div>
    <dl>
    <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><dt>Arrival</dt><dd>Doors open at 1:00 PM on Saturday, 17 April 2027, and the first talk begins at 2:00 PM.</dd></div>
    <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="4" width="14" height="13" rx="3"/><path d="M5 11h14M8.5 21l1.5-4M15.5 21L14 17"/></svg><dt>Public transport</dt><dd><span class="tx-tbc">To be confirmed</span> Name the nearest station and the walking time from the gate.</dd></div>
    <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 16v-4l2-5h12l2 5v4zM4 12h16"/><circle cx="8" cy="16.5" r="1.5"/><circle cx="16" cy="16.5" r="1.5"/></svg><dt>Parking</dt><dd><span class="tx-tbc">To be confirmed</span> State which gate to use and whether a pass is required.</dd></div>
    <div><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="4.5" r="1.8"/><path d="M11 8v6h5l2.5 5M11 10.5h4M8.5 11.5a5 5 0 1 0 6 7"/></svg><dt>Access</dt><dd><span class="tx-tbc">To be confirmed</span> Describe step-free entry, seating for wheelchair users and sign language interpretation.</dd></div>
    </dl>
  </section>
</div>
<script>
TEDxStage.copyButton('#cp', 'Leong Hall, Ateneo de Manila University, Katipunan Avenue, Loyola Heights, Quezon City, Philippines', { said: 'The address has been copied.' });
</script>
```
