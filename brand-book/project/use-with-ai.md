# Use with AI

An AI tool can build pages from this system without further explanation. Select the route that matches the tool you use, because each one provides the same rules, tokens and components.

## Claude with this design system

If you have access to this design system, share its link with Claude and state the request, for example "Build the speakers page with the TEDxAteneodeManilaU Stage design system." Claude then reads the brand book, the tokens and the guidelines of each component from here.

## One skill for Claude, ChatGPT and Gemini

A skill is a folder of instructions that an assistant loads when a task matches, so the brand does not need to be explained again. The same file works in all three assistants: [download the skill](https://koala3353.github.io/tedx-core-workspace/brand-book/tedx-stage-skill.zip) and keep it zipped.

- **Claude:** open Settings, then Capabilities, then Skills, and upload the file.
- **ChatGPT:** open Plugins, then the Skills tab, and choose Add. Skills are listed for Business, Enterprise, Healthcare and Edu workspaces, so other plans may use a project with the brief below.
- **Gemini:** open Customize, then Skills, then Create, and upload the file.

The [Use with AI page](https://koala3353.github.io/tedx-core-workspace/brand-book/#/ai) has the full steps, including Claude Code, Codex, Gemini CLI and DeepSeek.

## A repository with a coding agent

The [starter kit](https://koala3353.github.io/tedx-core-workspace/brand-book/tedx-stage-starter.zip) adds the skill and the instruction files that Codex, Gemini CLI, Cursor, Copilot, Windsurf and Cline look for. Everyone who clones the repository therefore works from the same rules.

## Any other tool

If the tool can open links, send it [llms.txt](https://koala3353.github.io/tedx-core-workspace/brand-book/llms.txt), which holds the rules and a map of the book. Otherwise, paste this brief at the start of the chat or into the tool's instructions:

```text
You are building the public website for TEDxAteneodeManilaU (event: Saturday, 17 April 2027, Leong Hall, Ateneo de Manila University, doors 1:00 PM Manila time).
Load tokens.css, then stage.css, then stage.js (window.TEDxStage, no dependencies). Classes are prefixed tx-. <html data-theme="dark">.
Look: corporate and formal. Near-black ground, one typeface (Inter, TED's standard typeface, never heavier than 700), softly rounded corners (buttons 12px, cards 20px, never sharp and never a full pill), rows grouped on one surface with fine rules between them, no glows under buttons. The character comes from type, photographs and motion that rises, pauses and settles like a voice. Black panels use .tx-stage, which is a plain flat ground. Never draw or render a stage, a spotlight, a curtain or a beam of light.
Rules: exactly one red-filled element per view (.tx-btn--primary). Errors are amber (--warn), never red. Red text uses --accent-ink. Use colour with meaning: green is finished, amber needs attention, and charts use --c1, --c2 and --c3 in order. Portraits are always in full colour, never black and white.
Font: Inter throughout, with optical sizes. 700 for headings and large numbers, 600 for buttons and labels, 400 for body, tabular numbers. Nothing under 12px. Controls at least 44px tall. Keep the 2px white focus ring.
Logo: only the supplied PNGs, always the complete picture. Never crop, mask, cover, animate, redraw or retype it, and never use the "x" alone. For loading, use TEDxStage.loader(el), where only the dots below the logo move.
{{TEDX_RULES}}
Forms: this is a component library, so it holds no registration form, server or storage. Build the form from the components with the fields the team confirms, and send it to the project's own server. Pickers, steppers, tags and uploads submit through hidden inputs once you pass name, and fileDrop uploads nothing unless you pass upload.
Motion: small and quick. Async buttons via TEDxStage.morph(btn, promise), charts via TEDxStage.chart(el), presses and tabs built in. Between pages use TEDxStage.pageLoader() (red dots in a ring), and for a final step use TEDxStage.slide(btn) inside a dialog that a normal button opens, never on the page itself. For a list that loads use TEDxStage.sectionLoader(el), inside text use .tx-dotring, and never a plain spinner. Particles are never background decoration.
Email: start from the templates in assets/email/ and follow https://koala3353.github.io/tedx-core-workspace/brand-book/skill/references/email.md. The whole logo beside red dots, one dark card, one red button, the reason for the email and the licence line, with a plain text version. Respect prefers-reduced-motion.
Copy: formal, clear and courteous, as a professional conference writes to a partner, addressing "you" in sentence case with no contractions or slang. Use full sentences and join related ideas with transition words (and, however, because, therefore, once, if), varying them; never stack clipped fragments like "Optional. Saved automatically." Lead with what the reader receives or must do, keep paragraphs to two or three sentences, and turn opening questions into "If" sentences. Buttons are verb first, 2 to 4 words ("Register to attend"). Errors state what is needed, courteously. No emoji, no em dashes, no exclamation marks, no hype words.
Not in the library, on purpose: speaker, programme, venue, sponsor and ticket sections, and the site footer. Design those with the tokens and the TEDx rules.
Freedom: the components are the minimum standard, not the limit. Invent new sections, layouts, interactions, line graphics and motion when they help the visitor and come from this event; never refuse an idea only because no component exists for it. Fixed in every design: the TEDx rules, true facts, the logo and name, the tokens, one red-filled element per view, the SVG library, accessibility, and the form components for registration. For a page, first propose two or three directions, from safe to bold. Prefix new classes with ev-, never edit stage.css or stage.js, give every new effect a still version for reduced motion and a 360px layout, and list what you added at the end. Guide: https://koala3353.github.io/tedx-core-workspace/brand-book/skill/references/innovating.md
Icons: take every icon and line graphic from the SVG library, by its stated meaning (https://koala3353.github.io/tedx-core-workspace/brand-book/skill/references/svg.md). Never add another icon set, an icon font or an icon drawn from memory; if one is missing, take it from Lucide with a 1.75 line and say so.
Components: when a ready one fits, use it with its markup. Forms are checked with TEDxStage.validateForm: a wrong field turns amber (never red), shakes, and gets a full-sentence message, and a summary lists the fields to fix. Every typed field has sample text in placeholder, such as "Example: Juan dela Cruz". Forms have floating-label fields, a +63 phone field, radio cards, steppers, sliders, star ratings, a 6-digit code, file upload, date, range and time pickers, and selects, including a dropdown of checkboxes; overlays have dialogs, sheets, popovers, tooltips and menus; pages have an app menu, a page header, a next step, lists, tables, a board, a checklist, stats, charts and a save bar; feedback has typed toasts, progress and the loading logo (TEDxStage.loader). To look up one component, open its own page in the index at https://koala3353.github.io/tedx-core-workspace/brand-book/llms.txt, and never load them all.
Never: pill-shaped buttons, filled pills for status, glows, rendered stages, spotlights, curtains, tinted corners, drawn people or clip art, weights above 700, purple or blue gradients, glassy blobs, coloured left borders on cards, icon-in-circle grids, stock or AI-generated faces.
```

## What to ask for

Name the content and its purpose, and leave the styling to the system. If you want something original, say so, because **Designing beyond the book** tells the assistant how far it may go. Some examples follow:

- "Make the home page with the hero and countdown, three featured speakers, the programme and the questions."
- "Add a registration form with name, email and the privacy consent, and then show the ticket once it succeeds."
- "Make a page for a missing address, with one sentence and a way back to the programme."
- "Design a new way to browse the programme. Treat the components as the minimum, and show me three directions first, from safe to bold."

Before you publish, confirm that each screen has one red button, that errors appear in amber, and that the page follows the **TEDx rules**.
