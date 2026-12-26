# Card

Cards are surfaces that each group one idea. `.tx-card` uses s1, `r-lg` 14px and `e1`, while `.tx-card--raised` uses s2 and `e2`. Add `.tx-card--lift` when the whole card is a link, and it rises 3px on `spring-soft`. `.tx-hero` (s2, `r-xl` 18px, `e2`) is the main announcement, once on a page, and its picture in `.tx-hero__pic` runs edge to edge above the text.

**What you provide:** the content, which is a heading (`h3`, Inter 700 19px) followed by one or two lines in `ink-2`. Padding is fluid, from 16 to 24px.

**Rules:** use no coloured left borders, no icons in circles above the title and no nested cards. Surfaces are one flat colour, with no gradients or tinted corners. Depth comes from a lighter surface and the 1px top highlight in the shadow, never from borders.

## Working markup

```html
<div class="tx-frame" style="gap:16px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))">
  <div class="tx-hero" style="grid-column:1/-1"><img class="tx-hero__pic" src="stage/stage-wide.webp" width="2000" height="900" alt="An empty stage with a microphone, a stool and the round red carpet"><h3 style="font-size:1.5rem">Saturday, 17 April 2027</h3><p>An afternoon programme of talks at Leong Hall.</p></div>
  <div class="tx-card"><h3>Doors open at 1:00 PM</h3><p>Registration takes place in the Leong Hall lobby, where your QR code will be scanned.</p></div>
  <a class="tx-card tx-card--raised tx-card--lift" href="#venue" style="color:inherit;text-decoration:none"><h3>Venue and directions</h3><p>This raised card is for linked content, because it rises slightly under the pointer.</p></a>
</div>
<script>document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */</script>
```
