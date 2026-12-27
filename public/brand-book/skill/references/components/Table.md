# Table

A table compares several facts about each item. When there is only one fact, use **List**, because it reads more easily on a phone.

**What you provide:** a real `table` inside `.tx-table`, with `scope` on every heading. Add `is-num` to columns of figures, so the digits line up on the right. The wrapper scrolls sideways on narrow screens, so give it `tabindex="0"`, `role="region"` and a name.

**Rules**
- Keep to about five columns, and put the one people look for first.
- Rules separate the rows. Never use stripes or vertical lines.
- A status is a word with a mark, as in **Status**.

## Working markup

```html
<div class="tx-frame" style="width:100%;max-width:720px;box-sizing:border-box"><div class="tx-table" tabindex="0" role="region" aria-label="Who is doing what"><table>
  <thead><tr><th scope="col">Person</th><th scope="col" class="is-num">Open</th><th scope="col" class="is-num">Being checked</th><th scope="col">Status</th></tr></thead>
  <tbody><tr><th scope="row"><span class="tx-table__who"><span class="tx-av tx-av--sm tx-av--none" aria-hidden="true"></span>No one yet</span></th><td class="is-num">2</td><td class="is-num">0</td><td><span class="tx-status tx-status--warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>Needs a person</span></td></tr><tr><th scope="row"><span class="tx-table__who"><span class="tx-av tx-av--sm" style="--h:20" aria-hidden="true">PT</span>Pia Tuazon</span></th><td class="is-num">4</td><td class="is-num">1</td><td><span class="tx-status tx-status--ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>On track</span></td></tr><tr><th scope="row"><span class="tx-table__who"><span class="tx-av tx-av--sm" style="--h:150" aria-hidden="true">MA</span>Migs Alcantara</span></th><td class="is-num">3</td><td class="is-num">1</td><td><span class="tx-status tx-status--ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>On track</span></td></tr><tr><th scope="row"><span class="tx-table__who"><span class="tx-av tx-av--sm" style="--h:265" aria-hidden="true">RS</span>Rico Salvador</span></th><td class="is-num">3</td><td class="is-num">0</td><td><span class="tx-status tx-status--warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>One late</span></td></tr></tbody></table></div></div>
```
