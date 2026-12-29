# Email

The standard layout for every email that the event sends: the whole logo beside red dots, one card, and one red button. It is the layout that the core team dashboard sends with, prepared for the event website.

Three templates are ready in `assets/email/`: a confirmation, a reminder and a code. Each has an HTML file, a plain text version and a header picture. The markup on this page is the confirmation. Read the **Email standard** in the guides before changing one.

**What you provide**
- A value for each `{{field}}`, escaped for HTML by your own server.
- The header picture, attached to the message with the content ID `header`, so that nothing loads from the web.
- The plain text version, sent as the alternative part of the same message.

**Rules**
- Keep the header, the footer and the licence line in every email.
- One email has one purpose and one red button.
- The look is dark in every mail app. Never remove the repeated gradients or the `gmail-screen` wrappers, because they keep the text readable when an app changes the colours.
- These files are templates only. The library contains no mailing list and sends nothing.
