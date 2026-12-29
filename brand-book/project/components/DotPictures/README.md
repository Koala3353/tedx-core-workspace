# Dot pictures

The dots of the **Particle loader** may also form a picture: any line icon, the turning ring, or the red circle with a white check. When the picture changes, the same dots fly into the next one.

Use it for a moment that deserves attention, such as a step of a welcome tour, the end of a process or the main empty page. Everyday lists use **Empty state** with a line drawing.

**What you provide:** an empty `<div class="tx-dotpic">` and a 24 by 24 line icon from the **SVG library**. Then call `var art = TEDxStage.dotShape(el, { picture: '#icon-bell', motion: 'swing' })`. The picture may be a selector, an `<svg>` element or its markup, or the words `'ring'` and `'done'`.

| Option | Values |
|---|---|
| `motion` | `breathe` (default), `swing` for something that hangs, `float` for something light, `none` |
| `enter` | `gather` comes in from all around (default), and `rise` comes up from below |
| `rest` | Seconds until the picture stands still. Set it for pictures that stay on a page, for example 4 |

- `art.show(picture, motion)` changes the picture.
- `art.pulse()` sends one ripple through it, when something went well.
- The size is the width of `.tx-dotpic`, which is 112px by default. Leave free space of about a third around it.

**Rules**
- Show one dot picture in each view, and never next to a turning ring.
- Write the message in text as well, because the picture is hidden from screen readers.
- Use `'done'` only after the work has really been saved.
- Never form the TEDx logo, its "x" or a letter from dots.
- Never recolour the dots, and never add a glow.

**Reduced motion:** the picture is complete from the start, and it changes at once.
