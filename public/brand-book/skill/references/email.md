# Email standard

Every email comes from the same layout, so a visitor recognises it before reading the sender. The templates are in `assets/email/`, and the **Email** component shows them.

## The layout

| Part | Standard |
|---|---|
| Header | One picture, 560 by 132, on solid black. The whole logo stands on the left, and red dots grow into solid red on the right with one white icon on top |
| Small line above the heading | Optional. A red square marks something that is late or due soon, while everything else stays grey |
| Heading | One short line that states the news, 32px on laptops and 28px on phones |
| Text | One to three sentences, 17px |
| Detail | One block, or two at most: an item with its date as a calendar leaf, a list of facts, numbered steps, or a code |
| Button | One red button with a verb first. It fills the width on phones |
| Footer | The event name, why the reader received the email, and the licence line |

The email is a single column of at most 560px. The page is `#000000`, the card is `#141416` with 24px corners, and the blocks inside it are `#1a1a1d` with 16px corners.

## The header picture

- Use one of the supplied pictures in `assets/email/headers/`: `event`, `code`, `reminder`, `welcome`, `news` and `update`. Choose it by the purpose of the email.
- The logo sits beside the dots, never above them on its own and never on top of them. It is always complete.
- Never place words, a photograph or a sponsor in the header, and never draw a stage or a light.
- If the picture cannot be attached, leave the header out and open with the event name in plain text. Never retype the logo.

## Wording

- The subject line states the news in under 50 characters: "Your registration is confirmed".
- The preview line adds something new, and it does not repeat the subject.
- Put what the reader needs on the day, such as the date, the time and the venue, in live text and never only in a picture.
- Follow **Language and tone**: full sentences, joined with transition words, with no emoji, dashes or exclamation marks.

## Dark in every mail app

The email is dark in both light and dark mode, and it is built to survive the changes that mail apps make to colours.

- `color-scheme` is declared as `dark` only, so Apple Mail leaves the email alone.
- Each background is repeated as a flat `linear-gradient`, because Gmail on iPhone inverts plain colours but not images.
- Text sits inside the `gmail-screen` and `gmail-diff` pair, which turns inverted text back.
- Never use red for text. A red square beside light text marks urgency instead, since inverted red cannot be read.
- Layout uses tables and inline styles, because several mail apps ignore anything newer. Scripts, web fonts and hover effects do not work in email.

## Sending

- Attach the header picture with the content ID `header`. Never load pictures from a web address, because many apps block them.
- Send HTML and plain text together, and keep the HTML below 100 KB, because Gmail cuts longer messages.
- Escape every value that a person typed before it goes into the HTML.
- An email that people can switch off carries a link to that setting in the footer. Confirmations and codes do not need one.
- The mailing list is used only for this event, and it is never shared with a sponsor.

## Before sending

1. Fill in every `{{field}}`, and search the result for `{{`.
2. Send a test to Gmail on a phone and on a laptop, and to Apple Mail, in light and dark mode.
3. Read the plain text version on its own.
4. Check the date, the time and every link against the website.
