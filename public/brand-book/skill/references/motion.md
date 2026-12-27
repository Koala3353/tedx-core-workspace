# Motion

This page lists every animation in the Core Workspace portal with its timing, plus the new variations built for the public site. Use the helper or class named in each row rather than hand-rolling new curves.

## Principles

1. **Light, focus, curtain.** Elements arrive as a stage does: the light comes up, the subject sharpens out of a blur, and a curtain or mask uncovers it. Nothing bounces in from off screen.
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
| `ease-stage` | cubic-bezier(0.16, 1, 0.3, 1) | reveals, light strikes, word rises |
| `ease-shutter` | cubic-bezier(0.76, 0, 0.24, 1) | letterbox bars, glints |
| `ease-lock` | cubic-bezier(0.34, 1.4, 0.64, 1) | locking into place with a small overshoot |
| `spring-snappy` | stiffness 520, damping 34 (3% overshoot) | tabs, markers, press release; `d-snappy` 340ms |
| `spring-settle` | stiffness 280, damping 22 (6%) | toggles, a value landing; `d-settle` 580ms |
| `spring-soft` | stiffness 260, damping 26 | sheets, cards and accordions opening; `d-soft` 500ms |
| `spring-pop` | stiffness 520, damping 16 | a tick or icon popping in, small things only; `d-pop` 770ms |

The four springs are CSS `linear()` curves in `components/bundle.css`, with a cubic-bezier fallback for older browsers. For script-driven springs, use `TEDxStage.spring(from, to, onFrame, { k, c })`.

## Brand sequences

| Moment | What happens | Timing | Helper |
|---|---|---|---|
| Title sequence, full | black bars part, the stage lights with one flicker and goes out, then the logo focuses from a 10px blur on plain black while a mask wipes it on; one band of light crosses it | 1.7s to settle | `boot(el)` |
| Title sequence, short | no bars; 520ms focus | 0.8s | `boot(el, { mode: 'short' })` |
| Loading logo | the logo focuses in behind a wipe, then a band of light passes over it every 4.8s; `done()` crossfades it out while it eases forward | 1.7s in, then loops | `loader(el, { label, short })` |
| Welcome cinematic (portal only) | bars, swinging beam, carpet, x locks then flies onto the logo, logo opens outward from the x, title words rise, count-up | 8s | not exported: too long for a public page |
| Stage light | a rendered stage, lit and still | none | `stageLight(el, opts)` |
| Light strike | the lamp flickers once and the whole room lights | 1.1s once | `{ strike: true }` |
| Light breathe | the light rises and falls slightly | 7s alternate | `{ breathe: true }` |
| Light swing | the lamp searches from side to side | about 13s a cycle | `{ swing: true }` |
| Light dim | stepped flicker, settles at 40% | 2s once | `{ dim: true }` |
| Light follow | the lamp turns to the pointer | about 0.9s | `{ follow: true }` |

## Entrances

| Name | Motion | Use |
|---|---|---|
| Rise | opacity 0, 18px down, 800ms `ease-stage` | cards and list items |
| Focus | 10px blur and 1.04 scale to sharp | photos, the logo, big numbers |
| Wipe (new) | uncovered left to right | stage headlines, quotes |
| Curtain (new) | uncovered top down while rising | section openers |
| Spotlight (new) | brightness and opacity come up | the one subject of a section |
| Words | each word rises from behind a mask, 75ms apart | one hero headline per page |
| View enter (portal) | 6px rise, 200ms | swapping panels, tab content |
| List stagger (portal) | 8px rise, 30ms apart, first six items | lists appearing |
| Ticket drop (new) | 24px rise with a 2 degree tilt that straightens, 900ms | sign-up confirmation |

## Scroll scenes (new)

Use at most two of these on one page, because each one asks for the reader's full attention.

| Name | Motion | Helper |
|---|---|---|
| Lit text | words brighten in turn from the moment the passage enters until it reaches the centre, and stay lit | `litText(el)` |
| Curtain open | two velvet halves draw apart, and the picture settles from 1.08 to its true scale | `curtainOpen(el)` |
| Session stack | cards stay in place, and a covered card dims and recedes to 0.97 | `sessionStack(el)` |
| Section index | lines lengthen near the pointer in 220ms, and the current one is full | `sectionIndex(nav)` |

## Between pages (new)

| Name | Motion | Helper |
|---|---|---|
| Light | the next page opens as a circle from the point pressed while the old one darkens, 760ms | `pageTransition(fn, { kind: 'light', from: event })` |
| Curtain | velvet halves close in 600ms, the page changes, and they open in 780ms | `pageTransition(fn, { kind: 'curtain' })` |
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
| Celebrate | up to 160 confetti in red, white and greys with gravity and drag; a 12ms buzz on phones. Reserve it for a completed registration | `celebrate(el, { count })` |
| Registration finish | the form lifts away, the light strikes at 0.2s, the ticket rises at 0.9s, the seat is stamped at 1.7s with confetti, and a glint crosses at 2.05s | `reserve(form, promise)` |
| Rolling digits | each digit rolls through 0 to 9 on `spring-snappy` (460ms) | `countdown(el, iso)` |
| Line-up (new) | the chosen portrait widens over 580ms on `ease-stage` and gains its colour | `lineUp(el)` |
| Portrait light (new) | a circle of light opens from the pointer over 1.1s and brings back the colour | `speakerLight(root)` |
| Speaker profile (new) | the photograph travels from its card into the profile in 620ms, and back again | `speakerProfile(root)` |
| Gallery (new) | a picture grows into the viewer in 620ms, and the next slides 40px into place | `gallery(el)` |
| Tear-off stub (new) | the stub turns up to 7 degrees with the drag, comes free at 72px and settles on `spring-settle` | `tearTicket(el, { button })` |
| Programme board (new) | letters flip through three to six others in 80ms each, 28ms apart, and only where the text differs | `board(el).set(text)` |
| Time wheel (new) | the wheel turns with the finger and settles on a value | `timeWheel(el)` |
| Live dot | a red ring pulses out every 1.8s | `.tx-status--live` |

## Loading

| Name | Motion | Rule |
|---|---|---|
| Skeleton sweep | a soft spotlight crosses the placeholders every 1.7s | `skeleton(el)` shows after 300ms and keeps for at least 500ms |
| Ring | a tapered ring turns once every 900ms | the default for small areas |
| Dots | three dots rise in turn, 1.2s a cycle | short waits beside text |
| Voice | five bars move like a speaker's voice, 1.1s a cycle | audio, video and talks |
| Iris | a spotlight opens and closes inside a ring, 1.5s each way | large areas and event moments |
| Loading line | a thin line runs to 92% across the top, then completes | `pageBar()`, for page changes |
| Spinner | conic ring, 670ms a turn | inside buttons only; slows to 1.2s under reduced motion |
| Draw-in art | line drawing strokes draw in 120ms apart | your own line drawings |
| Route progress (portal) | 2px red bar grows to 92% over 2.4s | page loads longer than 120ms |

## Reduced motion

- Under `prefers-reduced-motion: reduce`, spring durations become 0ms, and `d-base` and `d-fast` become 120ms.
- Reveals become a 160ms fade, the title sequence becomes a still frame that fades up.
- The stage light is lit and still. Skeleton sweeps are hidden too, while confetti, nudges and the follow light are skipped.
- Spinners slow down rather than stop, so people can still tell something is happening.
- Script motion listens for the setting to change (`TEDxStage.onReduced`) and stops or starts with it.
