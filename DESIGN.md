---
name: TEDx Core Workspace
description: Phone-first workspace for the TEDxAteneodeManilaU core team. Frontmatter records the incumbent tokens (src/styles/tokens.css, Nov 2026); the Stage build spec is in "Stage direction (proposed)" below.
colors:
  background: "#111111"
  surface: "#181818"
  surface-subtle: "#202020"
  surface-elevated: "#1c1c1c"
  ink: "#f4f4f2"
  ink-secondary: "#cfcfcb"
  muted: "#a3a39e"
  line: "#2a2a28"
  line-strong: "#4a4a46"
  accent: "#eb0028"
  accent-hover: "#d10024"
  on-accent: "#ffffff"
  focus: "#ffffff"
  ok: "#4ade80"
  warn: "#fbbf24"
  info: "#7dd3fc"
  danger: "#eb0028"
  light-background: "#ffffff"
  light-surface-subtle: "#f4f4f2"
  light-ink: "#111111"
  light-muted: "#5f5f5b"
  light-line: "#e4e4e0"
  light-accent-ink: "#c4001f"
typography:
  display:
    fontFamily: "Inter Variable, Inter, Helvetica, Arial, sans-serif"
    fontSize: "clamp(1.75rem, 1.2rem + 1.6vw, 2.25rem)"
    fontWeight: 800
    lineHeight: 1.1
    letterSpacing: "-0.03em"
  h2:
    fontFamily: "Inter Variable, Inter, Helvetica, Arial, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  h3:
    fontFamily: "Inter Variable, Inter, Helvetica, Arial, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
    lineHeight: 1.3
  body:
    fontFamily: "Karla Variable, Karla, Arial, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  tab-label:
    fontFamily: "Karla Variable, Karla, Arial, sans-serif"
    fontSize: "0.6875rem"
    fontWeight: 600
    lineHeight: 1.15
rounded:
  control: "4px"
  panel: "6px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "40px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    rounded: "{rounded.control}"
    padding: "9px 18px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.accent-hover}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "9px 18px"
    height: "44px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "10px 12px"
    height: "44px"
  status-chip:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.control}"
    padding: "2px 8px 2px 6px"
---

# Design System: TEDx Core Workspace

Two parts. **Part 1** records the incumbent system exactly as it ships today (so nothing is lost and the frontmatter stays truthful). **Part 2, "Stage direction (proposed)"**, is the build spec for the revamp the owner chose on 30 Nov 2026. When the Stage tokens land in `src/styles/tokens.css`, replace the frontmatter with the Stage token values and delete Part 1's "Don'ts" that Stage overrides.

Mode: **Operate** (people complete tasks). Product truth lives in `PRODUCT.md`. Page-level problems and layouts live in `email-previews/round10/design-audit.md`.

---

# Part 1: Incumbent system (Nov 2026)

## Overview

A disciplined, flat, editorial system: near-black page, sections separated by 1px rules instead of boxes, Inter 800 headings with tight tracking, Karla body, and one red. It is legible and accessible but reads as bland and document-like: almost no depth, almost no surface hierarchy, and red buttons everywhere because the base `.button` class *is* the red primary. Owner verdict: "bland", "cluttered", "hard to go through".

Sources: `src/styles/tokens.css` (colour, type, radii, spacing), `global.css` (shell, panels, buttons, states; 423 lines), `controls.css` (themed native controls; 352 lines), `motion.css` (press, enter, skeleton), plus 57 feature CSS files.

## Colors

- **Background / surfaces (dark default):** `#111111` page, `#181818` surface, `#1c1c1c` elevated, `#202020` subtle. Steps are 3 to 4% apart in lightness, so cards barely separate from the page.
- **Ink:** `#f4f4f2`, secondary `#cfcfcb`, muted `#a3a39e`. Lines `#2a2a28`, strong `#4a4a46`.
- **Accent:** TEDx red `#eb0028` (white on it 4.60:1), hover `#d10024` (5.62:1). Danger is the same red. Light theme accent ink `#c4001f`.
- **Status:** ok `#4ade80`, warn `#fbbf24`, info `#7dd3fc`, neutral = muted.
- **Special scopes:** `.stage` (sign-in, always black), `.site-theme--ink` (a closed neutral-accent variant).
- **Named rule, as written in tokens.css:** "One red ... one primary action per view ... never as a large fill." **In practice it is broken:** 163 call sites use the plain red `.button`, the task page shows 6 red buttons (Save task, Start work, Mark blocked, Send for review, Post update, Add dependency), and checked checkboxes, the countdown chip and the active tab line are red too.

