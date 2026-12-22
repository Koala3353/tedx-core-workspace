# Card

Cards are surfaces that each group one idea. `.tx-card` uses s1, `r-lg` 14px and `e1`, while `.tx-card--raised` uses s2 and `e2`. Add `.tx-card--lift` when the whole card is a link, and it rises 3px on `spring-soft`. `.tx-hero` (s2, `r-xl` 18px, `e3`) carries a soft red light in its top-right corner, and it is used once per page for the most important card.

**What you provide:** the content, which is a heading (`h3`, Inter 700 19px) followed by one or two lines in `ink-2`. Padding is fluid, from 16 to 24px.

**Rules:** use no coloured left borders, no icons in circles above the title and no nested cards. Depth comes from a lighter surface and the 1px top highlight in the shadow, never from borders.

## Working markup

```html
<div class="tx-frame" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
  <div class="tx-card"><h3>Doors open at 1:00 PM</h3><p>Registration takes place in the Leong Hall lobby, where your QR code will be scanned.</p></div>
  <div class="tx-card tx-card--raised tx-card--lift" tabindex="0"><h3>Raised card</h3><p>Use this card for linked content, because it rises 3px under the pointer.</p></div>
  <div class="tx-hero"><span class="tx-status tx-status--live"><span class="tx-status__dot"></span>Registration open</span><h3 style="margin-top:12px">17 April 2027</h3><p>An afternoon programme of eight talks at Leong Hall.</p></div>
</div>
<script>

</script>
```
