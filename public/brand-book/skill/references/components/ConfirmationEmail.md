# Confirmation email

This is the email that an attendee receives after registering. It is also their ticket, so it carries the same moment as the website: the light strikes the stage, a tick is drawn, and the ticket shows the seat on a red stub.

**The files** are in `assets/email/`:
- [registration-confirmed.html](assets/email/registration-confirmed.html): the template, with a `{{placeholder}}` for each detail.
- [registration-confirmed.txt](assets/email/registration-confirmed.txt): the plain text version, which must be sent alongside it.
- [registration-confirmed.sample.html](assets/email/registration-confirmed.sample.html): the template with sample details.
- [light-strike.gif](assets/email/light-strike.gif): the opening animation, which plays once.

**What you provide**
- **Attendee:** `first_name`, `full_name`, `seat`, `reference`, `ticket_type` and `ticket_note`.
- **Event:** `event_date`, `doors_time`, `first_talk_time` and `venue`.
- **Links:** `calendar_url`, `map_url`, `programme_url` and `release_url`.
- **QR code:** `qr_url`, which is a hosted PNG of at least 480px. Generate it on your own server, and encode a random code that cannot be guessed, never personal details.

**Rules**
- Escape every value before placing it in the HTML, because names are typed by the public.
- Send the email only after the registration has been saved, and attach the same calendar file that the website offers.
- Host the images on the event site before launch, and update their addresses in the template.
- The red stub is the only red area, so the button remains dark. A white button would lose its label in Gmail on iPhone, where dark mode reverses text colours.
- Never add a sponsor's name or logo, and use the address only for this event.
- Send a test to Gmail, Apple Mail and Outlook, on a phone in dark mode, before registration opens.

**Dark mode:** the email is dark in every mail app. The template includes measures for the apps that change colours, such as Gmail on iPhone.

**If images are blocked:** the name, seat, reference and venue are text, so the ticket still works. Outlook on Windows does not play the animation and shows the finished picture instead.

_Intentional addition: the portal's emails go to the core team, so this one was designed for attendees._

## Working markup

```html
<!-- On the server, after the registration is saved. `send` is your mail service. -->
<script type="module">
import { readFile } from 'node:fs/promises';

const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fill = (file, data, safe) => file.replace(/\{\{(\w+)\}\}/g, (_, key) => {
  if (!(key in data)) throw new Error(`Missing ${key}`);
  return safe(data[key]);
});

const html = await readFile('email/registration-confirmed.html', 'utf8');
const text = await readFile('email/registration-confirmed.txt', 'utf8');

await send({
  to: attendee.email,
  subject: 'Your seat at TEDxAteneodeManilaU is reserved',
  html: fill(html, data, esc),
  text: fill(text, data, String),
});
</script>
```
