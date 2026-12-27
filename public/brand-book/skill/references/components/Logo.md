# Logo

The logo is the official TEDxAteneodeManilaU lockup, with "TEDx" in TED red attached to the event name at the same height and a superscript x. It is supplied artwork (a 2087 by 322 transparent PNG), so never redraw it, retype it, recolour it or set it in a font. Always show the complete picture, including the line "x = independently organized TED event".

**What you provide:** you only need to give it a width. Use the dark-ink file (`tedx-logo-on-dark.png`, white name) on solid black, which includes any `tx-stage`, and use the light-ink file (`tedx-logo-on-light.png`, near-black name) on solid white. The `.tx-logo` wrapper swaps them by `data-theme` and forces the white one inside `.tx-stage`.

**Rules**
- Never crop, mask, cover or fade part of the logo, and never use the "x" or "TEDx" from it alone. This applies to loaders, profile pictures, app icons and thumbnails too, so a square picture shows the whole logo, small, on black.
- The alt text is always `TEDxAteneodeManilaU, x = independently organized TED event`, and the second image is `aria-hidden`.
- The minimum width is 176px on phones and 212px in a header. Clear space on every side is at least as wide as its red "x", as TED's logo guidelines draw it.
- Place it on solid black or solid white only, because TED permits no other ground. Never place it on red, on a photo or inside a badge. The logo itself never moves. In the Title sequence and the Loading logo, only the line below it does.
- Every page that shows the logo also carries the licence line, word for word: "This independent TEDx event is operated under license from TED." Set it in `caption` and `muted`.

## Working markup

```html
<style>.demo-ground { background: #000; } [data-theme="light"] .demo-ground { background: #fff; }
</style>
<div class="tx-frame">
  <div class="tx-row" style="gap:24px;align-items:stretch">
    <div class="tx-card demo-ground" style="flex:1 1 260px;display:grid;gap:12px;place-content:center"><span class="tx-logo" style="width:min(100%,340px)"><img class="tx-logo__dark" src="tedx-logo-on-dark.png" width="2087" height="322" alt="TEDxAteneodeManilaU, x = independently organized TED event"><img class="tx-logo__light" src="tedx-logo-on-light.png" width="2087" height="322" alt="" aria-hidden="true"></span><p class="tx-cap">Follows the theme</p></div>
    <div class="tx-stage" style="flex:1 1 260px;border-radius:var(--r-lg);padding:24px;display:grid;gap:12px;place-content:center"><span class="tx-logo" style="width:min(100%,340px)"><img class="tx-logo__dark" src="tedx-logo-on-dark.png" width="2087" height="322" alt="TEDxAteneodeManilaU, x = independently organized TED event"><img class="tx-logo__light" src="tedx-logo-on-light.png" width="2087" height="322" alt="" aria-hidden="true"></span><p class="tx-cap">Always the white name, on black</p></div>
  </div>
  <p class="tx-license">This independent TEDx event is operated under license from TED.</p>
</div>
<script>

</script>
```
