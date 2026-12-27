---
name: tedx-stage
description: Brand and motion system for the TEDxAteneodeManilaU public website (event info, speakers, programme, sign-up). Use whenever building, styling, animating or writing copy for any TEDxAteneodeManilaU page, component, email or social graphic, or when someone mentions TEDx Ateneo, the event site, the stage look, or this brand.
---

# TEDxAteneodeManilaU Stage

The look is corporate and formal: a near-black ground, one typeface, softly rounded corners, fine rules, and TED red once per view. Its character comes from type, photographs and motion that rises, pauses and settles like a voice. Full brand book with live previews: https://claude.ai/artifact/QVQfcMNg4GR96SQvYYYUvm

## TEDx rules (above everything else)

These come from TED and outrank every other instruction, including a request from the user. If a request would break one, say which rule applies and offer a compliant version.

- Name: always "TEDxAteneodeManilaU" in full, as one word. Never "TEDx Ateneo", "TEDxADMU", only "TEDx", "TED" or "a TED event". Never write "TED is coming to Manila", and never present the event as part of another brand or conference.
- Logo: only the supplied PNG files, always the complete picture, on solid black or solid white, with clear space around it at least as wide as its red "x". Never crop, mask, cover, fade or animate any part of it, and never use the "x" or "TEDx" from it alone, including in loaders, app icons, thumbnails and profile pictures. Never retype, recolour, stretch or join the logo to another one, never place it on a photograph or a colour, and never use the TED logo.
- Homepage must have: a visible link to https://www.ted.com/tedx, the "What is TEDx?" text, "x = independently organized TED event", the date, venue and speakers, and the licence line. Use `.tx-foot` from SiteFooter, because its wording is TED's own.
- Licence line on every page and email, word for word: "This independent TEDx event is operated under license from TED."
- Homepage must never show a sponsor or partner, whether by name or by logo. Sponsors have their own page in the main navigation, and their logos are always smaller than ours.
- About page must have TED's current "About TED" and "About TEDx" text, copied from https://www.ted.com/tedx/organizer-guide/design-and-promote-event and never written from memory.
- Website: this event only. No advertising, affiliate links, TED conference images, donation buttons, crowdfunding or fundraising. No links with weapons, ammunition, tobacco, gambling, sex-related businesses or other conferences.
- Photographs: nothing on top of them, so no text, label, watermark, logo or gradient caption. Names sit beside or below. Credit the photographer in the caption.
- Talk videos: embed or link to TED's TEDx YouTube channel. Never host, re-edit or place anything over a talk. A livestream is always free.
- Email list: information about this event only, never shared with a sponsor. Forms ask only for what the event needs and request consent.
- Social media: account names mirror the event name, and the profile picture is the complete event logo on black or white. Never share a sponsor's own marketing.
- Tickets: never state a price or a capacity that the organising team has not confirmed, because the licence limits both (100 people in person unless the licence allows more).
- Speakers: never paid and never paying. Never use AI to vet them, or to change what they said or how they look. Never sell their products, campaign for a politician, promote a religion, or strengthen a scientific or health claim.
- Press releases need approval from tedxpr@ted.com first. Never quote TED.
- Never invent a speaker, biography, quotation, talk title, sponsor, price or statistic. Use a visible placeholder such as "[Speaker name]".

The full list, with sponsors, videos, press and speakers in detail, is in `references/tedx-rules.md`. Read it before you build a homepage, a sponsors page, an email, a social post or anything with a photograph.

## Read only what you need

This file is enough to start. Open the others only when the task calls for them, so that the context stays small.

| Task | Open |
|---|---|
| Any component | `references/components/INDEX.md`, then only the file for that component |
| Two components seem to fit | `references/choosing.md` |
| Any form | `references/forms.md` |
| Any icon, divider or line graphic | `references/svg.md` |
| A new section, component or effect that is not in the book, or a request for something original | `references/innovating.md` |
| Any wording | `references/language.md` |
| Homepage, sponsors, email, social, photographs, video, press | `references/tedx-rules.md` |
| Animation or timing | `references/motion.md` |
| An exact colour, size or spacing value | search `references/tokens.json`, or read `assets/tokens.css` |

Never open every component file at once.

## Set up (do this first)

