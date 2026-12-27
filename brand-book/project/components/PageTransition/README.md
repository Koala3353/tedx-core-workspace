# PageTransition

Three transitions carry the reader from one page to the next. Use one kind across the whole site, and keep the curtain for a single occasion.

| Kind | What happens | Use |
|---|---|---|
| `light` | the new page opens as a circle of light from the point that was pressed, while the old page darkens, over 760ms | the standard change between pages |
| `curtain` | two velvet halves close over the page, the page changes, and they open again, over about 1.4s | entering the programme, or the page after registration |
| `fade` | one page crosses into the other in 420ms | long pages that are read, such as the TEDx rules |

**In a site that changes pages with a script** (React, Vue, Svelte and similar): call `TEDxStage.pageTransition(update, { kind, from: event })`. `update` is your own function that changes the page, and it may return a promise. `from` is the click, so the light begins under the pointer.

**In a site with separate HTML files:** add this rule to your own stylesheet, and supporting browsers fade between pages by themselves.

```css
@view-transition { navigation: auto; }
```

**Rules:** never delay a page only to show a transition, and never use one on a form step or an error. Move the keyboard focus to the new page's heading after the change.

**Reduced motion:** the page changes at once, with no transition of any kind.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
