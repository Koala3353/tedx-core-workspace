# Loading logo

The whole logo stays still, and a line of fine marks below it moves as a voice does: it speaks a phrase, pauses, and speaks again until the content is ready. When the length of the wait is known, the marks turn red from left to right instead.

Use it wherever people wait for more than about half a second, such as the first load of the site, a section that fetches speakers, or the moment after someone submits a form. For shorter waits use a skeleton, because a logo that appears only for an instant looks like a fault.

**What you provide:** a `div` with `tx-loader` that holds the logo (`.tx-logo` with both images), and then a call to `TEDxStage.loader(el, { label, short })`. Add `tx-loader--sm` inside cards, `tx-loader--lg` on a full page, and `tx-loader--cover` to lay it over a section while that section loads.

**What it returns**
- `done()` brings the voice to rest, fades the loader out and removes it. Call it as soon as the data arrives.
- `progress(0.4)` shows a real figure, both as red marks and in the label. Never call it with an estimate.
- `replay()` starts it again.

**Rules**
- The logo is always the complete supplied picture. It is never cropped, masked, covered, wiped on or shown in parts, and it does not move. Only the line below it moves, outside the clear space.
- It sits on solid black, or on solid white in the light theme, because TED permits no other ground.
- Always give a label that says what is loading, such as "Loading speakers", since screen readers announce it.
- In a space narrower than 160px, use a loader from **Loaders** instead, because the logo would be too small to read.

**Reduced motion:** the marks stand still at their full shape and fade gently.
