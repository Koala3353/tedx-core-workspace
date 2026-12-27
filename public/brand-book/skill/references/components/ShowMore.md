# ShowMore

Show more keeps a long list short at first, and adds a few more entries each time the button is pressed.

New entries rise in one after another. The line above the button counts what is shown, such as "6 of 18 talks are shown", and once everything is visible the button leaves and the line says so.

**What you provide:** a list, a button and `TEDxStage.showMore(list, button, { step, start, noun, note })`. To fetch entries from a server, add `load(count)`, which returns a promise of new elements, and `total` when the full number is known.

**Rules**
- Use it for more than about nine speakers or talks. Show a shorter list in full.
- Name what will appear, as in "Show more talks", instead of "Load more" alone.
- Prefer it to a page that loads by itself while someone scrolls, because the footer must stay within reach. TEDx requires the footer text.
- Keep the button secondary, since it is never the main action of a page.

**Keyboard:** after the button is pressed, the focus moves to the first new entry, and the number of new entries is announced.

**Reduced motion:** the new entries appear in place.

_Intentional addition: lists in the portal are filtered instead, so we designed this for the public site._

## Working markup

```html
<style>
  .list { list-style: none; margin: 0; padding: 0; }
  .list li + li { border-top: 1px solid var(--line); }
  .list a { display: flex; justify-content: space-between; gap: 16px; padding: 16px 0; color: var(--ink); text-decoration: none; }
  .list span { color: var(--muted); }
</style>
<div class="tx-frame" style="width:100%;box-sizing:border-box;max-width:560px;gap:0">
  <ul class="list" id="talks" aria-label="Talks"><li><a href="#"><b>Talk one</b><span>Speaker name</span></a></li><li><a href="#"><b>Talk two</b><span>Speaker name</span></a></li><li><a href="#"><b>Talk three</b><span>Speaker name</span></a></li><li><a href="#"><b>Talk four</b><span>Speaker name</span></a></li><li><a href="#"><b>Talk five</b><span>Speaker name</span></a></li><li><a href="#"><b>Talk six</b><span>Speaker name</span></a></li><li><a href="#"><b>Talk seven</b><span>Speaker name</span></a></li><li><a href="#"><b>Talk eight</b><span>Speaker name</span></a></li></ul>
  <div class="tx-more"><p id="count"></p><button class="tx-btn tx-btn--secondary" type="button" id="more">Show more talks</button></div>
</div>
<script>
TEDxStage.showMore('#talks', '#more', { step: 3, noun: 'talks', note: '#count' });
document.getElementById('talks').addEventListener('click', function (e) { e.preventDefault(); }); /* preview only */
</script>
```
