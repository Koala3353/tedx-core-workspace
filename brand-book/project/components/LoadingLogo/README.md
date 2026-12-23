# Loading logo

The loading logo is the same loader the Core Workspace shows while a page gets its data: the lockup comes into focus behind a soft wipe, a red glow warms behind the x, and then a band of light passes over the artwork every few seconds until the content is ready.

Use it wherever people wait for more than about half a second, such as the first load of the site, a section that fetches speakers, or the moment after someone submits the sign-up form. For waits that are shorter than that, use a skeleton instead, because a logo that flashes for a moment feels like a glitch.

**What you provide:** a `div` with `tx-loader` that holds the lockup (`.tx-logo` with both images), then call `TEDxStage.loader(el, { label, short })`. It returns `replay()` and `done()`, and `done()` crossfades the loader out while the lockup eases toward the viewer, then removes it. Add `tx-loader--sm` inside cards, `tx-loader--lg` on a full stage, and `tx-loader--cover` to lay it over a section while that section loads.

**Rules**
- Use the supplied artwork only, because the loader animates the logo as it is and never redraws or recolours it.
- Play the full version on the first load and `short: true` after that, so people who come back are not held up.
- Always give a label that says what is loading, such as "Loading speakers", since screen readers announce it.
- Never hold content back to finish the animation. Call `done()` as soon as the data arrives, and the crossfade takes care of the rest.
- On a stage, it sits on `--stage-black`; in a card or section, it sits on solid black, or on solid white in the light theme, because TED permits the logo on no other ground.

**Reduced motion:** the lockup and label simply fade in, and nothing sweeps, glows or loops.
