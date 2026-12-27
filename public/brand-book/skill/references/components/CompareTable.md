# CompareTable

The comparison table places ticket types side by side, so that people can see the differences before they choose.

On a laptop it is a plain ruled table with one column for each type. On a phone it turns into a list of questions, and each question shows the answer for every type. Nobody has to scroll sideways or remember a column.

**What you provide:** a table with a caption, a `th` for each type and each detail, and a `data-label` on every cell that repeats the name of its type. Keep the `role` attributes, because they preserve the meaning of the table when phones change its layout. No script is needed.

**Rules**
- Compare two or three types. With only one, a sentence is enough.
- Pair every tick or dash with a word, so that the answer never relies on the symbol alone.
- Begin with the price and with who may use the ticket. Then list only the details that differ or that people often ask about.
- Do not mark one type as the best, and never invent a price. Leave "₱000" in place until your team confirms the amount.
- TED limits the price according to the licence, so check the TEDx rules page before a price is published.

**Keyboard:** the table holds no controls, so place the choice of ticket in the form.

**Reduced motion:** there is no motion to remove.

_Intentional addition: the portal has no tickets, so we designed this for the event site._

## Working markup

```html
<div class="tx-frame" style="width:100%;box-sizing:border-box;max-width:760px">
  <table class="tx-compare" role="table">
    <caption>Compare the ticket types</caption>
    <thead role="rowgroup"><tr role="row"><th role="columnheader"><span class="tx-sr">Detail</span></th><th scope="col" role="columnheader">Ticket type one</th><th scope="col" role="columnheader">Ticket type two</th></tr></thead>
    <tbody role="rowgroup">
      <tr role="row"><th scope="row" role="rowheader">Price</th><td role="cell" data-label="Ticket type one"><span class="tx-compare__price">₱000</span></td><td role="cell" data-label="Ticket type two"><span class="tx-compare__price">₱000</span></td></tr>
      <tr role="row"><th scope="row" role="rowheader">Who may use it</th><td role="cell" data-label="Ticket type one">Who this ticket is for</td><td role="cell" data-label="Ticket type two">Who this ticket is for</td></tr>
      <tr role="row"><th scope="row" role="rowheader">A seat for every session</th><td role="cell" data-label="Ticket type one"><span class="tx-compare__yes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>Included</span></td><td role="cell" data-label="Ticket type two"><span class="tx-compare__yes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>Included</span></td></tr>
      <tr role="row"><th scope="row" role="rowheader">Another detail</th><td role="cell" data-label="Ticket type one"><span class="tx-compare__yes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>Included</span></td><td role="cell" data-label="Ticket type two"><span class="tx-compare__no"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/></svg>Not included</span></td></tr>
    </tbody>
  </table>
  <p class="tx-cap">The types, prices and details are placeholders until your team confirms them.</p>
</div>
<script>

</script>
```
