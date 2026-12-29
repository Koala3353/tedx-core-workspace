# Particle loader

One family of red and white dots covers every wait. The largest is a ring that gathers in the centre and turns while the next page or a section opens. It is the loader of the core team dashboard, and its dots are the same ones that finish **Slide to confirm**.

| What is loading | Use |
|---|---|
| The whole site, on the first visit | **Loading logo** |
| The next page | `pageLoader()`, the ring in the centre of the screen |
| A list or a section | `sectionLoader()`, the ring in the space that the content will fill |
| One or two rows | `sectionLoader(el, { rows: 1 })`, a short wave of dots |
| A line of text or a field | `<span class="tx-dotring" aria-hidden="true"></span>`, which takes the size and colour of the text |
| A button or a toast | Built in, so nothing needs to be added |

**Over a page:** create one with `var loader = TEDxStage.pageLoader({ label })`, call `loader.start()` when someone selects a link, and call `loader.stop()` when the new page is ready. Pass `within` to cover one section, which needs `position: relative`.

- A page that opens within 180ms never shows it, and once it appears it stays for at least 360ms. It therefore never flickers, so call `start()` every time and let the helper decide.
- Pass `icon` with a line icon from the **SVG library**, and the ring turns into the icon of the page that is opening whenever the wait lasts longer than 1.3 seconds.
- The page behind dims a little, and it still accepts taps, so a visitor may change their mind.

**In a list or a section:** call `var wait = TEDxStage.sectionLoader(el, { rows: 5, label: 'Loading the tasks' })` on an empty element, and then `wait.done()` before the content is added. It waits 300ms before it draws anything, and it holds the space open so that nothing jumps.

**On an error page:** pass `mood: 'broken'` to `particles()` when something failed, or `mood: 'lost'` when the page does not exist. Hide the label with `label: false` and write the message beside it.

**Inside an element:** call `TEDxStage.particles(el, { label })` on an empty element, and then `done()` when the content arrives. Add `tx-ptc--sm` (64px) for a card or `tx-ptc--lg` (200px) for an empty page. The label is shown below the ring, and `label: false` hides it from sight while screen readers still announce the wait.

**Rules**
- Show one large ring at a time, always in the centre of what is loading.
- The dots are the accent red with a few in the text colour. Never recolour them, add a glow or place the logo inside the ring.
- Only the button that was pressed shows its loader. The others wait without one.
- Never keep it on screen for effect. It disappears as soon as the content is ready.

**Reduced motion:** the ring appears complete and stands still.
