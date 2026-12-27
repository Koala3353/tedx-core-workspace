# Page header

The page header states where the reader is, what the state is and what they can do. The same block opens every page, so people learn it once.

**What you provide:** an `h1`, up to four short facts in `.tx-ph__meta`, one sentence in `.tx-ph__say`, and the page actions in `.tx-ph__acts`. Add `.tx-ph__back` only when the page belongs to another one, and name that page.

**Rules**
- Page actions are secondary. The red button belongs to the next step on the page, not to the header.
- A late date is amber and says how late it is.
- `.tx-sect` titles each section below, with an optional count and one link on the right.

## Working markup

```html
<div class="tx-frame" style="gap:36px;width:100%;max-width:760px;box-sizing:border-box">
  <header class="tx-ph">
    <a class="tx-ph__back" href="#"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg>Deliverables</a>
    <div class="tx-ph__row"><h1>Venue floor plan</h1><div class="tx-ph__acts"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z"/><path d="m15 5 4 4"/></svg>Edit</button><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>Copy link</button></div></div>
    <ul class="tx-ph__meta"><li><span class="tx-status tx-status--info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>In progress</span></li><li class="is-late"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>Two days late</li><li><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/></svg>Bea Navarro</li></ul>
    <p class="tx-ph__say">This plan shows where people enter, sit and queue on the day.</p>
  </header>
  <div class="tx-sect"><h2>Tasks<small>5</small></h2><a href="#">See all</a></div>
</div>
<script>document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */</script>
```
