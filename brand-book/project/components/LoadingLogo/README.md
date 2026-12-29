# Loading logo

The whole logo stays still above a row of small dots and one line of text that says what is happening. A short red run travels along the dots while the wait is unknown, and the dots fill with red from left to right when the progress is known. It matches the opening screen of the core team dashboard.

Use it wherever people wait for more than about half a second, such as the first load of the site, a section that fetches tasks, or the moment after someone submits a form. For shorter waits use a skeleton, because a logo that appears only for an instant looks like a fault.

**What you provide:** a `div` with `tx-loader` that holds the logo (`.tx-logo` with both images), and then a call to `TEDxStage.loader(el, { label, short })`. Add `tx-loader--sm` inside cards, `tx-loader--lg` on a full page, and `tx-loader--cover` to lay it over a section while that section loads.

**What it returns**
- `say('Loading the programme')` changes the line of text as the work moves on.
- `done()` fades the loader out and removes it. Call it as soon as the data arrives.
- `progress(0.4)` shows a real figure, both as red dots and in the label. Never call it with an estimate.
- `replay()` starts it again.

**Rules**
- The logo is always the complete supplied picture. It is never cropped, masked, covered, wiped on or shown in parts, and it does not move. Only the dots below it move, outside the clear space.
- It sits on solid black, or on solid white in the light theme, because TED permits no other ground.
- Always give a label that says what is loading, such as "Loading your tasks", since screen readers announce it.
- In a space narrower than 160px, or between two pages, use the **Particle loader** instead, because the logo would be too small to read.

**Reduced motion:** the dots stand still and fade gently.
