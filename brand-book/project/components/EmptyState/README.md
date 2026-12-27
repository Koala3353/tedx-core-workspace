# EmptyState

The empty state appears when a list has nothing in it yet. It shows a row of empty seats in fine lines, a title that states the fact, and one sentence that says what happens next.

**What you provide:** a `.tx-empty` holding a `.tx-empty__pic`, a heading and a sentence, with at most one button. Place the drawing inside `.tx-empty__pic` as an SVG with `tx-art`, and then call `TEDxStage.drawArt(svg)`, which draws every path that has the class `ln` and `pathLength="1"`.

**Rules**
- Use the drawing once on a page, for the main list. A small empty area needs only the title and the sentence.
- Take another drawing from the **SVG library** when seats do not suit the subject, and keep to one line weight.
- Write the title as a plain fact and the sentence as what happens next, not as an apology.
- The button is secondary unless it is the main action on the page.

**Reduced motion:** the drawing is complete from the start.