1. Copy `assets/tokens.css`, `assets/stage.css` and `assets/stage.js` from this skill into the project (for example `src/styles/` and `public/`). Load them in that order. `stage.js` defines `window.TEDxStage` and has no dependencies, so it works in plain HTML, React, Next, Astro, Svelte or Vue. Call its helpers in an effect or `onMount`, and call `.destroy()` on the result, or `TEDxStage.destroy(root)`, when the element leaves. For smaller pages, load `core.min.css` and `core.min.js`, and add `forms.min.*` or `scenes.min.*` only where they are needed. Types are in `assets/stage.d.ts`, and `TEDxStage.version` returns the version.
2. Fonts: the Inter woff2 file is in `assets/fonts/` and tokens.css points at it. In an npm project you can instead `npm i @fontsource-variable/inter` and import `@fontsource-variable/inter/opsz.css`.
3. Put `data-theme="dark"` on `<html>`. The site is dark-first.
4. Logo: copy `assets/tedx-logo-on-dark.png` and `assets/tedx-logo-on-light.png` (2087x322) next to `stage.css`, and `assets/fonts/` next to `tokens.css`. If you move them, update the `--tx-logo` URLs at the top of `stage.css` and pass `{ logo: '/path/to/tedx-logo-on-dark.png' }` to `boot()`. Always show the complete picture: never crop, mask, cover or animate it, never use the "x" alone, and never redraw, retype or recolour it.

## Hard rules

- Exactly ONE red-filled thing per view (`.tx-btn--primary`). Everything else is secondary, quiet or inverse.
- Pages are colourful, not monochrome. Each session has one colour, set with `data-tone="blue"`, `"teal"` or `"plum"` on its speaker cards, session cards and programme rows. Keep the same colour for that session everywhere.
- Show people in full colour. Never use a black and white filter or a darkened portrait.
- Errors are amber (`--warn`), never red. Red text uses `--accent-ink`, never `--accent`.
- Status never relies on colour alone: icon or dot plus a word, set as plain text with no filled pill behind it.
- Inter throughout, because TED's organiser guide names it as the standard: 700 for headings and large numbers, 600 for buttons and labels, 400 for reading text, tabular numbers. Never heavier than 700, and nothing under 12px.
- Corners are softly rounded, never sharp and never a full pill: buttons and tabs use `--r-control` (12px), fields `--r-sm` (10px), cards `--r-lg` (14px), chips and labels `--r-xs` (6px); `--r-pill` is only for switches and progress tracks. No glow or coloured shadow under buttons or cards.
- Prefer rules to boxes: set lists, indexes and tables directly on the ground with a strong rule above and fine rules between rows. Keep cards for content that must stand apart.
- Every control is at least 44px tall. Keep the 2px white focus ring with a 3px offset.
- Black panels (hero, sign-up, 404) use `.tx-stage`, a plain flat ground. Place a photograph beside or below the words, never behind them.
- No emoji, no em dashes, no exclamation marks, no purple or blue gradients, no glassy blobs, no glows or tinted corners, no rendered stages, spotlights, curtains or beams of light, no clip art or drawn people, no coloured left borders on cards, no icon-in-circle feature grids, no stock or AI-generated faces.
- Respect `prefers-reduced-motion`: the helpers already do; anything you add must too (keep fades, drop movement).

## Go beyond the components

The components are the minimum standard, not the limit. You are encouraged to invent sections, layouts, interactions, graphics and motion that are not in this book, when they help the visitor and come from this event. Never refuse an idea, and never flatten it into cards, only because no component exists for it.

- **Fixed in every design:** the TEDx rules, true facts, the logo and name, the tokens (colour, type, spacing, corners, easing), one red-filled element per view, the SVG library, accessibility, and the form components for registration.
- **Open:** composition, scale, new sections and components, new motion (including canvas and WebGL when the page is complete without them), new line graphics and interactions. The page recipe below is a starting point, so reorder, merge or replace its sections when there is a reason.
- For a page or a principal section, first propose two or three directions, from safe to bold, unless the user asked for something exact. Prefix new classes with `ev-`, and never edit `stage.css` or `stage.js`.
- Provide a still version for reduced motion, a 360px layout and a plain fallback. At the end, list what you added and why.

Read `references/innovating.md` before you design anything new.

## Icons and SVG (required)

