# PageTransition

Two transitions carry the reader from one page to the next. Use one kind across the whole site.

| Kind | What happens | Use |
|---|---|---|
| `cover` | the next page slides up over the last one, which moves back and dims, over 620ms | the standard change between pages |
| `fade` | one page crosses into the other in 420ms | long pages that are read, such as the TEDx rules |

**In a site that changes pages with a script** (React, Vue, Svelte and similar): call `TEDxStage.pageTransition(update, { kind })`. `update` is your own function that changes the page, and it may return a promise.

**In a site with separate HTML files:** add this rule to your own stylesheet, and supporting browsers fade between pages by themselves.

```css
@view-transition { navigation: auto; }
```

**Rules:** never delay a page only to show a transition, and never use one on a form step or an error. Move the keyboard focus to the new page's heading after the change.

**Reduced motion:** the page changes at once, with no transition of any kind.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
