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
