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

## Working markup

```html
<style>
.demo-pic { display: grid; justify-items: center; gap: 8px; padding: 56px 16px 24px; text-align: center; }
.demo-pic .tx-dotpic { width: 132px; margin-bottom: 36px; }
.demo-pic h3, .demo-pic p { margin: 0; }
.demo-icons { display: none; }
</style>
<div class="tx-frame">
  <div class="tx-card demo-pic">
    <div class="tx-dotpic" id="art"></div>
    <h3 class="tx-h" id="name">Reminders</h3>
    <p class="tx-cap">The same dots move from one picture to the next.</p>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="next">Next picture</button>
    <button class="tx-btn tx-btn--quiet" type="button" id="pulse">Send a ripple</button>
    <button class="tx-btn tx-btn--quiet" type="button" id="done">Finish</button>
  </div>
  <div class="demo-icons"><div id="i-bell"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/></svg></div><div id="i-calendar"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2v3"/><path d="M16 2v3"/><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/></svg></div><div id="i-map-pin"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/></svg></div><div id="i-mail"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/><rect x="2" y="4" width="20" height="16" rx="2"/></svg></div></div>
</div>
<script>
var list = [['bell', 'Reminders', 'swing'], ['calendar', 'Dates', 'float'], ['map-pin', 'Venue', 'float'], ['mail', 'Email', 'breathe']], at = 0;
var title = document.getElementById('name'), art = TEDxStage.dotShape('#art', { picture: '#i-bell svg', motion: 'swing' });
document.getElementById('next').onclick = function () { at = (at + 1) % list.length; art.show('#i-' + list[at][0] + ' svg', list[at][2]); title.textContent = list[at][1]; };
document.getElementById('pulse').onclick = function () { art.pulse(); };
document.getElementById('done').onclick = function () { art.show('done'); title.textContent = 'Everything is set'; };
</script>
```