## Typography

- Display: Inter Variable 800, h1 `clamp(1.75rem, 1.2rem + 1.6vw, 2.25rem)`, -0.03em. `--text-display: 3rem` exists but is barely used.
- h2 Inter 700 1.25rem; h3 Inter 700 1.0625rem.
- Body: Karla Variable 400, 1rem / 1.55.
- In the wild: 17 distinct font sizes across CSS (most common .875rem x75, .8125rem x47, .9375rem x39). Mobile tab labels are .6875rem (11px), below the 12px floor.

## Layout

- Shell: 256px sidebar at >= 60rem (960px), sticky 64px header; below 960px a sticky 56px header and a fixed 64px bottom tab bar (`.mobile-navigation`) plus a "More" drawer.
- Main: max 1280px, padding 40px desktop, 24px 16px phone, bottom padding clears the tab bar and the home indicator.
- Pages are a long vertical stack of `Panel` sections (185 uses) separated by `border-top` rules, with 91 `<details>` disclosures and native triangles.
- No intermediate tablet layout: 600 to 960px is the phone layout stretched.

## Elevation & Depth

Effectively none. `--shadow-sm: none`; `--shadow-md` is a 1px top line in dark. Menus and pickers get `0 16px 40px rgba(0,0,0,.5)`. Depth is expressed with rules and occasionally `--radius-panel` bordered boxes (Admin home mixes both on one screen).

## Shapes

- Radii: control 4px, panel 6px, pill 999px; plus stray 2, 3, 8, 9, 10, 11, 12, 14px values in feature CSS.
- Buttons and inputs are near-square (4px), giving a utilitarian, form-like feel.

## Components (incumbent)

- **Buttons:** `.button` = red filled primary (default!), `.button--secondary` outline (592 uses), `.button--quiet` text (71 uses). 44px min height. Press scale .97.
- **PendingButton / usePending** (`components/PendingButton.tsx`): pending spinner, repeat-press guard. Good.
- **celebrate()** (`components/celebrate/celebrate.ts`): button morphs to a drawn check, ripple, confetti for send/complete, haptic, reduced-motion fallback, screen-reader announcement. Good, keep and restyle. Used in 14 features.
- **Toast** (`components/Toast.tsx`, `toast.css`): bottom-right desktop, above the tab bar on phones, stacks above the update toast. Good, but only 10 features use it.
- **Status chip** (`components/Status.tsx`): icon + text, tone per state. Good.
- **FeedbackState** (empty, error, loading) with line-art illustrations (`components/illustrations`). Good.
- **Lists** (`components/list`): ListToolbar, GroupedList, SearchSelect, PersonPicker. Good foundations.
- **EditSafety** (`components/EditSafety.tsx`): unsaved-work guard, renders its warning at the very top of the whole shell (see audit, Feedback out of view).
- **Checkbox / radio** (`controls.css:234-300`): 20px, 1.5px border, red fill when checked; feature overrides at 18, 20, 22, 24 and 44px.
- **BrandLoader** (`components/BrandLoader.tsx`, `public/boot.css`): letterbox bars part, a stage light strikes, the logo pulls into focus. Already the most "Stage" thing in the product. Keep.
- **Motion** (`motion.css`): press 140ms, hover 150ms, enter 200ms, `--ease-out cubic-bezier(0.23,1,0.32,1)`, list stagger 30ms to 150ms, skeleton sweep. No springs.

## Do's and Don'ts (incumbent)

### Do
- **Do** keep icon + text on every status (Status.tsx).
- **Do** keep 44px targets, themed native controls, forced-colors fallbacks and the global reduced-motion switch.
- **Do** keep empty states with illustration, reason and next step.

### Don't
- **Don't** use the plain `.button` for anything but the one primary action.
- **Don't** leave `<details>` with native triangles.
- **Don't** put results, errors or unsaved warnings at the top of a long page.

---

# Part 2: Stage direction (proposed)

## Overview: the North Star "The Stage"

The workspace should feel like standing in a dark auditorium a minute before the house lights drop: a deep, quiet room; content sits on soft layered surfaces that catch a little light from above; and exactly one thing on each screen is lit red, the action that matters. Headings are big and confident like a speaker's title card. Everything you touch responds like a physical object: it presses in, springs back, and settles.

Operate mode still rules: scanability, plain words and consistency beat spectacle. The cinema is in surfaces, type scale, light and motion, never in decoration.

