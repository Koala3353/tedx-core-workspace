import pathlib, shutil, re, subprocess
B = pathlib.Path(__file__).resolve().parent.parent
P = B/'project'; K = B/'ai-kit'/'tedx-stage'

def shipped(t):
    """Markup that people copy uses the stage pictures, because the stock photographs stay on this site."""
    t = re.sub(r'<img src="/_sample/(speaker|hall)-(\d)\.webp"([^>]*?) alt="[^"]*"', lambda m: '<img src="stage/%s.webp"%s alt="[Describe the photograph]"' % ('photo-' + m.group(2) if m.group(1) == 'speaker' else 'seats', m.group(3)), t)
    t = t.replace('/_sample/sample-qr.png', '[Address of the entry code]')
    t = re.sub(r'/_sample/hall-\d', 'stage/seats', t); t = re.sub(r'/_sample/speaker-(\d)', r'stage/photo-\1', t)
    t = re.sub(r' *<p class="tx-cap"[^>]*>[^<]*(?:stock photograph|models in)[^<]*</p>\n?', '', t)
    t = t.replace('This is a stock photograph of another hall, so replace it with a picture of the venue. ', '').replace('This is a stock photograph of another hall. ', '')
    return t.replace('/_stage/', 'stage/')

def bundle(ext):
    """bundle.css/js plus every fragment in components/_parts, in name order."""
    base = (P / 'components' / ('bundle.' + ext)).read_text()
    return (base + ''.join('\n' + f.read_text() for f in sorted((P / 'components' / '_parts').glob('*.' + ext)))).replace('{{VERSION}}', (P / 'VERSION').read_text().strip())

