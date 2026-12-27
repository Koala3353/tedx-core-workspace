# SVG library

Every icon and line graphic on the event website comes from this library, so that the whole site looks as if one person drew it. There are 83 icons and 6 graphics.

## Rules

- **Use the library first.** Do not add another icon set, an icon font, emoji or an icon drawn from memory.
- **One meaning, one icon.** The index says what each icon stands for. For example, `calendar` always means a date, and `triangle-alert` always means a warning or an error.
- **Pair icons with words.** An icon may stand alone only on a familiar control such as close or search, and that control then needs an `aria-label`.
- **Leave the drawing as it is.** Icons use a 24px grid, a 1.75 line, round ends and `currentColor`. Change the size and the text colour, never the shape or the line style.
- **Sizes.** Use 18px in buttons and rows, 14px in status labels, 24px in navigation and 48px at most. An icon is never the main picture of a section.
- **Colour.** Icons take the colour of their text. Red is used only through `--accent-ink`, and errors use `--warn`.
- **Graphics stay quiet.** Use one in a section, behind or between content, with `aria-hidden="true"`. Never place one over a photograph or behind the logo.

The library components already contain the icons they need, so leave those as they are.

## Using an icon

Copy the SVG into the page, or place `sprite.svg` on the event website and refer to one icon at a time. The sprite must be served from the same website as the page.

```html
<button class="tx-btn tx-btn--secondary" type="button">
  <svg width="18" height="18" aria-hidden="true"><use href="/svg/sprite.svg#calendar-plus"/></svg>
  <span class="tx-btn__label">Add to calendar</span>
</button>

<!-- without words, the control needs a name -->
<button type="button" aria-label="Close"><svg width="18" height="18" aria-hidden="true"><use href="/svg/sprite.svg#x"/></svg></button>
```

In React, `lucide-react` provides the same icons under the same names, for example `<CalendarPlus size={18} strokeWidth={1.75} aria-hidden />`. The icons in the group "The stage" were drawn for this event, so take those from the library.

## When an icon is missing

1. Look for a near meaning in the index, because the same idea may have another name.
2. If there is none, take the icon from [Lucide](https://lucide.dev), which is the source of this library, and set the line to 1.75.
3. If Lucide has none either, draw it on the same grid: a 24px canvas with 2px of clear space, a 1.75 line, round ends, no fill, and as few lines as possible. Check it at 18px before you use it.

List any icon you added at the end of the work, so that the team can add it to the library.

## Licence

The stage icons and the graphics were made for this event. All other icons are from Lucide and may be used freely under the ISC licence, which is included as `LICENSE.txt`.

## Index

The files are in `assets/svg/icons/`, `assets/svg/graphics/` and `assets/svg/sprite.svg`.

### The stage

- `stage-light`: The stage, or a principal moment
- `curtain-open`: The event begins
- `curtain-closed`: Not yet open, or ended
- `stand-mic`: A talk in progress
- `hall-seat`: A seat, or the seating plan
- `torn-ticket`: Admitted, or a used ticket
- `cue-cards`: Speaker notes or resources
- `clicker`: Slides or a presentation

### The event

- `calendar`: A date
- `calendar-plus`: Add to calendar
- `clock`: A time
- `map-pin`: The venue or an address
- `ticket`: A ticket or registration
- `qr-code`: The code on a ticket
- `scan-qr-code`: Check-in at the door
- `mic-vocal`: A speaker or a talk
- `theater`: A performance
- `list-ordered`: The programme
- `coffee`: A break
- `id-card-lanyard`: A badge or a volunteer
- `users`: The audience or a team
- `user-round`: One person
- `lightbulb`: An idea or the theme
- `quote`: A confirmed quotation

### Getting there

- `navigation`: Directions
- `bus-front`: A bus or a jeepney
- `train-front`: A train
- `square-parking`: Parking
- `accessibility`: Accessible entry or seating
- `door-open`: An entrance
- `map`: A map
- `phone`: Telephone
- `luggage`: Bag storage

### Actions

- `arrow-right`: Continue, or a link onward
- `arrow-left`: Back
- `arrow-up-right`: A link that leaves the site
- `download`: Download
- `upload`: Upload
- `copy`: Copy
- `share-2`: Share
- `link`: A link
- `search`: Search
- `sliders-horizontal`: Filters
- `printer`: Print
- `pencil`: Edit
- `trash-2`: Delete
- `plus`: Add
- `minus`: Remove one
- `x`: Close
- `menu`: Open the menu
- `ellipsis`: More options
- `bookmark`: Save
- `heart`: Favourite
- `rotate-ccw`: Try again
- `eye`: Show
- `eye-off`: Hide

### Controls

- `check`: Selected or completed
- `chevron-down`: Opens below
- `chevron-up`: Closes upward
- `chevron-left`: Previous
- `chevron-right`: Next
- `play`: Play
- `pause`: Pause
- `volume-2`: Sound on
- `volume-x`: Sound off
- `captions`: Captions
- `maximize`: Full screen
- `sun`: Light theme
- `moon`: Dark theme
- `globe`: Language

### Messages

- `circle-check`: Success
- `triangle-alert`: A warning or an error, in amber
- `info`: Information
- `circle-question-mark`: Help
- `bell`: A notice
- `mail`: Email
- `message-circle`: A message
- `lock`: Private or secure
- `shield-check`: Privacy and consent
- `file-text`: A document
- `image`: A photograph
- `award`: Recognition or an award
- `wifi-off`: No connection

### Graphics

- `rule-ticks`: A divider between major sections, marked like a stage ruler
- `perforation`: The tear line of a ticket or a pass
- `light-rings`: Pools of light behind a number or a short heading
- `curtain-folds`: A quiet curtain at the edge of a section
- `hall-rows`: Rows of seats with one lit. It is decorative, so it is not the plan of the venue
- `corner-marks`: Marks around one photograph or figure
