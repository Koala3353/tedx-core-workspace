---
name: tedx-stage
description: Brand and motion system for the TEDxAteneodeManilaU public website (event info, speakers, programme, sign-up). Use whenever building, styling, animating or writing copy for any TEDxAteneodeManilaU page, component, email or social graphic, or when someone mentions TEDx Ateneo, the event site, the stage look, or this brand.
---

# TEDxAteneodeManilaU Stage

The look is corporate and formal: a near-black ground, one typeface, softly rounded corners, fine rules, and TED red once per view. Its character comes from light and motion, which are based on a single speaker on a lit stage. Full brand book with live previews: https://claude.ai/artifact/QVQfcMNg4GR96SQvYYYUvm

## Set up (do this first)

1. Copy `assets/tokens.css`, `assets/stage.css` and `assets/stage.js` from this skill into the project (for example `src/styles/` and `public/`). Load them in that order. `stage.js` defines `window.TEDxStage` and has no dependencies, so it works in plain HTML, React, Next, Astro, Svelte or Vue (call its helpers in an effect or `onMount`).
2. Fonts: the Inter woff2 file is in `assets/fonts/` and tokens.css points at it. In an npm project you can instead `npm i @fontsource-variable/inter` and import `@fontsource-variable/inter/opsz.css`.
3. Put `data-theme="dark"` on `<html>`. The site is dark-first.
4. Logo: copy `assets/tedx-logo-on-dark.png` and `assets/tedx-logo-on-light.png` (2087x322) next to `stage.css`, and `assets/fonts/` next to `tokens.css`. If you move them, update the `--tx-logo` URLs at the top of `stage.css` and pass `{ logo: '/path/to/tedx-logo-on-dark.png' }` to `boot()`. Never redraw, retype or recolour the logo.

## Hard rules

- Exactly ONE red-filled thing per view (`.tx-btn--primary`, or a ticket stub). Everything else is secondary, quiet or inverse.
- Errors are amber (`--warn`), never red. Red text uses `--accent-ink`, never `--accent`.
- Status never relies on colour alone: icon or dot plus a word.
- Inter throughout, because TED's organiser guide names it as the standard: 700 for headings and large numbers, 600 for buttons and labels, 400 for reading text, tabular numbers. Never heavier than 700, and nothing under 12px.
- Corners are softly rounded, never sharp and never a full pill: buttons and tabs use `--r-control` (12px), fields `--r-sm` (10px), cards `--r-lg` (14px), chips and labels `--r-xs` (6px); `--r-pill` is only for switches and progress tracks. No glow or coloured shadow under buttons or cards.
- Prefer rules to boxes: set lists, indexes and tables directly on the ground with a strong rule above and fine rules between rows. Keep cards for content that must stand apart.
- Every control is at least 44px tall. Keep the 2px white focus ring with a 3px offset.
- Stage moments (hero, sign-up, 404) sit in `.tx-stage` on `--stage-black` with `TEDxStage.stageLight()`. One stage per viewport.
- TED's rules come first. Read `references/tedx-rules.md` before building the homepage, a sponsors page or anything with a photograph. The homepage carries `.tx-foot` (link to the TEDx program, the "What is TEDx?" text and the licence line) and never shows a sponsor's name or logo; sponsors have their own page in the main navigation, with logos smaller than ours. Never put text, labels, watermarks or logos on a photograph. The logo sits on solid black or solid white only. The email list is used only for this event.
- Licence line on every page with the logo, word for word: "This independent TEDx event is operated under license from TED."
- No emoji, no em dashes, no exclamation marks, no purple or blue gradients, no glassy blobs, no coloured left borders on cards, no icon-in-circle feature grids, no stock or AI-generated faces.
- Respect `prefers-reduced-motion`: the helpers already do; anything you add must too (keep fades, drop movement).

## Copy

Read `references/language.md` before writing any words on the page; it is the full guide, with examples. In short, write as the organising team of a professional conference: formal, clear and courteous, addressing "you" in sentence case, with no contractions or slang.

- Write full sentences, and join related ideas with a transition word (and, also, therefore, because, however, although, then, once, if, when), so the reader never has to guess how two ideas connect: "Seating is limited; therefore, each seat is held for 15 minutes."
- Never stack clipped fragments such as "Optional. Saved automatically. Free." Vary the transitions too, because repeating one becomes its own pattern.
- Lead each block with what the reader receives or must do, keep paragraphs to two or three sentences, and use lists only for parallel items.
- Labels stay short: buttons are verb first and two to four words ("Register to attend", "Reserve a seat"), and headings are short phrases with no full stop.
- Errors state what is needed, courteously: "Please enter your full name as it should appear on your ticket." Empty states say when things will appear.
- Turn questions used as openers into "If" sentences: "If you require assistance, please contact the organising team."
- Dates read "Saturday, 17 April 2027" and times "2:00 PM", in Manila time. The event is on Saturday, 17 April 2027, at Leong Hall, Ateneo de Manila University, and doors open at 1:00 PM (UTC+8). Write the name as "TEDxAteneodeManilaU".

## Page recipe

1. Hero in `.tx-stage` with `stageLight(el, { haze: 10 })`, an h1 split with `words()`, one sentence in `.lead`, a countdown chip, one `.tx-btn--primary.tx-btn--lg` and one `.tx-btn--inverse`.
2. Ruled sections on `--app-bg`, spaced 48px (phones) to 64px (laptops), each opened by an `h2` and entered with `data-tx-reveal`.
3. Speakers grid of `.tx-speaker` cards, programme as `.tx-agenda`, FAQ as `.tx-acc`, sign-up as the SignUpForm pattern, submitted through `TEDxStage.reserve()`.
4. Footer: `.tx-foot`, exactly as in the SiteFooter component, because TED requires its wording.
5. After render: `TEDxStage.reveal(document.body)`. On first visit only, play `boot()` over the page for up to 1.7s, then the short version afterwards.

