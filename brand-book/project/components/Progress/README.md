# Progress

Progress shows how far along something is, with a bar, a ring and a step tracker for forms that take more than one screen.

The bar fills on `spring-soft` and turns green with a tick and the word "Done" when it reaches the end. When the length of the wait is unknown, a soft spotlight sweeps across the track instead, the same light that moves across the skeleton. The ring draws its arc while the percentage rolls digit by digit, and the step tracker marks each finished step with a drawn tick and fills the line to the next one.

**What you provide:** a `.tx-prog` with a `.tx-prog__head`, a `[data-prog-val]` value and a `.tx-prog__track[role="progressbar"]` holding `.tx-prog__bar`, or a `.tx-ring` with its SVG and `.tx-ring__digits`. Call `TEDxStage.progress(el).set(0.64)`, and pass `null` for the spotlight sweep. For forms, build an `<ol>` of `.tx-steps__item` blocks under a `.tx-steps__cap` caption and call `TEDxStage.steps(el).go(index)`, which also gives you `.next()` and `.back()`.

**Rules**
- Always label the bar with what is happening, such as "Uploading your photo", and show the number beside it.
- Use the sweep only when you cannot measure progress, and switch to a number as soon as you can.
- The caption reads "Step 2 of 4: Ticket type", so the position never relies on the dots alone. On phones, only the current step keeps its label.
- Progress fills use `inverse`, and completion uses `ok`, so the one red element on the screen stays free for the main action.
- Keep forms to four steps or fewer, and let people go back without losing what they typed.

**Reduced motion:** values land without sliding, the sweep becomes a still, dim bar, and ticks appear without drawing.

_Intentional addition: the portal has no progress bar, ring or step tracker, so we designed these for the public site._
