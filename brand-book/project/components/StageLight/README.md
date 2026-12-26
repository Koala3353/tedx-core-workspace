# StageLight

The stage light is the background for principal moments. It is a rendered picture of a real arrangement: one lamp, a black drape, dark boards and the round red carpet. There is a dark picture and a lit one, so when the light strikes, the whole room changes with it.

**What you provide:** a positioned container with the `tx-stage` class and a height or an aspect ratio. Call `TEDxStage.stageLight(el, options)`. Your content sits on top, while the light sits behind it and is hidden from screen readers. The pictures are in the `stage` folder next to `stage.css`, so copy that folder with it.

**Variations**
- **Steady** (no options): the lit stage, for a hero or a ticket page.
- **Strike** (`strike: true`): the lamp flickers once and comes on. Call `strike()` on the returned object to play it again.
- **Breathe** (`breathe: true`): the light changes slowly over 7 seconds, which suits pages that stay open, such as a livestream.
- **Swing** (`swing: true`): the lamp searches from side to side. Use it only for a page that cannot be found.
- **Follow** (`follow: true`): the lamp turns toward the pointer. Use it on one hero per site at most.
- **Dim** (`dim: true`): the lamp falters and settles low. Use it only for errors and lost connections.
- **Microphone** (`scene: 'mic'`): a closer view with a microphone and a stool, for empty states.

**Rules**
- Use one stage light in each view.
- Keep text short, and pass `veil: true` when text or a card sits over the beam. The veil darkens the picture so that white text stays readable.
- Never place the logo on it, because TED permits the logo only on solid black or white.
- The carpet is the only red in the picture, so the primary button remains the only red control.
- The light pauses when it is off screen or when the tab is hidden.

**Reduced motion:** the stage is shown lit and still. Follow and Swing do not move.
