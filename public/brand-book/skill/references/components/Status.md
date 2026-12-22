# Status

The status label is 26px tall, in Inter 600 13px that states where something stands. Its tones are `--live` (a red tint with a pulsing dot, for open now or on stage now), `--ok`, `--warn`, `--info`, neutral and `--line` (outlined).

**What you provide:** one to three words, plus either a 14px icon (stroke 2.2) or the dot.

**Rules:** colour never carries meaning alone, so there is always a word, and success and warning also have distinct icons. Danger is never a red fill, because red as a fill belongs to the primary button. The live dot pulses only while something really is live.

## Working markup

```html
<div class="tx-frame"><div class="tx-row">
  <span class="tx-status tx-status--live"><span class="tx-status__dot"></span>Registration open</span>
  <span class="tx-status tx-status--ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.6"/></svg>Confirmed</span>
  <span class="tx-status tx-status--warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>12 seats left</span>
  <span class="tx-status tx-status--info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>Livestream, 2:00 PM</span>
  <span class="tx-status">Sold out</span>
  <span class="tx-status tx-status--line">Past event</span>
</div></div>
<script>

</script>
```
