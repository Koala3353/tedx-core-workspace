This brand book defines how TEDxAteneodeManilaU presents itself in public. The identity is formal and restrained: a near-black ground, precise typography, fine rules and TED red used once per view. Motion supplies the character, and it is drawn from a voice: it rises, pauses and settles. Apply it to the event information, speaker, programme and registration pages, and to all supporting material.

The event is on Saturday, 17 April 2027, at Leong Hall, Ateneo de Manila University, and doors open at 1:00 PM Manila time (UTC+8).

## Using this system

- Load `tokens.css`, then `components/bundle.css`, then `components/bundle.js`. The script defines `window.TEDxStage` and needs no dependencies or framework, and every class is prefixed `tx-`.
- Pages that need less can load `core`, `forms` and `scenes` instead, in that order, and each has a minified copy. `stage.d.ts` holds the types, and `TEDxStage.version` returns the version in use.
- In React, Vue or Svelte, start a helper once its element is on the page, and call `destroy()` when it leaves. `TEDxStage.destroy(root)` undoes everything inside an element.
- **Designing beyond the book** explains how to add something new. The components are the minimum standard, not the limit.
- **Choosing a component** says which one to use when several fit, and **Forms** explains what each control submits. This is a component library, so the real registration form, its fields and its server belong to the event site.
- Fonts are self-hosted as `fonts/inter-latin-opsz-normal.woff2` (Inter Variable with optical sizes, 100 to 900). In a Vite or Next project, install `@fontsource-variable/inter` and import `@fontsource-variable/inter/opsz.css` instead.
- Set `data-theme="dark"` on `<html>` by default. The light theme exists and is complete, but the public site is dark-first.
- If you are building with an AI tool, read the **Use with AI** section, which has one skill for Claude, ChatGPT and Gemini, and a brief for every other tool.

## Content fundamentals

The voice is formal, clear and courteous. We write full sentences without contractions, address the reader as "you", and join related ideas with transition words such as and, however, because, therefore and once. We therefore write "Doors open at 1:00 PM, and the first talk begins at 2:00 PM." rather than "Doors 1 PM. Talks 2 PM."

Use sentence case everywhere, including buttons and headings. Buttons start with a verb and run two to four words, such as "Register to attend" or "Reserve a seat", while errors state what is needed, as in "Please enter your full name as it should appear on your ticket." Dates and times read "Saturday, 17 April 2027" and "2:00 PM", always in Manila time.

The event is always "TEDxAteneodeManilaU", written as one word with that casing, and every page with the logo carries the line "This independent TEDx event is operated under license from TED." We also avoid emoji, em dashes, exclamation marks and hype words. The **Language and tone** page has the full guide, with examples for each kind of text.

## Visual foundations

### Colour