Key characteristics:
1. **Deep house, lit surfaces.** Page is near black; content lives on 3 elevation levels that get lighter and catch a top highlight as they rise.
2. **One spotlight.** Red fills exactly one element per screen state: the primary action. Everything else is ink, grey or status colour.
3. **Title cards.** Every page opens with a big, tight Inter headline and at most one line of plain subtitle.
4. **Grouped, not stacked.** Information sits in grouped cards and rows (like a well-organised phone settings screen), not in 19 ruled sections.
5. **Tactile and springy.** Presses compress, releases spring, sheets rise with weight, ticks pop. All of it collapses to instant changes plus text under reduced motion.
6. **Thumb-first.** The primary action lives in the bottom third of the phone, in a dock above the tab bar.

## Colors

One accent, five surface steps, an ink ramp, and status colours that never compete with the spotlight.

### Token block (paste into `src/styles/tokens.css`)

```css
:root {
  /* House and surfaces: dark (default) */
  --house: #0a0a0b;            /* page background, the auditorium */
  --surface-1: #141416;        /* card (e1) */
  --surface-2: #1b1b1f;        /* raised card, dock, hero (e2) */
  --surface-3: #232328;        /* sheets, dialogs, menus, toasts (e3) */
  --surface-press: #2b2b31;    /* pressed / selected row fill */
  --line: rgba(255, 255, 255, 0.08);
  --line-strong: rgba(255, 255, 255, 0.16);
  --highlight: rgba(255, 255, 255, 0.05);   /* 1px top inner highlight on raised surfaces */

  /* Ink */
  --ink: #f5f5f2;              /* about 18:1 on --house */
  --ink-2: #c9c9c4;            /* secondary text, about 12:1 on --house */
  --ink-3: #8f8f8a;            /* muted meta, 5.6:1 on --surface-1, 4.8:1 on --surface-3 */
  --ink-disabled: #5c5c58;     /* disabled labels only, never body text */

  /* The spotlight: TEDx red */
  --spot: #eb0028;             /* fill of the one primary action; white on it 4.60:1 */
  --spot-hover: #d10024;       /* 5.62:1 */
  --spot-press: #b8001f;
  --spot-ink: #ff4d6a;         /* red text/icons on dark (overdue label), about 5.7:1 on --surface-1 */
  --spot-soft: rgba(235, 0, 40, 0.14);   /* tint behind a spotlit row, max one per screen */
  --spot-glow: 0 10px 28px -10px rgba(235, 0, 40, 0.65);  /* under the primary button only */
  --on-spot: #ffffff;

  /* Status (never red fill; danger uses --spot-ink as text + icon) */
  --ok: #4ade80;   --ok-soft: rgba(74, 222, 128, 0.12);
  --warn: #fbbf24; --warn-soft: rgba(251, 191, 36, 0.12);
  --info: #7dd3fc; --info-soft: rgba(125, 211, 252, 0.12);
  --danger-ink: var(--spot-ink);

  /* Selection controls: checked = ink, not red */
  --control-on: var(--ink);
  --control-on-ink: #0a0a0b;
  --focus: #ffffff;

  /* Stage light: a soft white wash from above, used on the page hero and sign-in only */
  --stage-light: radial-gradient(120% 70% at 50% -20%, rgba(255, 255, 255, 0.07), transparent 60%);
  color-scheme: dark;
}

[data-theme='light'] {
  --house: #f4f4f1;
  --surface-1: #ffffff;
  --surface-2: #ffffff;
  --surface-3: #ffffff;
  --surface-press: #ecece8;
  --line: rgba(17, 17, 17, 0.08);
  --line-strong: rgba(17, 17, 17, 0.18);
  --highlight: rgba(255, 255, 255, 0);
  --ink: #111111;
  --ink-2: #3d3d3a;
  --ink-3: #62625d;            /* 6.0:1 on #fff */
  --ink-disabled: #a3a39e;
  --spot: #eb0028;
  --spot-hover: #c4001f;
  --spot-press: #a8001b;
  --spot-ink: #c4001f;         /* 6.24:1 on #fff */
  --spot-soft: #fdeaed;
  --spot-glow: 0 10px 24px -12px rgba(235, 0, 40, 0.45);
  --ok: #15803d; --warn: #a16207; --info: #1d4ed8;
  --control-on: #111111;
  --control-on-ink: #ffffff;
  --focus: #000000;
  --stage-light: none;
  color-scheme: light;
}
```

