# Motion

This page lists every animation in the Core Workspace portal with its timing, plus the new variations built for the public site. Use the helper or class named in each row rather than hand-rolling new curves.

## Principles

1. **Rise, focus, settle.** Things arrive as a voice does: they rise, become clear and come to rest. Nothing bounces in from off screen.
2. **Fast to respond, slow to settle.** Feedback starts within 110ms, while entrances settle over 700 to 900ms on `ease-stage`.
3. **Springs for anything the hand touches.** Presses, toggles, tabs and sheets use physical springs (`spring-snappy`, `spring-settle`, `spring-soft`, `spring-pop`), so interruptions feel natural.
4. **One showpiece per view.** Use a title sequence or a word-by-word headline, but never both at once.
5. **Reduced motion keeps fades and drops movement.**

## Curves and durations

| Token | Value | Use |
|---|---|---|
| `ease-out` | cubic-bezier(0.23, 1, 0.32, 1) | default for small entrances and colour |
| `ease-in-out` | cubic-bezier(0.77, 0, 0.175, 1) | moving from A to B on screen |
| `ease-drawer` | cubic-bezier(0.32, 0.72, 0, 1) | phone bottom sheets |
| `ease-stage` | cubic-bezier(0.16, 1, 0.3, 1) | reveals and word rises |
| `ease-shutter` | cubic-bezier(0.76, 0, 0.24, 1) | wipes from edge to edge |
| `ease-lock` | cubic-bezier(0.34, 1.4, 0.64, 1) | locking into place with a small overshoot |
| `spring-snappy` | stiffness 520, damping 34 (3% overshoot) | tabs, markers, press release; `d-snappy` 340ms |
| `spring-settle` | stiffness 280, damping 22 (6%) | toggles, a value landing; `d-settle` 580ms |
| `spring-soft` | stiffness 260, damping 26 | sheets, cards and accordions opening; `d-soft` 500ms |
| `spring-pop` | stiffness 520, damping 16 | a tick or icon popping in, small things only; `d-pop` 770ms |

The four springs are CSS `linear()` curves in `components/bundle.css`, with a cubic-bezier fallback for older browsers. For script-driven springs, use `TEDxStage.spring(from, to, onFrame, { k, c })`.

## Brand sequences

| Moment | What happens | Timing | Helper |
|---|---|---|---|
| Title sequence, full | the whole logo fades in, then the marks below it speak one phrase from the centre outward and rest | 2.1s, once | `boot(el)` |
| Title sequence, short | the logo appears with the marks at rest | 0.5s | `boot(el, { mode: 'short' })` |
| Loading logo | the logo stays still while the marks below it speak a phrase and pause; `done()` brings them to rest and fades out | 2.4s a phrase, loops | `loader(el, { label, short })` |
| Loading logo, measured | the marks turn red from left to right with the real figure | follows the figure | `loader(el).progress(0.4)` |

The logo itself never moves, and it is never cropped, masked or covered. Motion happens only in the line below it, outside the clear space.

## Entrances

| Name | Motion | Use |
|---|---|---|
| Rise | opacity 0, 18px down, 800ms `ease-stage` | cards and list items |
| Focus | 10px blur and 1.04 scale to sharp | photos and big numbers, never the logo |
| Wipe (new) | uncovered left to right | headlines, quotes |
| Down (new) | uncovered top down while rising | section openers |
| Brighten (new) | brightness and opacity come up | the one subject of a section |
| Words | each word rises from behind a mask, 75ms apart | one hero headline per page |
| View enter (portal) | 6px rise, 200ms | swapping panels, tab content |
| List stagger (portal) | 8px rise, 30ms apart, first six items | lists appearing |
| Ticket drop (new) | 24px rise with a 2 degree tilt that straightens, 900ms | sign-up confirmation |

## Scroll scenes (new)

Use at most two of these on one page, because each one asks for the reader's full attention.

| Name | Motion | Helper |
|---|---|---|
| Lit text | words brighten in turn from the moment the passage enters until it reaches the centre, and stay lit | `litText(el)` |
| Wide picture | a framed photograph grows to full width and settles from 1.1 to its true scale | `widePicture(el)` |
| Session stack | cards stay in place, and a covered card dims and recedes to 0.97 | `sessionStack(el)` |
| Section index | lines lengthen near the pointer in 220ms, and the current one is full | `sectionIndex(nav)` |