- The ground is `app-bg` (#0b0b0c), and surfaces step up in lightness from there: `s1` for cards and fields, `s2` for raised cards and sheets, `s3` for secondary buttons and `s4` for the top layer. Depth on dark comes from a lighter surface plus the 1px top highlight inside `e1` to `e4`, never from borders.
- Text uses `ink` for headings and body, `ink-2` for supporting copy and `muted` for captions. All three clear 4.5:1 on every surface in both themes.
- **Red is rationed.** `accent` (#eb0028, TED red) fills exactly one thing per view, which is the primary button. It also appears in the logo, the live dot, the loading line and measured progress. Red text uses `accent-ink` (#ff4562 on dark), never `accent`.
- **Each session has a colour.** `tone-blue`, `tone-teal` and `tone-plum` belong to one session each and stay with it everywhere: on its speakers' cards, its card in the programme and its times. Add `data-tone` and never pick a colour only for decoration. Text on a filled colour is `on-tone`, and small marks on a surface use the matching `-ink` colour. None of them ever fills a button.
- **Red also appears in large type**: one word of the theme, the days that remain and the seats that are left.
- **Errors are amber** (`warn`), never red, so red always means "the brand" or "do this".
- Status never relies on hue alone, because `ok`, `warn` and `info` always come with an icon and a word.
- **The black panel** (`stage-black` #000000) is always black in both themes. Wrap it in `.tx-stage`, which also resets the text colours to white. It is a plain, flat ground with nothing drawn on it.

### Type

- Inter is the typeface that TED's organiser guide names as its standard, although events that already use Helvetica may continue with it. Inter therefore sets every heading, button, label, number and paragraph. Headings and large figures use 700, which echoes the bold "TEDx" in the logo. Buttons and labels use 600, and reading text uses 400. Never set anything heavier than 700.
- The font file carries optical sizes, so large headings take the tighter, more Helvetica-like display cut automatically. Leave `font-optical-sizing` at its default of `auto`.
- Never typeset the event logo or its tagline in any font. Use the supplied artwork.
- Headlines are measured rather than loud: `stage-title` is 72px / 1.04 / -0.02em and `display` is 56px / 1.08 / -0.02em (both are fluid, as their usage notes explain), and `h1` is 40px / 1.12 / -0.015em. Balance heading lines with `text-wrap: balance`.
- Numbers are always tabular (`font-variant-numeric: tabular-nums`).
- Keep the reading width between 52 and 68ch. Nothing is smaller than 12px, and captions are 13px.

### Space, shape and layout

- Spacing sits on a 4px base, from `sp-1` (4px) to `sp-9` (64px). Cards pad 16 to 24px, and sections sit `sp-8` (phones) to `sp-9` (laptops) apart. Page gutters are `clamp(16px, 4vw, 40px)`.
- Corners are softly rounded: `r-control` 12px for buttons and tabs, `r-xs` 6px for chips and status labels, `r-sm` 10px for fields, `r-md` 12px for toasts, `r-lg` 14px for cards, and `r-xl` 18px for hero cards and stage frames. Nothing has sharp corners, and buttons are never full pills. `r-pill` is reserved for switches and progress tracks.
- Prefer rules to boxes. Lists, indexes and tables sit directly on the ground with a strong rule above and fine rules between rows, while cards are kept for content that must stand apart.
- Every control is at least `tap` (44px) tall, while primary buttons are 48px and hero buttons 56px.
- A public-site page opens with a headline and one red button on black, with a photograph beside or below them, and then continues with ruled sections. Keep to one red button per view.

### Motion

Motion carries the character of the brand, so it is deliberate: things rise, come into focus and settle. Around it, the layout stays still and formal. The full catalogue is in the **Motion** section, and these are the essentials.

- Entrances use `ease-stage` (`cubic-bezier(0.16, 1, 0.3, 1)`) over 700 to 900ms, staggered 75ms. Interface feedback uses the four springs in `bundle.css`: `spring-snappy` for tabs and press release, `spring-settle` for toggles and values landing, `spring-soft` for sheets and cards opening, and `spring-pop` for a tick appearing.
- A press scales to 0.97 in `d-press` (110ms) and springs back. Hover changes colour only, and only with a mouse.
- Animate only `transform`, `opacity`, `filter`, `clip-path` and stroke dash offsets.
- Loops stop when they are no longer needed, and the title sequence pauses when the tab is hidden.
- **Reduced motion is designed, not switched off:** we keep fades and drop movement. Spring durations drop to 0ms and fades cap at 120 to 160ms, the title sequence becomes a still frame, and confetti and nudges are skipped. Every helper in `bundle.js` already does this.

### Focus and states

- The focus ring is 2px solid `focus` (white on dark) with a 3px offset, on every interactive element, and it is never removed.
- Fields focus to an `ink` border plus a 1px ring. Invalid fields get a `warn` border and ring, an error line with an icon, and one 4px nudge.
- Disabled controls sit at 42% opacity, though it is better to explain why something is unavailable.

## Iconography

- Every icon comes from the **SVG library** (`svg/`, explained in svg.md), which holds **Lucide** icons and a few stage icons drawn for this event. They use a 24px grid, a 1.75 line, round caps and joins, and `currentColor`. Each meaning has one icon.
- Icons sit at 18px in buttons and rows, 14px in status labels and 23px in tab bars.
- Never use emoji anywhere, whether as icons or as decoration, and avoid icon-in-a-circle feature grids.
- There are no illustrations of people or objects. The line graphics in the SVG library are the only drawn material, and everything else is a real photograph.

## Imagery

- Speakers appear in real portraits, head and shoulders, in full colour at all times, with colour in the clothes or the background. Never show a person in black and white or darken a portrait, because it reads as a memorial. The published website never uses stock photos or AI-generated faces. The stock portraits in this book only show how a finished page looks, and the downloads leave them out.
- Event photos use available light and show the stage, the audience and real moments. Nothing is placed on top of a photograph, whether text, a label, a watermark or a logo, because TED does not permit it. Captions sit below the picture and credit the photographer.
- Never draw or render a stage, a spotlight, a curtain or a beam of light, whether as a picture, a gradient or a glow. Surfaces are one flat colour.

## Logo

Use the supplied artwork only: `assets/Logos/tedx-logo-on-dark.png` (white name) and `tedx-logo-on-light.png` (near-black name), both 2087 by 322. Set it on solid black or solid white only. Always show the complete picture: never crop, mask, cover or animate any part of it, and never use the "x" alone. Never redraw, retype or recolour it either, and see the Logo component for the details.

## TEDx rules

TED sets rules for every TEDx website, and they are listed on the **TEDx rules** page. Read that page before building the homepage, the sponsors page or anything that uses a photograph.

## Intentional additions

The portal is a members-only tool, so the public site needs a few things it does not have. These were designed from the portal's own tokens and motion, and they are marked in their guidelines: **SpeakerCard**, **Agenda**, **Ticket**, the **wipe**, **down** and **brighten** reveals, and the eight scenes: **LitText**, **LineUp**, **TearTicket**, **WidePicture**, **ProgrammeBoard**, **SessionStack**, **SectionIndex** and **TimeWheel**. Version 2 added five more for the event site: **SiteHeader**, **NoticeBanner**, **TalkVideo**, **SponsorList** and **VenueBlock**. Version 3.1 added three that work with photographs and page changes: **SpeakerProfile**, **Gallery** and **PageTransition**.
