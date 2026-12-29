# Changes

Version numbers have three parts. The first changes when existing code may need an edit, the second when something is added, and the third when something is fixed. `TEDxStage.version` returns the version in use.

## 6.2.0 (29 December 2026)

Every wait now uses the same red dots as the core team dashboard. Existing code needs no edits.

**Added**
- **Section loader**: the ring, or a short wave of dots, in the space a list will fill, with `sectionLoader()`.
- **Dot pictures**: dots that form an icon, a ring or a check, with `dotShape()`.
- `tx-dotring`, a small loader for a line of text or a field.
- `icon` on `pageLoader()`, which shows the icon of the page that is opening, and `mood` on `particles()` for error pages.
- Guidance on sample text inside fields, in **Text field** and **Forms**.

**Changed**
- **Button** and **Toaster**: the busy state is a ring of eight dots.
- **Skeleton** is now for articles and forms, while lists use the section loader.

## 6.1.0 (29 December 2026)

The library now has the particles and the email layout that the core team dashboard uses. Existing code needs no edits.

**Added**
- **Particle loader**: a ring of red dots for a page or a section that takes a moment, with `pageLoader()` and `particles()`.
- **Slide to confirm**: a slider for final steps that ends in a red circle with a white check, with `slide()` and `finish()`.
- **Email**: three templates with plain text versions and six header pictures, and the **Email standard** page.
- `say()` on the loading logo, which changes the line of text.

**Changed**
- **Loading logo**: a row of dots replaces the line of marks below the logo, so it matches the opening screen of the dashboard.

## 6.0.0 (27 December 2026)

The library now holds the pieces of the core team dashboard, the buttons and the inputs, and nothing else.

**Removed: please check your code**
- **Speaker card**, **Speaker line-up**, **Programme**, **Programme board**, **Session stack**, **Section index**, **Lit text**, **Text effects**, **Entrances**, **Title sequence**, **Ticket**, **Tear-off ticket**, **Sample sign-up form**, **Confirmation email**, **Site header**, **Site footer**, **Talk video**, **Sponsor list**, **Venue**, **Loaders** and **Time wheel**, together with their helpers.
- The session colours (`data-tone`) and the segmented `.tx-tabs`. Use `.tx-utabs` instead.
- The `scenes` files. `core` and `forms` hold everything.

**Added, from the dashboard**
- **App menu**, **Page header**, **Next step**, **List**, **Stats**, **Charts**, **Table**, **Board**, **Checklist** and **Save bar**.
- A dropdown of checkboxes in **Select**, with `multiChoice()`.

**Changed**
- Corners match the dashboard: 20px for cards and lists, and 28px for the main card.
- The "What is TEDx?" text that TED requires is now on the **TEDx rules** page.

## 5.0.0 (27 December 2026)

The library is smaller. It keeps the standard pieces, and the core team designs the rest.

**Removed: please check your code**
- **Guest rows**, **Check your answers**, **Registration status**, **Saved line**, **Theme statement**, **Social links**, **Show more**, **Search**, **Comparison table**, **Privacy choice**, **Speaker profile**, **Gallery**, **Page transition** and **Wide picture**, together with their helpers.

**Kept**
- Every improvement to the older components: the button for each job, calendars, ticket states, programme changes, the typed date, transcripts, session colours and the new loader.

## 4.1.0 (27 December 2026)

**Added**
- **Session colours**: blue, teal and plum, set with `data-tone` on speaker cards, session cards, programme rows and filters. A session keeps its colour everywhere.

**Changed**
- **Portraits are always in full colour.** The black and white effect is gone from **Speaker card**, **Speaker profile** and **Speaker line-up**, and videos are no longer darkened. `speakerLight()` now moves the portrait towards the pointer.
- **Red in type**: one word of the theme, the days that remain and the seats that are left.
- The sample portraits are brighter.

## 4.0.0 (27 December 2026)

**Removed: please check your code**
- **Stage light**, the rendered stage pictures, the velvet curtains and the lamp are gone, together with `stageLight()` and the `stage` folder. Use a plain `.tx-stage` panel, a photograph or type in their place.
- **Curtain open** is now **Wide picture**, in which a photograph grows to full width. Replace `tx-curtain` with `tx-wide` and `curtainOpen()` with `widePicture()`.
- `pageTransition()` has two kinds, `cover` and `fade`. The `light` and `curtain` kinds now play `cover`.
- `tx-load--dial` replaces `tx-load--iris`.
- The **Sample page** is gone. This book supplies components, and the core team designs the pages.

**Redesigned**
- **Loading logo** and **Title sequence**: the whole logo stays still and complete, and a line of marks speaks below it. The loader can also show real progress with `progress()`.
- **Loaders**: the ring has a new movement, and the dial is new.
- **Empty state** shows a row of seats in fine lines, and the end of a registration no longer uses the stage.
- The confirmation email opens with the logo and the line of marks.