## Between pages (new)

| Name | Motion | Helper |
|---|---|---|
| Cover | the next page slides up over the last, which moves back and dims, 620ms | `pageTransition(fn)` |
| Fade | one page crosses into the other in 420ms | `pageTransition(fn, { kind: 'fade' })` |

## Feedback

| Name | Motion | Helper |
|---|---|---|
| Press | scale 0.97 in 110ms, spring back | built into `.tx-btn` |
| Button morph | button collapses to a circle with a conic spinner, then springs out green with a drawn tick and label, holds 1.4s | `morph(btn, promise)` |
| Nudge | 4px left, right, back in 240ms | `nudge(el)` |
| Checkbox | green fill pops from 0.4 on `spring-pop`, tick draws in 320ms | `.tx-check` |
| Switch | knob stretches to 33px while pressed, lands on `spring-settle` | `.tx-switch` |
| Tabs | marker slides on `spring-snappy`; underline grows from the centre in 200ms | `tabs(el)` |
| Accordion | rows grow on `spring-soft`, text fades and rises after 60ms, chevron turns | `accordion(el)` |
| Toast | springs up 14px on `spring-snappy`, leaves in 160ms | `toast(msg)` |
| Celebrate | up to 160 confetti in red, white and greys with gravity and drag; a 12ms buzz on phones. Reserve it for a completed registration | `celebrate(el, { count, into })`, where `into` keeps it behind the content of a panel, so that it never crosses the logo |
| Registration finish | the form lifts away, a tick is drawn at 0.3s, the ticket rises, and the seat is stamped at 1.1s with confetti | `reserve(form, promise)` |
| Rolling digits | each digit rolls through 0 to 9 on `spring-snappy` (460ms) | `countdown(el, iso)` |
| Line-up (new) | the chosen portrait widens over 580ms on `ease-stage` and settles to its true scale | `lineUp(el)` |
| Portrait (new) | the portrait moves closer towards the pointer over 900ms | `speakerLight(root)` |
| Speaker profile (new) | the photograph travels from its card into the profile in 620ms, and back again | `speakerProfile(root)` |
| Gallery (new) | a picture grows into the viewer in 620ms, and the next slides 40px into place | `gallery(el)` |
| Tear-off stub (new) | the stub turns up to 7 degrees with the drag, comes free at 72px and settles on `spring-settle` | `tearTicket(el, { button })` |
| Programme board (new) | letters flip through three to six others in 80ms each, 28ms apart, and only where the text differs | `board(el).set(text)` |
| Time wheel (new) | the wheel turns with the finger and settles on a value | `timeWheel(el)` |
| Live dot | a red ring pulses out every 1.8s | `.tx-status--live` |

## Loading

| Name | Motion | Rule |
|---|---|---|
| Skeleton sweep | a soft band crosses the placeholders every 1.7s | `skeleton(el)` shows after 300ms and keeps for at least 500ms |
| Ring | an arc lengthens and shortens as it turns, 1.1s a turn | the default for small areas |
| Dots | three dots rise in turn, 1.2s a cycle | short waits beside text |
| Voice | five bars move like a speaker's voice, 1.1s a cycle | audio, video and talks |
| Dial | twelve marks light in turn, 1.2s a round | large areas and longer waits |
| Loading line | a thin line runs to 92% across the top, then completes | `pageBar()`, for page changes |
| Spinner | conic ring, 670ms a turn | inside buttons only; slows to 1.2s under reduced motion |
| Draw-in art | line drawing strokes draw in 120ms apart | your own line drawings |
| Route progress (portal) | 2px red bar grows to 92% over 2.4s | page loads longer than 120ms |

## Reduced motion

- Under `prefers-reduced-motion: reduce`, spring durations become 0ms, and `d-base` and `d-fast` become 120ms.
- Reveals become a 160ms fade, the title sequence becomes a still frame that fades up.
- Skeleton sweeps are hidden, while confetti and nudges are skipped.
- Spinners slow down rather than stop, so people can still tell something is happening.
- Script motion listens for the setting to change (`TEDxStage.onReduced`) and stops or starts with it.
