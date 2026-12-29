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
description: Brand and component system for the TEDxAteneodeManilaU event website, built from the core team dashboard, with buttons, inputs and calendars. Use whenever building, styling, animating or writing copy for any TEDxAteneodeManilaU page, component, email or social graphic, or when someone mentions TEDx Ateneo, the event site, the stage look, or this brand.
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
| Any email | `references/email.md`, then a template in `assets/email/` |
| Animation or timing | `references/motion.md` |
| An exact colour, size or spacing value | search `references/tokens.json`, or read `assets/tokens.css` |

Never open every component file at once.

## Set up (do this first)

1. Copy `assets/tokens.css`, `assets/stage.css` and `assets/stage.js` from this skill into the project (for example `src/styles/` and `public/`). Load them in that order. `stage.js` defines `window.TEDxStage` and has no dependencies, so it works in plain HTML, React, Next, Astro, Svelte or Vue. Call its helpers in an effect or `onMount`, and call `.destroy()` on the result, or `TEDxStage.destroy(root)`, when the element leaves. For smaller pages, load `core.min.css` and `core.min.js`, and add `forms.min.*` only on pages with forms. Types are in `assets/stage.d.ts`, and `TEDxStage.version` returns the version.
2. Fonts: the Inter woff2 file is in `assets/fonts/` and tokens.css points at it. In an npm project you can instead `npm i @fontsource-variable/inter` and import `@fontsource-variable/inter/opsz.css`.
3. Put `data-theme="dark"` on `<html>`. The site is dark-first.
4. Logo: copy `assets/tedx-logo-on-dark.png` and `assets/tedx-logo-on-light.png` (2087x322) next to `stage.css`, and `assets/fonts/` next to `tokens.css`. If you move them, update the `--tx-logo` URLs at the top of `stage.css`. Always show the complete picture: never crop, mask, cover or animate it, never use the "x" alone, and never redraw, retype or recolour it.

## Hard rules

- Exactly ONE red-filled thing per view (`.tx-btn--primary`). Everything else is secondary, quiet or inverse.
- Colour carries meaning: green is finished, amber needs attention, blue is information, and charts use `--c1`, `--c2` and `--c3` in order.
- Show people in full colour. Never use a black and white filter or a darkened portrait.
- Errors are amber (`--warn`), never red. Red text uses `--accent-ink`, never `--accent`.
- Status never relies on colour alone: icon or dot plus a word, set as plain text with no filled pill behind it.
- Inter throughout, because TED's organiser guide names it as the standard: 700 for headings and large numbers, 600 for buttons and labels, 400 for reading text, tabular numbers. Never heavier than 700, and nothing under 12px.
- Corners are softly rounded, never sharp and never a full pill: buttons and tabs use `--r-control` (12px), fields `--r-sm` (12px), task cards `--r-md` (16px), cards and lists `--r-lg` (20px), the main card `--r-xl` (28px), checkboxes `--r-xs` (8px); `--r-pill` is only for switches and progress tracks. No glow or coloured shadow under buttons or cards.
- Group rows on one surface with fine rules between them (`.tx-list`, `.tx-table`), and never place a card inside another.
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

This is a component library, so it contains no registration form, server or storage. Build the real form from the components, with the fields that the organising team confirms, and connect it to the project's own server.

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

1. `.tx-side` or `.tx-tabbar` for the pages, with a skip link before it.
2. `.tx-ph`: an `h1`, up to four facts and the secondary actions.
3. One red button for the thing to do now, usually inside `.tx-next` or `.tx-hero`.
4. Sections titled with `.tx-sect`, 32 to 48px apart, each holding one list, table, board or chart.
5. Speaker, programme, venue, sponsor and ticket sections are not in the library, on purpose. Design them with the tokens, `references/innovating.md` and the TEDx rules.
6. On the homepage, copy "What is TEDx?" and the licence line from "The required text" in `references/tedx-rules.md`.

## Components and helpers

Each row below has its own file in `references/components/`, with the guidelines and working markup. When you use one, copy its markup rather than writing it again. When none fits, design a new one, as "Go beyond the components" explains.

