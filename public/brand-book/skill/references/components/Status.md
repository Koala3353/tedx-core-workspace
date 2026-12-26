# Status

A status states where something stands, as a word with a small mark beside it. It is set in Inter 500 at 14px directly on the page, with no filled shape behind it, so a list of them stays calm.

**What you provide:** one to three words, plus either the dot or a 16px icon with a 1.8 stroke. The forms are `--live` (a red dot, for open now or on stage now), `--ok`, `--warn`, `--info`, plain and `--line` (muted, for something that is over).

**Rules**
- Only the mark carries colour. The words stay in the text colour, so every status is easy to read.
- Colour never carries meaning alone, so there is always a word.
- The dot fades slowly only while something really is live, and it is still under reduced motion.
- Never add a background, a border or a full pill.

## Working markup

```html
<style>.demo{margin:0;border-top:1px solid var(--line-strong)}.demo>div{display:grid;grid-template-columns:minmax(150px,200px) 1fr;gap:16px;align-items:baseline;padding:14px 0;border-bottom:1px solid var(--line)}.demo dd{margin:0;color:var(--muted);font-size:.9375rem}
</style>
<div class="tx-frame" style="max-width:640px;width:100%;box-sizing:border-box"><dl class="demo">
  <div><dt><span class="tx-status tx-status--live"><span class="tx-status__dot"></span>Registration open</span></dt><dd>A visitor can still register for a seat.</dd></div>
  <div><dt><span class="tx-status tx-status--ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.6"/></svg>Confirmed</span></dt><dd>A registration has been received and a seat is held.</dd></div>
  <div><dt><span class="tx-status tx-status--warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>Closing soon</span></dt><dd>Fewer places or little time remain.</dd></div>
  <div><dt><span class="tx-status tx-status--info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>Livestream, 2:00 PM</span></dt><dd>The talk is also shown online at a set time.</dd></div>
  <div><dt><span class="tx-status">Sold out</span></dt><dd>Every seat has been taken.</dd></div>
  <div><dt><span class="tx-status tx-status--line">Past event</span></dt><dd>The event has already taken place.</dd></div>
</dl></div>
<style>.demo{margin:0;border-top:1px solid var(--line-strong)}.demo>div{display:grid;grid-template-columns:minmax(150px,200px) 1fr;gap:16px;align-items:baseline;padding:14px 0;border-bottom:1px solid var(--line)}.demo dd{margin:0;color:var(--muted);font-size:.9375rem}</style>
```