**Added**
- **Button** now covers every job on the site: form steps, small jobs inside a form, calendars, icons and reasons. New classes are `--icon`, `--back`, `tx-actions` and `tx-btnnote`.
- `addToCalendar()` offers Google, Apple and Outlook calendars and a file, and the end of a registration uses it.
- **Guest rows**, **Check your answers**, **Registration status** and **Saved line**, for registration.
- **Theme statement**, **Social links**, **Show more**, **Search**, **Comparison table** and **Privacy choice**, for the pages of the website.
- **Ticket** has an entry code on its stub, a waiting list form, a cancelled form and `printTicket()`.
- **Agenda** has a filter, new times and cancelled sessions. **Speaker card** has an open place for a speaker who has not been announced.
- **Countdown** can change into a message for the day and for afterwards, with `eventPhase()`.
- **Date picker** includes `typedDate()` for dates of birth, and **Talk video** includes a transcript.
- **SVG library**: the required icons, each with one meaning, together with line graphics and a sprite.
- **Designing beyond the book**: what stays fixed, what is open, and how to add something new safely.
- **TEDx rules**: checked again against TED's pages and logo guidelines, with a source for each subject. The complete logo is now required everywhere, and the rule checker reports a logo that is cropped or masked.

**Renamed**
- The **Curtain** and **Spotlight** entrances are now `down` and `brighten`. The old names still work.

## 3.1.0 (27 December 2026)

**Added**
- **Speaker profile**: a card opens into a biography, and its photograph moves into place.
- **Gallery**: event photographs that open into a full-screen viewer.
- **Page transition**: a light, a curtain or a fade between pages.
- **Sample page**: a complete event page in this book, shown at laptop and phone size.
- `TEDxStage.speakerLight()`, and `.tx-faces` for small portraits in the programme.

**Improved**
- **Speaker card**: colour returns in a circle of light that follows the pointer.
- **Speaker line-up**: the chosen portrait settles as it widens, and its details rise in turn.
- Previews use stock photographs of people and halls. The downloads leave them out, so they never reach the event website by accident.

## 3.0.0 (27 December 2026)

A redesign of how the components look. The helpers keep their names, and the animations remain.

**Changed: please check your code**
- **The stage light is now a rendered picture** instead of gradients. Copy the new `stage` folder next to `stage.css` and `stage.js`. The options `haze`, `rig` and `pool` no longer do anything, and `strike`, `veil` and `scene` are new.
- **Ticket**: the card is white with black ink. Its markup now has `.tx-ticket__logo`, `.tx-ticket__name` and a ruled list in `.tx-ticket__rows`.
- **Countdown**: the four figures share one size, so `.tx-roll__num--big` and `.tx-roll__num--sm` are gone.
- **Programme board**: a full split-flap sign with several rows, built from `.tx-board__row`.
- **Loaders**: `tx-load--iris` replaces `tx-load--beam`.
- **Status and countdown line**: plain text with a small mark, with no filled shape behind it.

**Improved**
- **Title sequence** and **Loading logo**: the logo now sits on plain black at all times, with no red glow behind the x.
- **Curtain open**: velvet halves now draw apart across the picture.
- **Speaker card**, **Line-up**, **Talk video** and **Empty state**: placeholders are stage pictures instead of drawn figures.
- **Agenda**, **Card**, **Skeleton** and **Reveal**: gradients, side stripes and tinted corners are gone.

**Fixed**
- The **Wipe** and **Curtain** entrances now play. Before this version, anything that used them stayed hidden.
- Buttons made from links are now the same height as other buttons.

## 2.0.0 (23 December 2026)

**Added**
- Five components: **Site header**, **Notice banner**, **Talk video**, **Sponsor list** and **Venue**.
- Every picker, the stepper, the one-time code, the switch and the file upload can now submit an answer, and they share the same required, disabled, error and reset behaviour.
- Every helper that keeps running can be undone with `destroy()`, and `TEDxStage.destroy(root)` undoes everything inside an element.
- Smaller files: `core`, `forms` and `scenes`, each with a minified copy, together with types in `stage.d.ts`.
- `TEDxStage.timeLeft()`, `TEDxStage.toggle()`, and the guides **Choosing a component** and **Forms**.
- Styles for high contrast modes, 44px targets on touch screens, text that follows the browser's text size, and the peso sign.

**Changed: please check your code**
- `fileDrop()` no longer imitates an upload. Pass your own `upload` function, or leave it out and the files are sent with the form.
- `dateRangePicker()` returns `{ from, to }` as its value rather than `{ s, e }`. It counts days unless you change `text.unit`, and "Event week" is no longer a built-in quick pick.
- `combobox()` and `tags()` use the words "option" and "options" unless you pass `noun`.
- A busy button is marked `aria-disabled` rather than `disabled`, so it keeps the keyboard focus.
- Entrances are hidden only while the script is running, so the page is readable without it.

**Fixed**
- A disabled select no longer opens, and a form reset updates what it shows.
- `validateForm()` accepts every picker.
- Calendars and lists open above everything else, so a scrolling or clipped parent no longer cuts them off.
- Countdowns on the same page always agree.

**Merged**
- **Toast** is now part of **Toaster**. `TEDxStage.toast()` works as before.

## 1.0.0 (22 December 2026)

- The first complete version, with 44 components.
