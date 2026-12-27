# List

A list shows items of one kind, one to a row. It is the main way the dashboard shows tasks, requests, people and files.

**What you provide:** a `ul.tx-list`. In each row, `.tx-item` holds a person (`.tx-av`) or an icon (`.tx-item__ic`), a title with one line of detail, and an optional status in `.tx-item__v`. When the row opens something, make the whole `.tx-item` a link and end it with the chevron.

**Rules**
- A row either opens or has one button, placed in `.tx-list__act`. It never holds two competing links.
- The title is what the item is, and the line below says who and when.
- Initials take a hue from `--h`, which only tells people apart and carries no meaning. Use a photograph when there is one.
- On phones the status moves below the title, so long titles keep their width.
- When a list is empty, show **Empty state** instead of an empty box.

## Working markup

```html
<div class="tx-frame" style="gap:32px;width:100%;max-width:640px;box-sizing:border-box">
  <section><div class="tx-sect"><h3>To approve<small>3</small></h3><a href="#">See all</a></div>
  <ul class="tx-list">
    <li><a class="tx-item" href="#"><span class="tx-av" style="--h:20" aria-hidden="true">PT</span><span class="tx-item__t"><b>Rehearsal call times</b><small>Pia Tuazon, due tomorrow</small></span><span class="tx-item__v"><span class="tx-status tx-status--warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>Due soon</span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="tx-item__go"><path d="m9 18 6-6-6-6"/></svg></a></li>
    <li><a class="tx-item" href="#"><span class="tx-av" style="--h:265" aria-hidden="true">RS</span><span class="tx-item__t"><b>Equipment loan for two microphones</b><small>Rico Salvador, waiting two days</small></span><span class="tx-item__v"><span class="tx-status tx-status--info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>Waiting</span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="tx-item__go"><path d="m9 18 6-6-6-6"/></svg></a></li>
    <li><a class="tx-item" href="#"><span class="tx-av" style="--h:150" aria-hidden="true">MA</span><span class="tx-item__t"><b>Posters for the main gate</b><small>Migs Alcantara, no due date</small></span><span class="tx-item__v"><span class="tx-status tx-status--ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>Ready</span></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" class="tx-item__go"><path d="m9 18 6-6-6-6"/></svg></a></li>
  </ul></section>
  <section><div class="tx-sect"><h3>Nobody is doing these<small>2</small></h3></div>
  <ul class="tx-list">
    <li><div class="tx-item"><span class="tx-item__ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5h10"/><path d="M11 12h10"/><path d="M11 19h10"/><path d="M4 4h1v5"/><path d="M4 9h2"/><path d="M6.5 20H3.4c0-1 2.6-1.925 2.6-3.5a1.5 1.5 0 0 0-2.6-1.02"/></svg></span><span class="tx-item__t"><b>Load-in checklist</b><small>Due Wednesday</small></span></div><span class="tx-list__act"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button">Assign<span class="tx-sr"> Load-in checklist</span></button></span></li>
    <li><div class="tx-item"><span class="tx-item__ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7.75" y="2.5" width="8.5" height="19" rx="4.25"/><circle cx="12" cy="8" r="1.75"/><path d="M12 13.5v3"/></svg></span><span class="tx-item__t"><b>Spare batteries and clickers</b><small>No due date</small></span></div><span class="tx-list__act"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button">Assign<span class="tx-sr"> Spare batteries and clickers</span></button></span></li>
  </ul></section>
</div>
<script>document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */</script>
```