## Components and helpers

See `references/components.md` for every component: what it is, what you provide, the classes, and its rules. See `references/motion.md` for every animation and its timing, and `references/language.md` for how to write the words. Tokens and their usage notes are in `references/tokens.json`.

| Need | Use |
|---|---|
| Opening title sequence | `TEDxStage.boot(el, { mode: 'full' | 'short' })` |
| Spotlight background | `.tx-stage` + `TEDxStage.stageLight(el, { haze, breathe, swing, rig, dim, follow })` |
| Scroll entrances | `data-tx-reveal="rise|focus|wipe|curtain|spot"` + `style="--i:N"`, then `TEDxStage.reveal(root)` |
| Word-by-word headline | `TEDxStage.words(h1)` |
| Buttons | `.tx-btn` + `--primary|--secondary|--quiet|--inverse`, `--sm|--lg`, `--block` |
| Async button | `TEDxStage.morph(btn, promise, { doneLabel })` |
| Countdown | `.tx-chip`, `.tx-count`, or `.tx-roll` + `TEDxStage.countdown(el, '2027-04-17T13:00:00+08:00')` |
| Tabs | `.tx-tabs` (segmented) or `.tx-utabs` (underline) + `TEDxStage.tabs(el)` |
| FAQ | `.tx-acc` (+ `--numbered`) + `TEDxStage.accordion(el, { single })` |
| Cards | `.tx-card`, `--raised`, `--lift`, `.tx-hero` |
| Speakers / programme | `.tx-speaker`, `.tx-agenda` |
| Form | `.tx-field`, `.tx-input`, `.tx-err`, `.tx-check`, `.tx-switch`, `TEDxStage.nudge(input)` |
| Registration finish | `TEDxStage.reserve(form, promise)` runs the whole ending: busy button, stage, light, ticket, confetti and calendar file. It restores the form if the request fails |
| Confirmation email | `assets/email/registration-confirmed.html` and `.txt`, with `{{placeholders}}` to fill on the server |
| Success | `.tx-ticket.is-new`, `TEDxStage.celebrate(el)`, `TEDxStage.toast(msg)` |
| Status | `.tx-status` + `--live|--ok|--warn|--info|--line` |
| Loading / empty | `.tx-skel`, `.tx-empty` + `TEDxStage.drawArt(svg)` |
| Toasts by type | `TEDxStage.toaster.success|info|warn|error(msg, o)`, `.loading(msg)` then `.done()`/`.fail()`, `.promise(p, { loading, success, error })` |
| Dialogs and sheets | `TEDxStage.dialog(el)` / `TEDxStage.sheet(el)` then `.open()` and `.close(value)`; alert dialogs confirm with a secondary button named for the outcome |
| Popover, tooltip, menu | `TEDxStage.popover(trigger, panel, { placement })`, `TEDxStage.tooltip(root)` for `[data-tip]`, `TEDxStage.menu(trigger, menu, { onSelect })` |
| Progress | `.tx-prog` or `.tx-ring` + `TEDxStage.progress(el).set(0..1)`; multi-step forms `TEDxStage.steps(el).go(i)` |
| Text fields | `TEDxStage.field(wrapper, { validate })` (floating label, clear, Show, email tick), `TEDxStage.counter(textarea, { max })`, `TEDxStage.phone(input)` for +63 |
| Choices | `.tx-checks`, radio cards `.tx-rcard`, `TEDxStage.segmented(fieldset)`, `.tx-switchrow` |
| Numbers | `TEDxStage.stepper(el, { min, max })`, `TEDxStage.slider(el)` (one or two thumbs), `TEDxStage.rating(el, { labels })` |
| Form validation | `TEDxStage.validateForm(form, { fields, groups, summary })` then `.check()` on submit; `TEDxStage.shake(el)` for a wrong field. Errors are amber, never red, and each one is a full sentence |
| One-time code | `TEDxStage.otp(el, { length: 6, onComplete })`, `TEDxStage.resend(btn, { seconds: 30 })` |
| File upload | `TEDxStage.fileDrop(el, { accept, maxBytes, onFiles })` |
| Dates and times | `TEDxStage.datePicker(field, { min, max, inline })`, `TEDxStage.dateRangePicker(field)`, `TEDxStage.timeSlots(el)`, `TEDxStage.timeField(el, { step: 15 })`, `TEDxStage.formatDate(d)` |
| Selects | `TEDxStage.select(el)` (wraps a real select), `TEDxStage.combobox(el, { options })`, `TEDxStage.tags(el, { options, max })` |
| Button motion | `TEDxStage.magnetic(btn)`, `TEDxStage.hold(btn, { onConfirm })`, `TEDxStage.copyButton(btn, text)`, `TEDxStage.burst(btn)`, `.tx-btn--shine`, `.tx-btn--arrow`, `.tx-share` |
| Text effects | `TEDxStage.scramble(el)`, `TEDxStage.wordRoll(el, words)`, `TEDxStage.odometer(el, value)` |
| Loaders | `.tx-load` with a type (`--ring`, `--dots`, `--voice`, `--beam`) and a size (`--xs` to `--xl`); `TEDxStage.pageBar()` for page changes; `.tx-skel` with `TEDxStage.skeleton(el).done(content)` for layouts |
| Loading logo | `.tx-loader` holding the lockup + `TEDxStage.loader(el, { label, short })`, then `.done()` when data arrives |
