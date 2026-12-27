# Designing beyond the book

The components are the minimum standard, not the limit. The event website should have ideas that nobody has drawn yet, so an AI tool or a designer may invent new sections, layouts, interactions and motion. A small set of things stays fixed, and everything else is open.

## What stays fixed

These hold in every design, however new it is.

- **The TEDx rules.** They come from TED, and no idea is a reason to break one.
- **The facts.** Never invent a speaker, a biography, a quotation, a price, a capacity or a statistic. Use a visible placeholder instead.
- **The logo and the name.** Use the supplied files, always as the complete picture and never cropped or in parts, on solid black or white, and write "TEDxAteneodeManilaU" in full.
- **The tokens.** Colour, type, spacing, corners and easing come from `tokens.css`, so that a new idea still belongs to the same event. There is one red-filled element in each view.
- **The SVG library.** Icons come from the library, and each meaning keeps its one icon.
- **Access for everyone.** Text contrast is at least 4.5 to 1, controls are at least 44px tall, everything works with a keyboard, and `prefers-reduced-motion` removes the movement.
- **The registration path.** Forms use the form components, because their checking, error and submission behaviour has been tested. The surroundings of the form are open.

## What is open

- **Composition.** Use asymmetry, very large type, overlapping planes, horizontal movement or one idea on a full screen. No page has to follow the page recipe section by section, and the speaker, programme, venue and ticket sections are yours to design.
- **New sections.** A section that is not in the book is welcome when it helps the visitor to understand, decide or prepare.
- **New components.** Build one when nothing here fits, or when something here fits only by force.
- **New motion.** Begin with things that happen in a talk: a voice rising, a pause, an audience leaning in, a thought that builds word by word. New movement may use canvas, WebGL or scroll, provided that the page is complete without it.
- **New graphics.** Draw with thin lines, type, ticks, seats and tickets. Data about the programme may become a drawing too.
- **Interaction.** A visitor may choose, arrange, collect or compare something, as long as the main information never depends on it.

## How to invent something

1. **Name the purpose.** Complete this sentence first: "This helps the visitor to ...". If it cannot be completed, leave the idea out.
2. **Look in the book.** If a component already does the work well, use it, and spend the effort elsewhere.
3. **Propose before building.** For a page or a principal section, describe two or three different directions in a few lines each. Include one that is safe and one that is bold, and then build the one that is chosen. If nobody is available to choose, build the one that serves the purpose best.
4. **Take the idea from this event.** The theme, the hall, the programme and the speakers are better sources than current design trends.
5. **Build it as an addition.** Prefix new classes with `ev-`, use the variables from `tokens.css`, and never edit `stage.css` or `stage.js`. The library can then be updated without losing the work.
6. **Give it a quiet version.** Provide a still state for reduced motion, a layout for a 360px phone, and plain content for a browser that lacks the feature.

## Before it is accepted

- **The name test.** Replace our name with that of another conference. If the design suits it equally well, it is not specific enough yet.
- **The still test.** Stop all movement. The page must remain well composed and complete.
- **The phone test.** Use it with one thumb at 360px wide, on an ordinary phone, without stutter. Animate `transform` and `opacity` only.
- **The first ten seconds.** A new visitor can still find the date, the venue and the way to register.
- **The family test.** Place it beside three components from this book. It should look new, but it should look like the same event.

## What still counts as a mistake

Freedom is not a return to the usual habits of AI design. Rendered stages, spotlights, curtains, purple or blue gradients, glows, glass panels, floating blobs, pill-shaped buttons, icons in circles above three equal cards, clip art, emoji and generated faces remain out, because they say nothing about this event.

## Reporting an addition

At the end of the work, list each thing you invented, the purpose it serves, and what you checked. If the team keeps it, it may join the book as a new component.

## A prompt that invites new ideas

```text
Build [page or section] for TEDxAteneodeManilaU with the TEDx Stage system. Treat its components as the minimum standard, not as the limit. Keep everything under "What stays fixed" in innovating.md, and invent freely in the rest. First propose three directions in two lines each: one that uses existing components, one that adds a new idea, and one that is bold. Wait for my choice, then build it and list what you added.
```
