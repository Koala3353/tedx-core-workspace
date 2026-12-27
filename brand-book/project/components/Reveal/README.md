# Reveal

Reveals control how things arrive as the visitor scrolls. All of them use `ease-stage` (`cubic-bezier(0.16, 1, 0.3, 1)`) over 700 to 900ms, staggered 75ms by `--i`.

| Attribute | What it does | Use for |
|---|---|---|
| `data-tx-reveal="rise"` | fades in and rises 18px | cards, list items (the default) |
| `data-tx-reveal="focus"` | sharpens from a 10px blur and 1.04 scale | photos and big numbers, never the logo |
| `data-tx-reveal="wipe"` | uncovers left to right | headlines and quotes |
| `data-tx-reveal="down"` | uncovers top down while rising | section openers |
| `data-tx-reveal="brighten"` | goes from dark to full brightness | the one thing a section is about |
| `TEDxStage.words(el)` | each word rises from behind a mask | one hero headline per page |

**What you provide:** the attribute, plus `--i` for order, and then one call to `TEDxStage.reveal(root)` after render. It uses one IntersectionObserver and stops observing each element once it has entered.

**Rules:** content above the fold must not wait for a reveal, so keep reveals for what is below it. Never reveal body paragraphs word by word. Nothing re-animates when scrolled back unless `{ once: false }` is passed, and that is only for the hero.

**Reduced motion:** everything fades in over 160ms with no movement.