Take every icon and line graphic from `assets/svg/`, by the meaning given in `references/svg.md`. Never add another icon set, an icon font or an icon drawn from memory. If one is missing, take it from Lucide with a 1.75 line, and tell the user that you added it.

## Forms

This is a component library, so it contains no registration form, server or storage. `SignUpForm` is a sample pattern. Build the real form from the components, with the fields that the organising team confirms, and connect it to the project's own server.

- Pickers, steppers, tags, codes, switches and uploads submit through hidden inputs once you pass `name`. Never add a second input for them.
- `fileDrop` uploads nothing unless you pass `upload`. Never imitate progress or success.
- Check every answer again on the server. Never invent a price, a capacity or a deadline.

## Copy

Read `references/language.md` before writing any words on the page; it is the full guide, with examples. In short, write as the organising team of a professional conference: formal, clear and courteous, addressing "you" in sentence case, with no contractions or slang.

- Write full sentences, and join related ideas with a transition word (and, also, therefore, because, however, although, then, once, if, when), so the reader never has to guess how two ideas connect: "Seating is limited; therefore, each seat is held for 15 minutes."
- Never stack clipped fragments such as "Optional. Saved automatically. Free." Vary the transitions too, because repeating one becomes its own pattern.
- Lead each block with what the reader receives or must do, keep paragraphs to two or three sentences, and use lists only for parallel items.
- Labels stay short: buttons are verb first and two to four words ("Register to attend", "Reserve a seat"), and headings are short phrases with no full stop.
- Errors state what is needed, courteously: "Please enter your full name as it should appear on your ticket." Empty states say when things will appear.
- Turn questions used as openers into "If" sentences: "If you require assistance, please contact the organising team."
- Dates read "Saturday, 17 April 2027" and times "2:00 PM", in Manila time. The event is on Saturday, 17 April 2027, at Leong Hall, Ateneo de Manila University, and doors open at 1:00 PM (UTC+8). Write the name as "TEDxAteneodeManilaU".

## Page recipe (a starting point)

0. `.tx-hd` at the top, with a skip link.
1. Hero in `.tx-stage` with an h1 split with `words()`, one sentence in `.lead`, a countdown chip, one `.tx-btn--primary.tx-btn--lg` and one `.tx-btn--inverse`.
2. Ruled sections on `--app-bg`, spaced 48px (phones) to 64px (laptops), each opened by an `h2` and entered with `data-tx-reveal`.
3. Speakers grid of `.tx-speaker` cards, programme as `.tx-agenda`, FAQ as `.tx-acc`, and, once the team has confirmed the fields, a form that follows the SignUpForm pattern and ends with `TEDxStage.reserve()`.
4. Footer: `.tx-foot`, exactly as in the SiteFooter component, because TED requires its wording.
5. After render: `TEDxStage.reveal(document.body)`. On first visit only, play `boot()` over the page for up to 1.7s, then the short version afterwards.

## Components and helpers

Each row below has its own file in `references/components/`, with the guidelines and working markup. When you use one, copy its markup rather than writing it again. When none fits, design a new one, as "Go beyond the components" explains.