URL = 'https://claude.ai/artifact/QVQfcMNg4GR96SQvYYYUvm'
SHORT = (P/'tedx-rules-short.md').read_text().strip()
skill = f'''---
name: tedx-stage
description: Brand and motion system for the TEDxAteneodeManilaU public website (event info, speakers, programme, sign-up). Use whenever building, styling, animating or writing copy for any TEDxAteneodeManilaU page, component, email or social graphic, or when someone mentions TEDx Ateneo, the event site, the stage look, or this brand.
---

# TEDxAteneodeManilaU Stage

The look is corporate and formal: a near-black ground, one typeface, softly rounded corners, fine rules, and TED red once per view. Its character comes from type, photographs and motion that rises, pauses and settles like a voice. Full brand book with live previews: {URL}

## TEDx rules (above everything else)

{SHORT}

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
4. Logo: copy `assets/tedx-logo-on-dark.png` and `assets/tedx-logo-on-light.png` (2087x322) next to `stage.css`, and `assets/fonts/` next to `tokens.css`. If you move them, update the `--tx-logo` URLs at the top of `stage.css` and pass `{{ logo: '/path/to/tedx-logo-on-dark.png' }}` to `boot()`. Always show the complete picture: never crop, mask, cover or animate it, never use the "x" alone, and never redraw, retype or recolour it.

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
| Opening title sequence | `TEDxStage.boot(el, {{ mode: 'full' | 'short' }})` |
| Scroll entrances | `data-tx-reveal="rise|focus|wipe|down|brighten"` + `style="--i:N"`, then `TEDxStage.reveal(root)` |
| Word-by-word headline | `TEDxStage.words(h1)` |
| Buttons | `.tx-btn` + `--primary|--secondary|--quiet|--inverse`, `--sm|--lg`, `--block`, `--icon`, `--arrow`, `--back`. A form step ends with `.tx-actions`: quiet Back, inverse Continue, and red only on the last step |
| Add to calendar | `TEDxStage.addToCalendar(btn, {{ title, start, end, where }})`, a menu with Google, Apple, Outlook and a file |
| Async button | `TEDxStage.morph(btn, promise, {{ doneLabel }})` |
| Countdown | `.tx-chip`, `.tx-count`, or `.tx-roll` + `TEDxStage.countdown(el, '2027-04-17T13:00:00+08:00')` |
| Tabs | `.tx-tabs` (segmented) or `.tx-utabs` (underline) + `TEDxStage.tabs(el)` |
| FAQ | `.tx-acc` (+ `--numbered`) + `TEDxStage.accordion(el, {{ single }})` |
| Cards | `.tx-card`, `--raised`, `--lift`, `.tx-hero` |
| Speakers / programme | `.tx-speaker`, `.tx-agenda` |
| Form | `.tx-field`, `.tx-input`, `.tx-err`, `.tx-check`, `.tx-switch` + `TEDxStage.toggle(btn, {{ name }})` |
| Registration finish | `TEDxStage.reserve(form, promise)` runs the whole ending: busy button, tick, ticket, confetti and calendar menu. It restores the form if the request fails |
| Confirmation email | `assets/email/registration-confirmed.html` and `.txt`, with `{{{{placeholders}}}}` to fill on the server |
| Theme statement that lights on scroll | `.tx-lit` + `TEDxStage.litText(el)`, once on a page |
| Speaker line-up (four to seven) | `.tx-lineup` + `TEDxStage.lineUp(el)`; names stay below the photographs |
| Speaker biography that opens from the card | `data-profile="id"` on `.tx-speaker` + `TEDxStage.speakerProfile(root)`; add `TEDxStage.speakerLight(root)` so that colour opens from the pointer |
| Event photographs | `.tx-gallery` + `TEDxStage.gallery(el)`; captions and credits stay below |
| Change of page | `TEDxStage.pageTransition(update, {{ kind: 'cover' \| 'fade' }})`, one kind for the whole site |
| Wide picture that grows on scroll | `.tx-wide` + `TEDxStage.widePicture(el)`; the title stays above the photograph |
| What is on stage now | `TEDxStage.board(el, {{ cols, lines }})`, then `.set(text)` when the programme moves on |
| Programme by session | `.tx-stack` + `TEDxStage.sessionStack(el)` |
| Index for a long page | `.tx-index` (+ `--page`) + `TEDxStage.sectionIndex(nav)` |
| Check-in at the door | `TEDxStage.tearTicket(ticket, {{ button, onTear }})`; always include the button |
| Site navigation | `.tx-hd` + `TEDxStage.siteHeader(el)` |
| Whether people can register | `.tx-reg` + `TEDxStage.registrationStatus(el, {{ opens, closes, left }})`, with real seat numbers only |
| Several people in one registration | `.tx-guests` + `TEDxStage.guestRows(el, {{ max }})`, passed to `validateForm()` in `fields` |
| A last look before the final step | `.tx-review` + `TEDxStage.review(el, {{ form, items }})`, then `.update()` when the step opens |
| Drafts of a long form | `TEDxStage.savedLine(el, {{ form, save }})`; "Saved" appears only after `save` succeeds |
| Ticket states | `.tx-ticket--qr`, `--wait`, `--void`, and `TEDxStage.printTicket(ticket)` |
| Theme that fills the screen | `.tx-theme` + `TEDxStage.themeStatement(el)`, once on the website |
| Speaker not yet announced | `.tx-speaker.tx-speaker--tba`, with no silhouette and no stock photograph |
| Programme filter and changes | `.tx-filter` + `TEDxStage.agendaFilter(filter, list)`; `data-moved` and `data-cancelled` on a row |
| During and after the event | `.tx-phase` + `TEDxStage.eventPhase(el, {{ opens, ends }})` |
| Social accounts | `.tx-social`, names and never company logos |
| Long lists | `TEDxStage.showMore(list, button, {{ step, noun, note }})` |
| Search | `.tx-search` + `TEDxStage.search(el, {{ items }})`, for more than about 20 entries |
| Ticket types compared | `.tx-compare`, with `data-label` on every cell |
| Words of a talk | `details.tx-transcript` below the video, from the approved captions |
| Consent for tracking | `.tx-consent` + `TEDxStage.privacyChoice(el, {{ id, onAccept }})`, only when the website tracks visitors; both buttons stay equal |
| News for every visitor | `.tx-notice` + `TEDxStage.notice(el, {{ id }})` |
| A talk video | `.tx-video` + `TEDxStage.talkVideo(el, {{ id, title }})`; nothing loads from YouTube until it is played |
| Sponsors, never on the homepage | `.tx-sponsors` |
| Venue and directions | `.tx-venue` |
| Details not yet confirmed | `.tx-tbc` |
| Success | `.tx-ticket.is-new`, `TEDxStage.celebrate(el)`, `TEDxStage.toast(msg)` |
| Status | `.tx-status` + `--live|--ok|--warn|--info|--line` |
| Loading / empty | `.tx-skel`, `.tx-empty` + `TEDxStage.drawArt(svg)` |
| Toasts by type | `TEDxStage.toaster.success|info|warn|error(msg, o)`, `.loading(msg)` then `.done()`/`.fail()`, `.promise(p, {{ loading, success, error }})` |
| Dialogs and sheets | `TEDxStage.dialog(el)` / `TEDxStage.sheet(el)` then `.open()` and `.close(value)`; alert dialogs confirm with a secondary button named for the outcome |
| Popover, tooltip, menu | `TEDxStage.popover(trigger, panel, {{ placement }})`, `TEDxStage.tooltip(root)` for `[data-tip]`, `TEDxStage.menu(trigger, menu, {{ onSelect }})` |
| Progress | `.tx-prog` or `.tx-ring` + `TEDxStage.progress(el).set(0..1)`; multi-step forms `TEDxStage.steps(el).go(i)` |
| Text fields | `TEDxStage.field(wrapper, {{ validate }})` (floating label, clear, Show, email tick), `TEDxStage.counter(textarea, {{ max }})`, `TEDxStage.phone(input)` for +63 |
| Choices | `.tx-checks`, radio cards `.tx-rcard`, `TEDxStage.segmented(fieldset)`, `.tx-switchrow` |
| Every form control | `name`, `required`, `disabled`, `emptyMessage`, `validate`; returns `value`, `set`, `reset`, `disable`, `validate`, `destroy` |
| Numbers | `TEDxStage.stepper(el, {{ min, max }})`, `TEDxStage.slider(el)` (one or two thumbs), `TEDxStage.rating(el, {{ labels }})` |
| Form validation | `TEDxStage.validateForm(form, {{ fields, groups, summary }})` then `.check()` on submit; `TEDxStage.shake(el)` for a wrong field. Errors are amber, never red, and each one is a full sentence |
| One-time code | `TEDxStage.otp(el, {{ length: 6, onComplete }})`, `TEDxStage.resend(btn, {{ seconds: 30 }})` |
| File upload | `TEDxStage.fileDrop(el, {{ name, accept, maxBytes, maxFiles, upload }})` |
| Dates and times | `TEDxStage.datePicker(field, {{ min, max, inline }})`, `TEDxStage.dateRangePicker(field)`, `TEDxStage.typedDate(fieldset, {{ name, birthday: true }})` for a date of birth, `TEDxStage.timeSlots(el)`, `TEDxStage.timeField(el, {{ step: 15 }})`, `TEDxStage.timeWheel(el, {{ step: 5, value, onChange }})` for phones, `TEDxStage.formatDate(d)` |
| Selects | `TEDxStage.select(el)` (wraps a real select), `TEDxStage.combobox(el, {{ options }})`, `TEDxStage.tags(el, {{ options, max }})` |
| Button motion | `TEDxStage.magnetic(btn)`, `TEDxStage.hold(btn, {{ onConfirm }})`, `TEDxStage.copyButton(btn, text)`, `TEDxStage.burst(btn)`, `.tx-btn--shine`, `.tx-btn--arrow`, `.tx-share` |
| Text effects | `TEDxStage.scramble(el)`, `TEDxStage.wordRoll(el, words)`, `TEDxStage.odometer(el, value)` |
| Loaders | `.tx-load` with a type (`--ring`, `--dots`, `--voice`, `--dial`) and a size (`--xs` to `--xl`); `TEDxStage.pageBar()` for page changes; `.tx-skel` with `TEDxStage.skeleton(el).done(content)` for layouts |
| Loading logo | `.tx-loader` holding the lockup + `TEDxStage.loader(el, {{ label, short }})`, `.progress(0 to 1)` when the real figure is known, then `.done()` when data arrives. The logo stays whole and still |

## Before you finish

1. Where Node is available, run `node scripts/check-tedx.mjs <your pages folder> --home <your homepage.html>` from this skill, and fix everything it lists. It finds wrong names, a missing licence line, missing homepage items, sponsors on the homepage, emoji and dashes.
2. The script cannot see images. Therefore, check by eye that the logo is complete and on solid black or white, that nothing sits on a photograph, and that each photographer is credited.
3. Confirm that each view has one red button, that errors are amber, and that nothing was invented.
4. Tell the user which TEDx rules applied, name anything new that you designed and any icon you added, and list any placeholder that still needs real information.
'''
for d in ('assets', 'references', 'scripts'): (K/d).mkdir(parents=True, exist_ok=True)
(K/'SKILL.md').write_text(skill)
shutil.copy(P/'tokens.css', K/'assets'/'tokens.css')
(K/'assets'/'stage.css').write_text(bundle('css').replace('/_blob/abc10a5df8b03ed8197d6ffad0e1e175','tedx-logo-on-dark.png').replace('/_blob/8f463a03ca04e691ae53379b7fe9a8f3','tedx-logo-on-light.png'))
shutil.copytree(P/'fonts', K/'assets'/'fonts', dirs_exist_ok=True)
(K/'assets'/'stage.js').write_text(bundle('js').replace("'/_blob/abc10a5df8b03ed8197d6ffad0e1e175'",'LOGO').replace('(function () {', "(function () {\n  var LOGO = document.currentScript && document.currentScript.src ? new URL('tedx-logo-on-dark.png', document.currentScript.src).href : 'tedx-logo-on-dark.png';", 1))
shutil.copy(P/'tokens.json', K/'references'/'tokens.json')
import json
ix = json.loads((P/'svg'/'index.json').read_text())
shutil.rmtree(K/'assets'/'svg', ignore_errors=True); shutil.copytree(P/'svg', K/'assets'/'svg')
guide = (P/'svg.md').read_text().replace('{{ICONS}}', str(len(ix['icons']))).replace('{{GRAPHICS}}', str(len(ix['graphics'])))
guide += '\n## Index\n\nThe files are in `assets/svg/icons/`, `assets/svg/graphics/` and `assets/svg/sprite.svg`.\n'
for g in dict.fromkeys(i['group'] for i in ix['icons']):
    guide += '\n### %s\n\n' % g + '\n'.join('- `%s`: %s' % (i['name'], i['use']) for i in ix['icons'] if i['group'] == g) + '\n'
