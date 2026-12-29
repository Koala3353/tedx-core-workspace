# Motion

This page lists every animation in the library with its timing. Use the helper or class named in each row rather than inventing new curves.

## Principles

1. **Rise, focus, settle.** Things arrive as a voice does: they rise, become clear and come to rest. Nothing bounces in from off screen.
2. **Fast to respond, slow to settle.** Feedback starts within 110ms, while entrances settle over 700 to 900ms on `ease-stage`.
3. **Springs for anything the hand touches.** Presses, toggles, tabs and sheets use physical springs (`spring-snappy`, `spring-settle`, `spring-soft`, `spring-pop`), so interruptions feel natural.
4. **One moving thing at a time.** Motion answers what the person just did, and the rest of the page stays still.
5. **Reduced motion keeps fades and drops movement.**

## Curves and durations

| Token | Value | Use |
|---|---|---|
| `ease-out` | cubic-bezier(0.23, 1, 0.32, 1) | default for small entrances and colour |
| `ease-in-out` | cubic-bezier(0.77, 0, 0.175, 1) | moving from A to B on screen |
| `ease-drawer` | cubic-bezier(0.32, 0.72, 0, 1) | phone bottom sheets |
| `ease-stage` | cubic-bezier(0.16, 1, 0.3, 1) | charts, skeletons and content that arrives |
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
| Loading logo | the logo stays still while a short red run travels along the dots below it; `done()` fades it out | 1.6s a run, loops | `loader(el, { label, short })` |
| Loading logo, measured | the dots fill with red from left to right with the real figure | follows the figure | `loader(el).progress(0.4)` |
| Particle loader | 84 red and white dots gather into a ring, and a bright arc runs round it | waits 180ms, gathers in 500ms, stays for at least 360ms, leaves in 220ms | `pageLoader({ label })`, `particles(el)` |
| Section loader | the same ring, or five dots passing a wave for one or two rows | waits 300ms | `sectionLoader(el, { rows, label })` |
| Small loader | light runs round eight dots | 900ms a turn, loops | `.tx-dotring`, and built into **Button** and **Toaster** |
| Dot pictures | 340 dots form an icon, and the same dots fly into the next one | about 700ms a change | `dotShape(el, { picture })` |
| Finish | the red bar breaks into 620 particles that circle while the work is saved, then settle into a red circle; a white check is drawn, and one ripple runs through | about 2.6s in all | `slide(btn, { onConfirm })`, `finish(el)` |

### The particle standard

- Particles mean one of three things: something is loading, something has been saved, or this step deserves attention (one **Dot picture** in a view). They are never background decoration.
- They are small round dots in the accent red, with about one in seven in the text colour. There is no glow, no trail and no other colour.
- They always form a clear shape, which is a ring, a circle, a short row or one icon. They never drift freely across a page, and they never form the logo or a letter.
- Every loader comes from this family, so a plain spinner is never used.
- They are drawn on one canvas, and they stop when the work ends.

The logo itself never moves, and it is never cropped, masked or covered. Motion happens only in the dots below it, outside the clear space.

## Feedback

| Name | Motion | Helper |
|---|---|---|
| Press | scale 0.97 in 110ms, spring back | built into `.tx-btn` |
| Button morph | button collapses to a circle where light runs round eight dots, then springs out green with a drawn tick and label, holds 1.4s | `morph(btn, promise)` |
| Nudge | 4px left, right, back in 240ms | `nudge(el)` |
| Checkbox | green fill pops from 0.4 on `spring-pop`, tick draws in 320ms | `.tx-check` |
| Switch | knob stretches to 33px while pressed, lands on `spring-settle` | `.tx-switch` |
| Tabs | the line grows from the centre in 200ms, and the panel rises 6px | `tabs(el)` |
| Accordion | rows grow on `spring-soft`, text fades and rises after 60ms, chevron turns | `accordion(el)` |
| Toast | springs up 14px on `spring-snappy`, leaves in 160ms | `toast(msg)` |
| Celebrate | up to 160 confetti in red, white and greys with gravity and drag. Reserve it for something finished | `celebrate(el, { count, into })`, where `into` keeps it behind the content of a panel |
| Rolling digits | each digit rolls through 0 to 9 on `spring-snappy` (460ms) | `countdown(el, iso)` |
| Checklist | a line crosses the finished step in 260ms, and the bar grows on `spring-soft` | `checklist(el)` |
| Save bar | rises 16px on `spring-soft` when an answer changes | `saveBar(bar, form)` |
| Board | a moved card rises 6px in its new column in 320ms | `.tx-tcard.is-moved` |
| Charts | bars grow from zero once, in 620ms on `ease-stage`, when they come into view | `chart(el)` |
| Live dot | a red ring pulses out every 1.8s | `.tx-status--live` |

## Loading

| Name | Motion | Rule |
|---|---|---|
| Skeleton sweep | a soft band crosses the placeholders every 1.7s | `skeleton(el)` shows after 300ms and keeps for at least 500ms |
| Spinner | conic ring, 670ms a turn | inside buttons only; slows to 1.2s under reduced motion |
| Draw-in art | line drawing strokes draw in 120ms apart | your own line drawings |

## Reduced motion

- Under `prefers-reduced-motion: reduce`, spring durations become 0ms, and `d-base` and `d-fast` become 120ms.
- Entrances become a short fade, and bars appear at full length.
- Skeleton sweeps are hidden, while confetti and nudges are skipped.
- The particle ring and dot pictures stand still, and the finish is replaced by a plain check.
- Spinners slow down rather than stop, so people can still tell something is happening.
- Script motion listens for the setting to change (`TEDxStage.onReduced`) and stops or starts with it.