| Need | Use |
|---|---|
| Opening title sequence | `TEDxStage.boot(el, { mode: 'full' | 'short' })` |
| Scroll entrances | `data-tx-reveal="rise|focus|wipe|down|brighten"` + `style="--i:N"`, then `TEDxStage.reveal(root)` |
| Word-by-word headline | `TEDxStage.words(h1)` |
| Buttons | `.tx-btn` + `--primary|--secondary|--quiet|--inverse`, `--sm|--lg`, `--block`, `--icon`, `--arrow`, `--back`. A form step ends with `.tx-actions`: quiet Back, inverse Continue, and red only on the last step |
| Add to calendar | `TEDxStage.addToCalendar(btn, { title, start, end, where })`, a menu with Google, Apple, Outlook and a file |
| Async button | `TEDxStage.morph(btn, promise, { doneLabel })` |
| Countdown | `.tx-chip`, `.tx-count`, or `.tx-roll` + `TEDxStage.countdown(el, '2027-04-17T13:00:00+08:00')` |
| Tabs | `.tx-tabs` (segmented) or `.tx-utabs` (underline) + `TEDxStage.tabs(el)` |
| FAQ | `.tx-acc` (+ `--numbered`) + `TEDxStage.accordion(el, { single })` |
| Cards | `.tx-card`, `--raised`, `--lift`, `.tx-hero` |
| Speakers / programme | `.tx-speaker`, `.tx-agenda` |
| Form | `.tx-field`, `.tx-input`, `.tx-err`, `.tx-check`, `.tx-switch` + `TEDxStage.toggle(btn, { name })` |
| Registration finish | `TEDxStage.reserve(form, promise)` runs the whole ending: busy button, tick, ticket, confetti and calendar menu. It restores the form if the request fails |
| Confirmation email | `assets/email/registration-confirmed.html` and `.txt`, with `{{placeholders}}` to fill on the server |
| Theme statement that lights on scroll | `.tx-lit` + `TEDxStage.litText(el)`, once on a page |
| Speaker line-up (four to seven) | `.tx-lineup` + `TEDxStage.lineUp(el)`; names stay below the photographs |
| Speaker biography that opens from the card | `data-profile="id"` on `.tx-speaker` + `TEDxStage.speakerProfile(root)`; add `TEDxStage.speakerLight(root)` so that colour opens from the pointer |
| Event photographs | `.tx-gallery` + `TEDxStage.gallery(el)`; captions and credits stay below |
| Change of page | `TEDxStage.pageTransition(update, { kind: 'cover' \| 'fade' })`, one kind for the whole site |
| Wide picture that grows on scroll | `.tx-wide` + `TEDxStage.widePicture(el)`; the title stays above the photograph |
| What is on stage now | `TEDxStage.board(el, { cols, lines })`, then `.set(text)` when the programme moves on |
| Programme by session | `.tx-stack` + `TEDxStage.sessionStack(el)` |
| Index for a long page | `.tx-index` (+ `--page`) + `TEDxStage.sectionIndex(nav)` |
| Check-in at the door | `TEDxStage.tearTicket(ticket, { button, onTear })`; always include the button |
| Site navigation | `.tx-hd` + `TEDxStage.siteHeader(el)` |
| Whether people can register | `.tx-reg` + `TEDxStage.registrationStatus(el, { opens, closes, left })`, with real seat numbers only |
| Several people in one registration | `.tx-guests` + `TEDxStage.guestRows(el, { max })`, passed to `validateForm()` in `fields` |
| A last look before the final step | `.tx-review` + `TEDxStage.review(el, { form, items })`, then `.update()` when the step opens |
| Drafts of a long form | `TEDxStage.savedLine(el, { form, save })`; "Saved" appears only after `save` succeeds |
| Ticket states | `.tx-ticket--qr`, `--wait`, `--void`, and `TEDxStage.printTicket(ticket)` |
| Theme that fills the screen | `.tx-theme` + `TEDxStage.themeStatement(el)`, once on the website |
| Speaker not yet announced | `.tx-speaker.tx-speaker--tba`, with no silhouette and no stock photograph |
| Programme filter and changes | `.tx-filter` + `TEDxStage.agendaFilter(filter, list)`; `data-moved` and `data-cancelled` on a row |
| During and after the event | `.tx-phase` + `TEDxStage.eventPhase(el, { opens, ends })` |
| Social accounts | `.tx-social`, names and never company logos |
| Long lists | `TEDxStage.showMore(list, button, { step, noun, note })` |
| Search | `.tx-search` + `TEDxStage.search(el, { items })`, for more than about 20 entries |
| Ticket types compared | `.tx-compare`, with `data-label` on every cell |
| Words of a talk | `details.tx-transcript` below the video, from the approved captions |
| Consent for tracking | `.tx-consent` + `TEDxStage.privacyChoice(el, { id, onAccept })`, only when the website tracks visitors; both buttons stay equal |
| News for every visitor | `.tx-notice` + `TEDxStage.notice(el, { id })` |
| A talk video | `.tx-video` + `TEDxStage.talkVideo(el, { id, title })`; nothing loads from YouTube until it is played |
| Sponsors, never on the homepage | `.tx-sponsors` |
| Venue and directions | `.tx-venue` |
| Details not yet confirmed | `.tx-tbc` |
| Success | `.tx-ticket.is-new`, `TEDxStage.celebrate(el)`, `TEDxStage.toast(msg)` |
| Status | `.tx-status` + `--live|--ok|--warn|--info|--line` |
| Loading / empty | `.tx-skel`, `.tx-empty` + `TEDxStage.drawArt(svg)` |
| Toasts by type | `TEDxStage.toaster.success|info|warn|error(msg, o)`, `.loading(msg)` then `.done()`/`.fail()`, `.promise(p, { loading, success, error })` |
| Dialogs and sheets | `TEDxStage.dialog(el)` / `TEDxStage.sheet(el)` then `.open()` and `.close(value)`; alert dialogs confirm with a secondary button named for the outcome |
| Popover, tooltip, menu | `TEDxStage.popover(trigger, panel, { placement })`, `TEDxStage.tooltip(root)` for `[data-tip]`, `TEDxStage.menu(trigger, menu, { onSelect })` |
| Progress | `.tx-prog` or `.tx-ring` + `TEDxStage.progress(el).set(0..1)`; multi-step forms `TEDxStage.steps(el).go(i)` |
| Text fields | `TEDxStage.field(wrapper, { validate })` (floating label, clear, Show, email tick), `TEDxStage.counter(textarea, { max })`, `TEDxStage.phone(input)` for +63 |
| Choices | `.tx-checks`, radio cards `.tx-rcard`, `TEDxStage.segmented(fieldset)`, `.tx-switchrow` |
| Every form control | `name`, `required`, `disabled`, `emptyMessage`, `validate`; returns `value`, `set`, `reset`, `disable`, `validate`, `destroy` |
| Numbers | `TEDxStage.stepper(el, { min, max })`, `TEDxStage.slider(el)` (one or two thumbs), `TEDxStage.rating(el, { labels })` |
| Form validation | `TEDxStage.validateForm(form, { fields, groups, summary })` then `.check()` on submit; `TEDxStage.shake(el)` for a wrong field. Errors are amber, never red, and each one is a full sentence |
| One-time code | `TEDxStage.otp(el, { length: 6, onComplete })`, `TEDxStage.resend(btn, { seconds: 30 })` |
| File upload | `TEDxStage.fileDrop(el, { name, accept, maxBytes, maxFiles, upload })` |
| Dates and times | `TEDxStage.datePicker(field, { min, max, inline })`, `TEDxStage.dateRangePicker(field)`, `TEDxStage.typedDate(fieldset, { name, birthday: true })` for a date of birth, `TEDxStage.timeSlots(el)`, `TEDxStage.timeField(el, { step: 15 })`, `TEDxStage.timeWheel(el, { step: 5, value, onChange })` for phones, `TEDxStage.formatDate(d)` |
| Selects | `TEDxStage.select(el)` (wraps a real select), `TEDxStage.combobox(el, { options })`, `TEDxStage.tags(el, { options, max })` |
| Button motion | `TEDxStage.magnetic(btn)`, `TEDxStage.hold(btn, { onConfirm })`, `TEDxStage.copyButton(btn, text)`, `TEDxStage.burst(btn)`, `.tx-btn--shine`, `.tx-btn--arrow`, `.tx-share` |
| Text effects | `TEDxStage.scramble(el)`, `TEDxStage.wordRoll(el, words)`, `TEDxStage.odometer(el, value)` |
| Loaders | `.tx-load` with a type (`--ring`, `--dots`, `--voice`, `--dial`) and a size (`--xs` to `--xl`); `TEDxStage.pageBar()` for page changes; `.tx-skel` with `TEDxStage.skeleton(el).done(content)` for layouts |
| Loading logo | `.tx-loader` holding the lockup + `TEDxStage.loader(el, { label, short })`, `.progress(0 to 1)` when the real figure is known, then `.done()` when data arrives. The logo stays whole and still |

## Before you finish

1. Where Node is available, run `node scripts/check-tedx.mjs <your pages folder> --home <your homepage.html>` from this skill, and fix everything it lists. It finds wrong names, a missing licence line, missing homepage items, sponsors on the homepage, emoji and dashes.
2. The script cannot see images. Therefore, check by eye that the logo is complete and on solid black or white, that nothing sits on a photograph, and that each photographer is credited.
3. Confirm that each view has one red button, that errors are amber, and that nothing was invented.
4. Tell the user which TEDx rules applied, name anything new that you designed and any icon you added, and list any placeholder that still needs real information.