The sign-in `.stage` scope stays pure black (`--house: #000`) in both themes, because the logo lives on black.

### Named rule: The One Spotlight Rule

Red **fills** exactly one element per screen state: the primary action (in the Action dock, a hero card, or a sheet's confirm). Red is otherwise allowed only as:
- the 3px active-tab indicator pill and the active sidebar bar;
- the brand mark and the countdown dot;
- `--spot-ink` text and icon for genuinely urgent status ("2 days late", "Overdue") with an icon, never a fill;
- a `--spot-soft` tint on at most one row per screen (the item the spotlight action acts on, e.g. the overdue task on Today).

Never red: secondary buttons, destructive buttons (outline + `--danger-ink` text), checked checkboxes, switches, selected tabs, badges, links, focus rings. If a screen seems to need two red buttons, the screen has two primary actions and must be split (one goes into the dock, the other becomes secondary or moves to a menu).

### Named rule: Depth by light, not by borders

Higher surfaces are lighter and carry a 1px top highlight; borders are hairlines (`--line`) used only where two equal surfaces touch. Never stack more than three surface levels.

## Typography

Inter carries titles, numbers and buttons; Karla carries reading, labels and meta. Fixed rem steps, one step up at >= 60rem. Ratio about 1.2 below title, bigger jumps above for the cinematic headline.

| Token | Family / weight | Phone size / line height / tracking | >= 60rem | Use |
|---|---|---|---|---|
| `--type-marquee` | Inter 800 | 2.75rem (44px) / 1.0 / -0.04em | 3.5rem | Today greeting line, sign-in title, countdown hero |
| `--type-display` | Inter 800 | 2.125rem (34px) / 1.05 / -0.035em | 2.75rem | Page title (h1), task and deliverable title |
| `--type-title` | Inter 700 | 1.375rem (22px) / 1.15 / -0.02em | 1.5rem | Section heading (h2), sheet title |
| `--type-headline` | Inter 650 | 1.0625rem (17px) / 1.3 / -0.01em | same | Card titles, row titles |
| `--type-body` | Karla 400 | 1rem (16px) / 1.5 / 0 | same | Body, field values, descriptions |
| `--type-meta` | Karla 500 | 0.875rem (14px) / 1.4 / 0 | same | Row meta, helper text, timestamps |
| `--type-label` | Karla 700 | 0.8125rem (13px) / 1.2 / 0.01em | same | Field labels above inputs, chips, section eyebrows (sentence case, never all caps) |
| `--type-tab` | Karla 700 | 0.75rem (12px) / 1.1 / 0.01em | n/a | Bottom bar labels (floor: 12px) |
| `--type-button` | Inter 650 | 1rem (16px) / 1 / -0.005em | same | All buttons |
| `--type-numeral` | Inter 800, tabular | 2.5rem / 1 / -0.03em (stat), 4.5rem (countdown hero) | 3rem / 5.5rem | Countdown, stat tiles |

Rules:
- One h1 per page, always `--type-display` or `--type-marquee`. Subtitle is one line of `--type-body` in `--ink-2`, max 60 characters on phone; anything longer moves into a "How this works" disclosure.
- No paragraph above the primary action longer than two lines on phone.
- `text-wrap: balance` on h1 and h2; `text-wrap: pretty` on body.
- Inputs stay at 16px minimum (iOS zoom rule already in global.css).

## Layout

### Spacing scale (4pt base)

```css
:root {
  --s-1: 4px;  --s-2: 8px;  --s-3: 12px; --s-4: 16px; --s-5: 20px;
  --s-6: 24px; --s-7: 32px; --s-8: 40px; --s-9: 56px; --s-10: 72px;
  --gutter: max(16px, env(safe-area-inset-left));          /* phone side margin, notch-safe */
  --gutter-end: max(16px, env(safe-area-inset-right));
  --content-max: 40rem;        /* single-column reading width for 600-960px and forms on desktop */
  --page-max: 72rem;           /* desktop multi-column pages */
  --tabbar-h: 64px;
  --dock-h: 76px;              /* action dock: 44px button + 16px padding top and bottom */
  --header-h: 52px;
}
@media (min-width: 25.875rem) { :root { --gutter: max(20px, env(safe-area-inset-left)); --gutter-end: max(20px, env(safe-area-inset-right)); } }
```

### Rhythm

- Page top: 16px under the header, then the title card (h1 + subtitle + meta chips) with 24px under it.
- Between sections: 32px (`--s-7`). Section heading to its card: 12px.
- Inside a card: 16px padding (20px on >= 414px); rows inside grouped cards are 56px min (44px target + 6px vertical padding each side), divided by `--line` inset 16px from the left.
- Stacked buttons: 12px apart. Chip rows: 8px gap.
- The last content element clears `--tabbar-h + --dock-h (when a dock is shown) + env(safe-area-inset-bottom) + 24px`.

### Breakpoints and shells

| Width | Shell |
|---|---|
| < 600px (phone; 320 to 599) | Compact header (52px), bottom bar, Action dock, single column, `--gutter` 16/20px |
| 600 to 959px (large phone landscape, tablet) | Bottom bar stays, but content is centred at `--content-max` (40rem); cards gain 24px padding; two-column only for stat tiles |
| >= 960px | Sidebar (240px) + header; page max 72rem; detail pages become two columns: main (minmax(0, 1fr)) + a 320px sticky "Status rail" holding the action dock content |
| Phone landscape (height < 500px) | Header hides on scroll down and returns on scroll up; bottom bar shrinks to 52px with icons only plus the active label; dock shrinks to 60px |

### Density on phone

- Above the fold on a 375x812 phone, every primary screen must show: the title card, the one primary action (in the dock), and the first two items of the main list.
- Hard limits per screen: 1 red fill, at most 2 secondary buttons visible at once, at most 5 visible sections before "More details".
- Long pages are split, not scrolled: secondary content goes into "More details" disclosures (grouped, with counts) or its own sub-page.

## Elevation & Depth

Depth comes from lighter surfaces, a top highlight, and soft long shadows that fall into the dark house.

```css
:root {
  --e0: none;                                                               /* flat on the house: plain lists */
  --e1: inset 0 1px 0 var(--highlight), 0 1px 2px rgba(0, 0, 0, 0.45);     /* card */
  --e2: inset 0 1px 0 rgba(255, 255, 255, 0.07), 0 2px 6px rgba(0, 0, 0, 0.45), 0 12px 32px -8px rgba(0, 0, 0, 0.65); /* hero card, dock, active card */
  --e3: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 -2px 8px rgba(0, 0, 0, 0.35), 0 -24px 64px -12px rgba(0, 0, 0, 0.75); /* sheets (cast upward), dialogs, toasts */
  --scrim: rgba(0, 0, 0, 0.62);
  --dock-fade: linear-gradient(to top, var(--house) 55%, transparent);     /* content fades under the dock */
}
[data-theme='light'] {
  --e1: 0 1px 2px rgba(17, 17, 17, 0.06), 0 0 0 1px rgba(17, 17, 17, 0.06);
  --e2: 0 2px 6px rgba(17, 17, 17, 0.06), 0 12px 28px -10px rgba(17, 17, 17, 0.16);
  --e3: 0 -12px 40px -8px rgba(17, 17, 17, 0.22);
  --scrim: rgba(17, 17, 17, 0.36);
}
```

| Level | Surface | Shadow | Radius | Used for |
|---|---|---|---|---|
| e0 | `--house` | none | 0 | Page background, plain list rows on the page |
| e1 | `--surface-1` | `--e1` | `--r-lg` | Cards, grouped row lists, form groups |
| e2 | `--surface-2` | `--e2` | `--r-xl` | Hero card (Today "Next up", task Status card), Action dock, pressed-and-held card |
| e3 | `--surface-3` | `--e3` | `--r-sheet` top corners | Bottom sheets, dialogs, menus, toasts |

Backdrop: the header and the bottom bar use `--house` at 82% with `backdrop-filter: blur(16px) saturate(140%)` when content scrolls under them (fallback: solid `--house`). No other blur in the product.

## Shapes

```css
:root {
  --r-xs: 6px;    /* checkbox, small chips inside rows */
  --r-sm: 10px;   /* inputs, selects, small buttons */
  --r-md: 14px;   /* buttons */
  --r-lg: 18px;   /* cards and grouped lists */
  --r-xl: 24px;   /* hero card, dock */
  --r-sheet: 28px;/* bottom sheet top corners */
  --r-pill: 999px;/* status pills, tab indicator, count badges, filter chips */
}
```

Soft, generous corners read as "lit objects" rather than form fields. Nested radius rule: inner radius = outer radius minus padding (a 14px button inside a 24px dock with 10px inset). No stray radii; the 9 stray values in feature CSS map to the nearest token.

## Iconography

- Library: `lucide-react` (already in use). Stroke 1.75 at 20px, 2 at 16px. Sizes: 16 inline, 20 rows and buttons, 24 bottom bar, 28 empty-state badges.
- Active tab: icon stroke 2.25 + `--ink`; inactive `--ink-3`. Never a red icon except the danger status icon.
- Every icon-only button has an `aria-label` and a 44px hit area.
- Row trailing affordance: `ChevronRight` 18px `--ink-3`. Disclosures: a themed chevron that rotates 90 degrees on the soft spring; never the native triangle.
- Status icons stay paired with text (Status.tsx mapping: CircleDashed to do, CircleDot in progress, Clock in review, CircleCheck done, OctagonAlert stuck).
- Spot illustrations (components/illustrations) stay: line art in `--ink-3` with one `--spot` accent dot. They are the only "decorative" art inside the app.
- No emoji anywhere, including toasts and notifications.

## Motion

Tactile and springy, but fast. Motion explains state: a press, a change, an arrival, a departure. Nothing loops except loading indicators.

### Tokens

```css
:root {
  /* Springs as CSS linear() curves (generated from mass 1; stiffness/damping noted). */
  --spring-snappy: linear(0, 0.045, 0.153, 0.288, 0.429, 0.562, 0.678, 0.775, 0.852, 0.911, 0.954, 0.983, 1.002, 1.014, 1.019, 1.021, 1.02, 1.018, 1.015, 1.012, 1.01, 1.007, 1.005, 1.003, 1); /* k600 c38, settles 320ms, 2% overshoot */
  --spring-soft: linear(0, 0.047, 0.156, 0.292, 0.433, 0.563, 0.677, 0.771, 0.845, 0.902, 0.943, 0.972, 0.992, 1.004, 1.01, 1.013, 1.014, 1.013, 1.011, 1.009, 1.008, 1.006, 1.004, 1.003, 1); /* k260 c26, settles 500ms, 1.4% overshoot */
  --spring-pop: linear(0, 0.071, 0.236, 0.438, 0.637, 0.807, 0.938, 1.028, 1.079, 1.101, 1.101, 1.088, 1.069, 1.047, 1.028, 1.013, 1.001, 0.994, 0.99, 0.989, 0.99, 0.992, 0.994, 0.996, 1); /* k420 c24, settles 480ms, 10% overshoot */
  --dur-snappy: 320ms;
  --dur-soft: 500ms;
  --dur-pop: 480ms;
  --ease-exit: cubic-bezier(0.4, 0, 1, 1);
  --dur-press: 90ms;      /* press-in, ease-out */
  --dur-hover: 150ms;
  --dur-exit: 160ms;
  --dur-fade: 180ms;
  --stagger: 24ms;        /* per item, first 6 items only */
}
```

Browsers without `linear()` (older Safari) fall back to `cubic-bezier(0.23, 1, 0.32, 1)` via `@supports not (transition-timing-function: linear(0, 1))`.

### Where each spring goes

| Interaction | Motion |
|---|---|
| Any press (button, row, card, tab) | Scale to .96 (buttons) / .985 (rows, cards) in `--dur-press` ease-out; release springs back on `--spring-snappy` |
| Bottom bar | Indicator pill slides between tabs on `--spring-snappy`; tapped icon does a 1.0 to .9 to 1.0 squash; labels never resize |
| Checkbox / checklist tick | Box fills with ink and the check draws (stroke-dashoffset) on `--spring-pop`; the row's text dims to `--ink-3` with a strikethrough that draws left to right in 220ms; checklist counter rolls up |
| Switch | Thumb travels on `--spring-snappy`; track colour crossfades 150ms |
| Bottom sheet | Rises from 100% to 0 on `--spring-soft`; scrim fades 180ms; drag to dismiss follows the finger, releases on `--spring-soft`; closes in `--dur-exit` with `--ease-exit` |
| Action dock | Slides up 16px + fades on `--spring-soft` when it appears (e.g. form becomes dirty); its primary button morphs label with a 120ms crossfade |
| Primary action success | Existing `celebrate()` morph to check (keep), retimed to `--spring-pop`; confetti only for "Done" and "Sent" |
| Cards and list rows entering | Opacity 0 to 1 + translateY(8px to 0) on `--spring-soft`, staggered `--stagger`, max 6 items, once per mount (never on cached re-render) |
| Disclosure ("More details") | Chevron rotates on `--spring-snappy`; content height animates with `interpolate-size: allow-keywords` where supported, else instant |
| Toast | Enters from below on `--spring-soft`, exits down in `--dur-exit` |
| Route change | No page choreography. Old page stays until the new one is ready; a 2px progress line runs at the top on desktop and inside the bottom bar's top edge on phone (where thumbs and eyes are) |
| Title card | On scroll, the large h1 collapses into the compact header title (cross-fade + scale .7) driven by scroll position, phone only |

### Reduced motion

Under `prefers-reduced-motion: reduce`: no transforms, no springs, no confetti, no stagger, no scroll-linked title. Allowed: opacity crossfades of 120ms or less, and the pending spinner at 1.2s per turn. Every state change keeps its text equivalent and its `aria-live` announcement (celebrate() already does this). Sheets appear in place with a fade.

### Performance

Animate only `transform` and `opacity` (plus `stroke-dashoffset` for ticks). No animated `box-shadow`, `height` (except via `interpolate-size`), `filter` or `backdrop-filter`. Large pages must not use `content-visibility` tricks that cause the blank-paint seen in round 9 screenshot 12; cut page length instead.

### Library

Stay library-free with CSS `linear()` springs for 95% of motion. Add `motion` (Motion for React) only if the bottom sheet's drag-to-dismiss and the dock's layout animation cannot be done cleanly with pointer events + CSS; keep it lazy-loaded with the sheet.

## Components (Stage specs)

Build each once in `src/components/stage/`, then migrate pages. Full inventory and migration order are in the audit (`email-previews/round10/design-audit.md`, "Component inventory").

### Buttons
- **Shape:** `--r-md` (14px), height 48px on phone (44px minimum on desktop), padding 0 20px, `--type-button`.
- **Primary (spotlight):** `--spot` fill, `--on-spot` text, `--spot-glow` shadow, hover `--spot-hover`, press `--spot-press` + scale .96. One per screen state. Class `stage-btn--spot`. The plain `.button` class must stop being red: rename the default to secondary during migration.
- **Secondary:** `--surface-2` fill, `--ink` text, 1px `--line-strong` inset border, `--e1`.
- **Quiet:** transparent, `--ink-2` text, `--surface-press` on press.
- **Destructive:** secondary shape with `--danger-ink` text and icon. Only becomes a red fill as the confirm inside a destructive ConfirmSheet, where it is that sheet's only primary.
- **States:** default, hover (fine pointers), focus-visible (2px `--focus` ring, 3px offset), pressed, disabled (`--ink-disabled` text, no shadow, `cursor: not-allowed`), pending (spinner + "Saving..." label, width locked), success (celebrate morph), error (shake 4px x2 on `--spring-snappy` + error text under the button).

### Action dock (signature component)
- Fixed above the bottom bar: `bottom: calc(var(--tabbar-h) + env(safe-area-inset-bottom))`, side insets `--gutter`, `--surface-2`, `--e2`, `--r-xl`, 10px inner padding, `--dock-fade` behind it.
- Holds: optional one-line status ("2 of 3 ticked", "Unsaved changes"), the one spotlight button (full width or flex 1), and at most one secondary or overflow (`MoreHorizontal`) button.
- Variants: **ActionDock** (page primary, always visible on detail pages) and **SaveBar** (appears only while a form is dirty: "Unsaved changes" + Discard (quiet) + Save (spot)).
- On >= 960px the dock content moves into the right "Status rail" card and is sticky at the top of the viewport.

### Cards / containers
- **Card:** `--surface-1`, `--r-lg`, `--e1`, padding 16px (20px >= 414px). No border in dark except where two cards touch.
- **Hero card:** `--surface-2`, `--r-xl`, `--e2`, optional `--stage-light` overlay; used once per page for "what matters now".
- **Grouped list (RowGroup):** a card containing ListRows separated by inset hairlines; optional group label above it in `--type-label` `--ink-3`.

### ListRow
- 56px min height; leading 20px icon or 32px avatar; title `--type-headline`; meta `--type-meta` `--ink-3`; trailing status pill or chevron. Whole row is the link (no separate "Open" button); accessible name "Open Core Dashboard, due Saturday".
- Press: `--surface-press` + scale .985.

### Inputs / fields
- `--surface-1` fill, 1px `--line-strong`, `--r-sm`, 48px height, 16px text, label above in `--type-label`, helper below in `--type-meta`.
- Focus: border `--ink` + 3px `rgba(255,255,255,.12)` outer ring (no red).
- Error: border `--danger-ink`, message under the field with `OctagonAlert` 16px, `aria-describedby` linked; on submit, scroll to and focus the first invalid field and show a summary line in the SaveBar ("2 fields need a look").

### Selection controls
- **Checkbox:** 24px box, `--r-xs`, 2px `--line-strong` border; checked = `--control-on` fill with `--control-on-ink` check drawn on `--spring-pop`. Always inside a full-width 48px row label. Never red.
- **Checklist row:** 56px row, checkbox leading, text strikes through when ticked, a counter in the card header ("2 of 3"), and the dock's primary lights up when all are ticked.
- **Radio:** 24px circle, same colours; prefer **ChoiceCards** (card rows with a radio) for 2 to 4 options.
- **Switch:** 52x32 track, 28px thumb, off = `--surface-press` track, on = `--control-on` track with `--control-on-ink` thumb; visible "On"/"Off" text label at the row end; whole row toggles; never red.

### Navigation
- **Header (phone):** 52px, `--house` 82% + blur on scroll, back chevron + parent label (max 40% width, truncates last), page title appears only after the title card scrolls away; trailing: search, bell (count pill in `--ink` with `--house` text), avatar menu. "View as member" moves into the avatar menu on phone.
- **Bottom bar:** 64px + safe area, 5 tabs, 24px icons, `--type-tab` 12px labels, active indicator = 3px x 24px `--spot` pill above the icon, sliding on `--spring-snappy`. Members: Today, Tasks, Calendar, Help, Team. Heads/admins: Today, Work, Event, Team, Desk.
- **Sidebar (>= 960px):** 240px, rows 40px with 44px hit area, active = `--surface-2` fill + 3px `--spot` bar on the left.
- **Scope chips (instead of 2x2 tabs):** horizontally scrollable pills, full labels, selected = `--ink` fill with `--house` text (not red), unselected `--surface-1`.

### Sheets, dialogs, toasts
- **Sheet:** `--surface-3`, top radius `--r-sheet`, grabber 36x4 `--line-strong`, max height 88dvh, safe-area bottom padding, focus trapped, Esc / scrim / drag to close. Variants: ActionSheet (list of actions), ConfirmSheet (plain summary + confirm), LeaveSheet (unsaved work), FilterSheet.
- **Toast:** `--surface-3`, `--r-lg`, `--e3`, sits 12px above the dock or the bottom bar, includes Undo when the server can reverse; never auto-dismisses in under 6s when it has an action; `aria-live="polite"`.

### StatusPill and StepTrack
- **StatusPill:** `--r-pill`, 24px tall, 12px icon + `--type-label`, tone soft fills (`--ok-soft` etc.); "Stuck" and "Overdue" use `--danger-ink` text on `--surface-2`, no red fill.
- **StepTrack:** 4 dots joined by a line (To do, Doing, In review, Done); current dot is `--ink` and slightly larger; completed dots `--ink-2`; used at the top of task and deliverable detail.

### Signature: Title card + countdown
- Page h1 in `--type-display`, subtitle one line, meta chips row. On Today and sign-in, the countdown numeral uses `--type-numeral` with the red dot; the `--stage-light` wash sits behind the title card only.

## Do's and Don'ts (Stage)

### Do
- **Do** put the one primary action in the Action dock on phone, filled `--spot`, with `--spot-glow`.
- **Do** group content into cards and row groups; use `--s-7` (32px) between groups.
- **Do** confirm every action at the point of action (button morph) and in the toast region, and announce it with `aria-live`.
- **Do** keep text at 12px minimum and targets at 44px minimum; test 320px, 375px at 150% text, and 812x375 landscape before merging.
- **Do** honour `env(safe-area-inset-*)` on all four sides for the header, gutters, dock and bottom bar.
- **Do** keep the BrandLoader title sequence and the black sign-in stage; they set the tone the rest of the app now follows.

### Don't
- **Don't** fill anything red except the one primary action (see The One Spotlight Rule). Checked states, selected chips, badges and destructive buttons are never red fills.
- **Don't** render errors, saved states or unsaved-work warnings at the top of a page; use the SaveBar, the field, the LeaveSheet or a toast.
- **Don't** use `window.confirm`; use ConfirmSheet with a plain summary.
- **Don't** stack more than 5 sections before "More details", or more than 2 visible secondary buttons per screen.
- **Don't** use native `<details>` triangles, all-caps tracked labels, gradient text, glows on anything but the primary button, or decorative motion.
- **Don't** use emoji or em dashes in UI copy.