guide += '\n### Graphics\n\n' + '\n'.join('- `%s`: %s' % (x['name'], x['use']) for x in ix['graphics']) + '\n'
(K/'references'/'svg.md').write_text(guide)
for n in ('innovating.md', 'choosing.md', 'forms.md', 'CHANGELOG.md'): shutil.copy(P/n, K/'references'/n)
shutil.copy(P/'stage.d.ts', K/'assets'/'stage.d.ts')
shutil.copy(P/'motion.md', K/'references'/'motion.md')
shutil.copy(P/'language.md', K/'references'/'language.md')
shutil.copy(P/'tedx-rules.md', K/'references'/'tedx-rules.md')
shutil.copytree(P/'email', K/'assets'/'email', dirs_exist_ok=True)
# components reference: one small file each, so an AI tool opens only the one it needs
C = K/'references'/'components'
shutil.rmtree(C, ignore_errors=True); C.mkdir()
(K/'references'/'components.md').unlink(missing_ok=True)
index = ['# Components\n\nOpen only the file you need. Each one holds the guidelines and then working markup.\n\n| File | What it is |\n|---|---|']
for d in sorted((P/'components').iterdir()):
    r = d/'README.md'; h = d/'preview.html'
    if not r.exists(): continue
    html = shipped(h.read_text()).replace('/_blob/abc10a5df8b03ed8197d6ffad0e1e175','tedx-logo-on-dark.png').replace('/_blob/8f463a03ca04e691ae53379b7fe9a8f3','tedx-logo-on-light.png')
    m = re.search(r'<body>\n(.*)</body>', html, re.S)
    st = re.search(r'<style>(.*?)</style>', html, re.S)
    snip = (d/'code.html').read_text().strip() if (d/'code.html').exists() else (('<style>' + st.group(1).rstrip() + '\n</style>\n') if st and st.group(1).strip() else '') + (m.group(1).strip() if m else '')
    (C/(d.name + '.md')).write_text(r.read_text().strip() + '\n\n## Working markup\n\n```html\n' + snip + '\n```\n')
    first = re.sub(r'^# .*\n+', '', r.read_text().strip()).split('\n')[0]
    index.append('| `%s.md` | %s |' % (d.name, re.split(r'(?<=\.)\s', first, maxsplit=1)[0].replace('|', '\\|')))
(C/'INDEX.md').write_text('\n'.join(index) + '\n')
(K/'scripts').mkdir(exist_ok=True)
shutil.copy(P/'scripts'/'check-tedx.mjs', K/'scripts'/'check-tedx.mjs')
for f in ('tedx-logo-on-dark.png','tedx-logo-on-light.png'):
    shutil.copy(P/'assets'/'Logos'/f, K/'assets'/f)
subprocess.run(['node', str(B/'tools'/'split.mjs')], check=True)
print('skill written')