| Need | Use |
|---|---|
| Site or app menu | `.tx-side` on laptops, `.tx-tabbar` on phones, with `aria-current="page"` |
| Top of a page | `.tx-ph`, then `.tx-sect` for each section title |
| What to do now | `.tx-next` with `TEDxStage.steps(el)` and one red button |
| Rows of people, tasks or files | `.tx-list` > `li` > `.tx-item`, with `.tx-av` for a person |
| Figures at the top | `.tx-stats` > `.tx-stat` (+ `--warn` for one) |
| Charts | `.tx-chart` + `TEDxStage.chart(el)`; `.tx-bars`, `TEDxStage.columns(el, {{ label, series, points }})`, `.tx-heat` |
| Table | `.tx-table` around a real table, `is-num` for figures |
| Board | `.tx-lanes` > `.tx-tcard`, moved with `TEDxStage.menu()` |
| Checklist | `.tx-todo` + `TEDxStage.checklist(el, {{ onChange }})` |
| Unsaved changes | `.tx-savebar` + `TEDxStage.saveBar(bar, form, {{ onSave }})` |
| Buttons | `.tx-btn` + `--primary|--secondary|--quiet|--inverse`, `--sm|--lg`, `--block`, `--icon`, `--arrow`, `--back`. A form step ends with `.tx-actions`: quiet Back, inverse Continue, and red only on the last step |
| Add to calendar | `TEDxStage.addToCalendar(btn, {{ title, start, end, where }})`, a menu with Google, Apple, Outlook and a file |
| Async button | `TEDxStage.morph(btn, promise, {{ doneLabel }})` |
| Countdown | `.tx-chip`, `.tx-count`, or `.tx-roll` + `TEDxStage.countdown(el, '2027-04-17T13:00:00+08:00')` |
| Tabs | `.tx-utabs` + `TEDxStage.tabs(el)` |
| FAQ | `.tx-acc` (+ `--numbered`) + `TEDxStage.accordion(el, {{ single }})` |
| Cards | `.tx-card`, `--raised`, `--lift`, `.tx-hero` |
| Form | `.tx-field`, `.tx-input`, `.tx-err`, `.tx-check`, `.tx-switch` + `TEDxStage.toggle(btn, {{ name }})` |
| News for every visitor | `.tx-notice` + `TEDxStage.notice(el, {{ id }})` |
| Success | `TEDxStage.toast(msg)`, and `TEDxStage.celebrate(el)` for something finished |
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
| Dates and times | `TEDxStage.datePicker(field, {{ min, max, inline }})`, `TEDxStage.dateRangePicker(field)`, `TEDxStage.typedDate(fieldset, {{ name, birthday: true }})` for a date of birth, `TEDxStage.timeSlots(el)`, `TEDxStage.timeField(el, {{ step: 15 }})`, `TEDxStage.formatDate(d)` |
| Selects | `TEDxStage.select(el)` (wraps a real select), `TEDxStage.multiChoice(el, {{ empty, all }})` for a dropdown of checkboxes, `TEDxStage.combobox(el, {{ options }})`, `TEDxStage.tags(el, {{ options, max }})` |
| Button motion | `TEDxStage.magnetic(btn)`, `TEDxStage.hold(btn, {{ onConfirm }})`, `TEDxStage.copyButton(btn, text)`, `TEDxStage.burst(btn)`, `.tx-btn--shine`, `.tx-btn--arrow`, `.tx-share` |
| Placeholders | `.tx-skel` with `TEDxStage.skeleton(el).done(content)` |
| A page or section is opening | `TEDxStage.pageLoader({{ label }})` with `.start()` and `.stop()`, or `TEDxStage.particles(el, {{ label }})` inside an element |
| A list or section is loading | `TEDxStage.sectionLoader(el, {{ rows, label }})`, then `.done()`. Inside text, `<span class="tx-dotring">`. Buttons and toasts already have it |
| A picture made of dots | `.tx-dotpic` + `TEDxStage.dotShape(el, {{ picture: svg, motion }})`, `.show(next)`, `.pulse()`. One in each view |
| A final step | a normal button that opens a dialog holding `<button class="tx-slide">` + `TEDxStage.slide(btn, {{ action, onConfirm, onDone, doneLabel, onError }})`. Never leave the slider on the page |
| Email | templates in `assets/email/`, with the rules in `references/email.md` |
| Loading logo | `.tx-loader` holding the lockup + `TEDxStage.loader(el, {{ label, short }})`, `.say(text)` for the line below it, `.progress(0 to 1)` when the real figure is known, then `.done()` when data arrives. The logo stays whole and still |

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
shutil.rmtree(K/'assets'/'email', ignore_errors=True); shutil.copytree(P/'email', K/'assets'/'email', ignore=shutil.ignore_patterns('small', '.DS_Store'))
for n in ('innovating.md', 'choosing.md', 'forms.md', 'email.md', 'CHANGELOG.md'): shutil.copy(P/n, K/'references'/n)
shutil.copy(P/'stage.d.ts', K/'assets'/'stage.d.ts')
shutil.copy(P/'motion.md', K/'references'/'motion.md')
shutil.copy(P/'language.md', K/'references'/'language.md')
shutil.copy(P/'tedx-rules.md', K/'references'/'tedx-rules.md')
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
