# TitleSequence

The title sequence opens the first visit to the home page. The whole logo appears on solid black, a line of marks below it speaks one phrase from the centre outward, and the marks then settle into a quiet row.

**What you provide:** a container with a height, which the sequence fills, and optionally a `mode`. Call `TEDxStage.boot(el, { mode: 'full' | 'short' })`.

**Timing (full):** the logo fades in complete between 120ms and 640ms. The marks speak from 480ms and rest at about 2.1 seconds. Nothing loops afterwards.

**When**
- Play `full` on the first visit only. Store a flag (`localStorage['tedx-intro-seen']`) and play `short` after that, which shows the logo in 240ms and the marks at rest.
- Never play it on every change of page, and never hold content back for longer than 2 seconds. Fade the container out over 400ms when the page is ready.
- The sequence waits for the logo to load before it starts, and it pauses while the tab is hidden.

**Rules:** the logo is the complete supplied picture throughout. It is never cropped, masked, blurred, enlarged or shown in parts, and nothing else shares its ground.

**Reduced motion:** the logo and the resting marks fade in together.
