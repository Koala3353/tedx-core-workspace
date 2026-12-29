# Brand book source

This folder is the source of the public brand book at `/brand-book/`. The built copy is in `public/brand-book/`, so never edit that copy by hand.

It is a component library for the event website. It holds no registration form, server or event data.

| Folder | What it holds |
|---|---|
| `project/` | Components, tokens, guides, email template and the version number |
| `site-src/` | The pages around them, and the library pictures |
| `tools/` | The build and the checks |

## Change something

1. Edit the files in `project/` or `site-src/`.
2. If the change matters to people who use the library, raise the number in `project/VERSION` and describe it in `project/CHANGELOG.md`.
3. Build it:

   ```bash
   python3 tools/tokens.py && python3 tools/skill.py && python3 -I tools/site.py
   ```

4. Serve `public/` on port 5191, and then check every component in both themes, on phones and with reduced motion:

   ```bash
   node tools/check.mjs
   ```

   Set `CHROME` to a headless browser first, such as Playwright's `chrome-headless-shell`. Never use your everyday Google Chrome.

5. When a component looks different, take its library picture again with `node tools/thumbs.mjs http://localhost:5191/brand-book Name`, and then build once more.

The email templates come from the portal's own layout, `supabase/functions/email-adapter/layout.ts`. After that layout changes, run `node tools/email.mjs` before step 3.

`tools/design_system.py` prepares the same content for the Claude design system.
