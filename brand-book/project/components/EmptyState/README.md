# EmptyState

The empty state shows a small stage when there is nothing else to show. It has a soft spotlight cone, a red carpet ellipse (the only red) and a single object drawn in 1.4px `ink-2` lines. The lines draw themselves in one after another (1s each, 120ms apart), then the cone fades down, the carpet settles on `spring-settle` and a burst pops in last.

**What you provide:** an SVG on `viewBox 0 0 200 140` that uses the classes `ln` (with `pathLength="1"`), `dsh`, `cone`, `carpet` and `pop`. Add a title (Inter 600 18px) that says what is missing, one sentence that says what happens next and at most one button, then call `TEDxStage.drawArt(svg)`.

**Scenes the portal already has:** you can reuse the clipboard (nothing assigned), the check with a burst (all done), the paper plane (no requests), the calendar dots (nothing that day), the microphone on a stand (no announcements), the magnifier (no matches), the struck cloud (offline), one lit person with two dashed (no one matches), and the stanchions and rope (no access).

**Rules:** never use two red buttons. Write the title as a plain fact and the body as what happens next, not as an apology.

**Reduced motion:** the drawing is shown complete, with no draw-in.
