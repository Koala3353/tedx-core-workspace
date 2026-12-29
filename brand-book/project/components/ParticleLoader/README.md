# Particle loader

A ring of small red and white dots gathers in the centre and turns while the next page or a section opens. It is the loader of the core team dashboard, and its dots are the same ones that finish **Slide to confirm**.

Use it when a page change or a section takes a noticeable moment and the layout is not known. When the layout is known, use **Skeleton**, and for the first load of the whole site, use **Loading logo**.

**Over a page:** create one with `var loader = TEDxStage.pageLoader({ label })`, call `loader.start()` when someone selects a link, and call `loader.stop()` when the new page is ready. Pass `within` to cover one section, which needs `position: relative`.

- A page that opens within 180ms never shows it, and once it appears it stays for at least 360ms. It therefore never flickers, so call `start()` every time and let the helper decide.
- The page behind dims a little, and it still accepts taps, so a visitor may change their mind.

**Inside an element:** call `TEDxStage.particles(el, { label })` on an empty element, and then `done()` when the content arrives. Add `tx-ptc--sm` (64px) for a card or `tx-ptc--lg` (200px) for an empty page. The label is shown below the ring, and `label: false` hides it from sight while screen readers still announce the wait.

**Rules**
- Show one ring at a time, always in the centre of what is loading.
- The dots are the accent red with a few in the text colour. Never recolour them, add a glow or place the logo inside the ring.
- Never use it inside a button, because **Button** has its own busy state.
- Never keep it on screen for effect. It disappears as soon as the content is ready.

**Reduced motion:** the ring appears complete and stands still.
