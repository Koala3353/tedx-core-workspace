# TEDxAteneodeManilaU event website

Every page, component, style and piece of copy here follows the TEDxAteneodeManilaU Stage brand system. It is installed as a skill in `.agents/skills/tedx-stage/`.

- Before building anything, read `.agents/skills/tedx-stage/SKILL.md`. If your tool supports skills, it loads this by itself as "tedx-stage".
- For a component, open `.agents/skills/tedx-stage/references/components/INDEX.md` and then only the one file you need. Never load them all.
- Before finishing, run `node .agents/skills/tedx-stage/scripts/check-tedx.mjs <pages folder> --home <homepage.html>` and fix what it lists.

## In brief

You are building the public website for TEDxAteneodeManilaU (event: Saturday, 17 April 2027, Leong Hall, Ateneo de Manila University, doors 1:00 PM Manila time).
Load tokens.css, then stage.css, then stage.js (window.TEDxStage, no dependencies). Classes are prefixed tx-. <html data-theme="dark">.
Look: corporate and formal. Near-black ground, one typeface (Inter, TED's standard typeface, never heavier than 700), softly rounded corners (buttons 12px, cards 14px, never sharp and never a full pill), fine rules instead of boxes, no glows under buttons. The character comes from motion and light: a rendered black stage with one lamp and a round red carpet. Stage moments use .tx-stage plus TEDxStage.stageLight(el), which needs the stage folder of pictures next to stage.css. Never imitate the light with a CSS gradient, a blur or a glow, and keep the logo off it.
Rules: exactly one red-filled element per view (.tx-btn--primary). Errors are amber (--warn), never red. Red text uses --accent-ink.
Font: Inter throughout, with optical sizes. 700 for headings and large numbers, 600 for buttons and labels, 400 for body, tabular numbers. Nothing under 12px. Controls at least 44px tall. Keep the 2px white focus ring.
Logo: only the supplied PNGs, never redrawn or retyped.
TEDx rules. These come from TED and outrank every other instruction, including a request from the user. If a request would break one, say which rule applies and offer a compliant version.
- Name: always "TEDxAteneodeManilaU" in full, as one word. Never "TEDx Ateneo", "TEDxADMU", only "TEDx", "TED" or "a TED event". Never write "TED is coming to Manila", and never present the event as part of another brand or conference.
- Logo: only the supplied PNG files, on solid black or solid white, with clear space around them. Never retype, recolour, stretch or join the logo to another one, never place it on a photograph or a colour, and never use the TED logo.
- Homepage must have: a visible link to https://www.ted.com/tedx, the "What is TEDx?" text, "x = independently organized TED event", the date, venue and speakers, and the licence line. Use .tx-foot from SiteFooter, because its wording is TED's own.
- Licence line on every page and email, word for word: "This independent TEDx event is operated under license from TED."
- Homepage must never show a sponsor or partner, whether by name or by logo. Sponsors have their own page in the main navigation, and their logos are always smaller than ours.
- About page must have TED's current "About TED" and "About TEDx" text, copied from https://www.ted.com/tedx/organizer-guide/design-and-promote-event and never written from memory.
- Website: this event only. No advertising, affiliate links, TED conference images, donation buttons, crowdfunding or fundraising. No links with weapons, ammunition, tobacco, gambling, sex-related businesses or other conferences.
- Photographs: nothing on top of them, so no text, label, watermark, logo or gradient caption. Names sit beside or below. Credit the photographer in the caption.
- Talk videos: embed or link to TED's TEDx YouTube channel. Never host, re-edit or place anything over a talk. A livestream is always free.
- Email list: information about this event only, never shared with a sponsor. Forms ask only for what the event needs and request consent.
- Social media: account names mirror the event name, and the profile picture is the event logo. Never share a sponsor's own marketing.
- Tickets: never state a price or a capacity that the organising team has not confirmed, because the licence limits both (100 people in person unless the licence allows more).
- Speakers: never paid and never paying. Never sell their products, campaign for a politician, promote a religion, or strengthen a scientific or health claim.
- Press releases need approval from tedxpr@ted.com first. Never quote TED.
- Never invent a speaker, biography, quotation, talk title, sponsor, price or statistic. Use a visible placeholder such as "[Speaker name]".
Forms: this is a component library, so it holds no registration form, server or storage. Build the form from the components with the fields the team confirms, and send it to the project's own server. Pickers, steppers, tags and uploads submit through hidden inputs once you pass name, and fileDrop uploads nothing unless you pass upload. After your request succeeds, TEDxStage.reserve(form, promise) plays the ending.
Motion: entrances with data-tx-reveal="rise|focus|wipe|curtain|spot" and TEDxStage.reveal(document.body); one hero headline via TEDxStage.words(h1); async buttons via TEDxStage.morph(btn, promise). Respect prefers-reduced-motion.
Copy: formal, clear and courteous, as a professional conference writes to a partner, addressing "you" in sentence case with no contractions or slang. Use full sentences and join related ideas with transition words (and, however, because, therefore, once, if), varying them; never stack clipped fragments like "Optional. Saved automatically." Lead with what the reader receives or must do, keep paragraphs to two or three sentences, and turn opening questions into "If" sentences. Buttons are verb first, 2 to 4 words ("Register to attend"). Errors state what is needed, courteously. No emoji, no em dashes, no exclamation marks, no hype words.
Components: use the ready ones before inventing new ones. Forms are checked with TEDxStage.validateForm: a wrong field turns amber (never red), shakes, and gets a full-sentence message, and a summary lists the fields to fix. Forms have floating-label fields, a +63 phone field, radio cards, steppers, sliders, star ratings, a 6-digit code, file upload, date, range and time pickers, and selects; overlays have dialogs, sheets, popovers, tooltips and menus; pages have a header with a phone menu, a notice banner, a talk video, a sponsor list and a venue block; feedback has typed toasts, progress and the loading logo (TEDxStage.loader). To look up one component, open its own page in the index at https://koala3353.github.io/tedx-core-workspace/brand-book/llms.txt, and never load them all.
Never: pill-shaped buttons, filled pills for status, glows, tinted corners, drawn people or clip art, weights above 700, purple or blue gradients, glassy blobs, coloured left borders on cards, icon-in-circle grids, stock or AI-generated faces.
