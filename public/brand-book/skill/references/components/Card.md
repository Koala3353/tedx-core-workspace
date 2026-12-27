# Card

Cards are surfaces that each group one idea. `.tx-card` uses s1, `r-lg` 20px and `e1`, while `.tx-card--raised` uses s2 and `e2`. Add `.tx-card--lift` when the whole card is a link, and it rises 3px on `spring-soft`. `.tx-hero` (s2, `r-xl` 28px, `e2`) is the main card, once on a page, for the thing that matters most now.

**What you provide:** the content, which is a heading (`h3`, Inter 700 19px) followed by one or two lines in `ink-2`. Padding is fluid, from 16 to 24px.

**Rules:** use no coloured left borders, no icons in circles above the title and no nested cards. Surfaces are one flat colour, with no gradients or tinted corners. Depth comes from a lighter surface and the 1px top highlight in the shadow, never from borders.

## Working markup

```html
<div class="tx-frame" style="gap:16px;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));width:100%;max-width:760px;box-sizing:border-box">
  <div class="tx-hero" style="grid-column:1/-1"><h3 style="font-size:1.5rem">Due tomorrow: the venue floor plan</h3><p>You started this on Tuesday, and two people have commented since.</p><p style="margin-top:18px"><button class="tx-btn tx-btn--primary" type="button">Continue</button></p></div>
  <div class="tx-card"><h3>What counts as done</h3><p>The lead head has reviewed the plan, and it is in the team folder.</p></div>
  <a class="tx-card tx-card--raised tx-card--lift" href="#" style="color:inherit;text-decoration:none"><h3>Files and links</h3><p>This raised card is for linked content, because it rises slightly under the pointer.</p></a>
</div>
<script>document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */</script>
```
