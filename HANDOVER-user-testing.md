# Handover: simulated user testing of the TEDx Core Workspace

Paste everything below the line into a new Claude Code chat opened in
`/Users/jackson/Documents/Programming/Orgs/tedx-ct-portal/app`.

---

You are taking over a usability review of the **TEDxAteneodeManilaU Core Workspace**, a web portal (installable as an app) that the student organizers of TEDxAteneodeManilaU use to run their event. Your job is to **use the portal the way real people would**, through simulated users of different roles and skill levels, and run their experiences through `/anthropic-skills:llm-council`. The goal is a prioritized list of pain points, confusions, missing features and fixes, so the portal ends up easy for everyone and complete for the people who run it.

**This round is review only.** Don't change code, the database, Apps Script or deployments. Don't commit or push. Produce the report described at the end. The owner will decide what gets built.

## 1. The product

- **Who uses it:** about 60 to 70 core members across 11 committees, roughly 8 per committee, plus invited guests and speakers. Most use it on their phones, as an installed app, often in a hurry between classes.
- **Committees** (codes in brackets):
  - Delivery: External Relations (EXREL), Finance (FIN, heads only), Logistics (LOG), Marketing Strategy (MARKSTRAT; subteams may cross into each other's work and must not be split), Programs & Activities (PROGACT), Recruitment Secretariat (RECSEC), Stage Management (STAGEMAN), Talent Recruitment (TALREC), Website Development (WEBDEV).
  - Review services: MCD (Marketing & Communications; signs off publicity) and PRISM (member check-ins and feedback).
- **Leadership:** Project Managers (PM) and VP HRTD are full admins.
- **Event day:** Apr 17, 2027. The countdown shows on sign-in and in the shell.
- **Live site:** https://koala3353.github.io/tedx-core-workspace/ (GitHub Pages). Repo: Koala3353/tedx-core-workspace. Backend: Supabase project `wyurosneoxfqqrrvstke`. Email: a Google Apps Script relay ("TEDx reminder relay") under the school account.
- **Stack:** React 19, Vite, TypeScript (dense, terse style in many files), Supabase Postgres RPCs (security-definer functions with permission checks), edge functions. Dark theme by default with a light theme. One accent colour, TEDx red #eb0028. Fonts are Inter and Karla.

### Navigation (five tabs; Desk only for role holders)
- **Today:** what needs you now, Notifications, Announcements.
- **Work:** Tasks, Deliverables, Working together (agreements and handoffs between committees), Ask a committee (requests), Inbox (requests sent to your committee; reviewers), Find.
- **Event:** Calendar, Timeline (List, Calendar and Gantt views), Publicity sign-off (heads), Inventory, Guests & speakers (role holders), event board, run of show, war room, event QR codes.
- **Team:** People, My committee (heads), Start here (guides), committee pages with Quick links.
- **Desk:** Budget (FIN), Publicity sign-off (MCD), Check-ins (PRISM), Mentoring, Reports, and Admin with these sections:
  - Organization: Roles, Roster, Placements, Committees, Deliverables, History
  - Roles & access
  - Data (read-only, spreadsheet-style)
  - Imports
  - Team setup
  - Service setup
  - Phases and statuses
  - Overview layouts
  - Privacy tools
  - Turnover
  - Announcements publisher
  - Reminder settings
- **Guests** see a short list instead: My part, Event info, Shared with me, Tasks.
- **Header menu:** Settings, theme, Message the developer, Sign out.
- **Settings sections:** Profile (including display name), Appearance, Alerts and reminders, Install the app, Getting started (tour and setup again), Connections (Drive), Privacy and your data, Help, Signed in (including "Sign out of all devices").

### Roles and capabilities
- **Regular member:** core member with no special capabilities.
- **Committee head:** `committee.manage` for their unit. Assigns work, manages committee links, accepts deliverables, sees "My committee".
- **Reviewer capabilities:** `department.review`, `finance.review` (FIN), `mcd.review` (MCD), `feedback.review` (PRISM), `mentoring.view`, `reports.view`.
- **Admin:** `admin.configure`. A full admin also has `roles.manage`, needed for Data, Roles & access, Imports and previewing as a real member.
- The server enforces every permission. The UI only hides what you can't use.

## 2. What changed recently (judge the current state, not the old one)

Most recent first:

1. **Reminders switched on**
   - Published reminder settings now take effect.
   - An Apps Script trigger is meant to run reminders every 15 minutes. GitHub's scheduler had been firing only every 6 to 9 hours.
   - The trigger only starts once the owner adds two secrets to Script properties and runs `installReminderTrigger` once.
2. **Empty states:** every member and guest page shows a message, a next step, and one of 16 line illustrations (grey with a red accent) when it has no data.
3. **Bug audit:**
   - Plain-language labels replaced internal jargon and raw database states. For example, "todo" is now "To do".
   - Desk cards match their page titles.
   - Fixed links: events open the right calendar month, and the Work hub links point to the right lists.
   - Two-row Work tabs on phones.
   - Confirmations before restoring old versions.
   - Guests no longer see "New task".
   - Zero-count filter chips are hidden.
4. **Official logo everywhere:** the full uncropped artwork, tagline included. It's used in the app icons, sidebar, header, sign-in and loader, with white or black text to match the theme.
5. **Server-side search, filters and sort** on tasks, deliverables, the inbox, budget and recipient preview. Committee heads default to "My committee".
6. **People pickers grouped by committee**, bulk placement changes for admins, display name editing, Sign out of all devices.
7. **Committee quick links:** heads add, pin, reorder and remove links; members see them on the committee page and on Team.
8. **Speed:** permission checks rewritten (pages went from hundreds of milliseconds to around 10 ms), smarter refreshing, and clear conflict messages ("Someone else changed this… What you typed is kept here").
9. **UX:**
   - Pending states on buttons, editors opening inline next to what you clicked, toasts.
   - Confetti and check animations on big wins.
   - Themed dropdowns, checkboxes and date inputs.
   - A cinematic loader, lazy loading, search and grouping for 60+ people, and a searchable person picker.
10. **Earlier:**
    - Settings page, minimal sign-in page, Data page.
    - Calendar popups and one-click Add to Google Calendar.
    - Timeline Calendar and Gantt views.
    - Admin preview as a chosen member.
    - HTML emails.
    - Email-code sign-in for accounts blocked from Google sign-in.
    - Message the developer.

**Decisions the owner hasn't made yet** (note how they affect each persona, but don't decide them):
- Where Publicity sign-off lives: under Event, under Desk, or both.
- The event board's "TEDify" title tag, which reads like a workaround.
- Whether members should see file fingerprints (SHA-256 hashes) on the Publicity page.

**Known limits:**
- Server-paged lists can't be bulk-edited except placements.
- Per-committee Gantts are filtered views, not separate saved plans.
- The tab icon is the full logo, which can't be read at 16 px. The owner chose to keep it.

## 3. How to see the portal

1. **Live site, signed in (best).** Ask the owner to sign in inside your built-in browser pane (`mcp__Claude_Browser__*`). Sign-in uses Google or an emailed 8-digit code, and you can't do either yourself. Their account is a full admin. Use Admin → Preview as member (`/member-preview?member=<id>`, with a searchable picker) to see the portal as specific people. Don't change real data. Treat it as read-only unless the owner says otherwise.
2. **Local harnesses with sample data.** The dev server runs at http://127.0.0.1:5173. Start it with `preview_start` name `tedx-dev` if it isn't running; never start a dev server with Bash. The harnesses are in `email-previews/` (gitignored):
   - **Member pages inside the real shell:** `/email-previews/round7/member.html?path=/work&caps=committee.manage`. Add `&guest=1` for a guest, `&fresh=1` for the setup wizard and `&empty=1` for empty data. `window.__sweep(paths)` visits each path and records text and console errors.
   - **Admin and desk pages:** `email-previews/round7/admin-harness.tsx`.
   - **Admin pages at real scale** (65 people, 11 committees): `email-previews/scale-harness.tsx`, using `m.mount('org'|'access'|'task'|'settings'|'pickers')`.
   - **Other mounts:** `harness.tsx` (calendar, timeline, team, data, controls, celebrate, and the standalone login, account and boot pages), `links-harness.tsx`, `round5/polish/polish-harness.tsx`, `round8/illustrations.html`.
   - Some pages (inventory, war room, run of show, speakers, PRISM, mentoring, publicity) have mocks of the wrong shape. Fix the mocks inside `email-previews/` if you need them; that folder is fine to edit.
3. **Phone checks:** test at 375x812 (`resize_window` preset mobile), then desktop, and dark and light themes. Reset the viewport afterwards.

## 4. Personas: 3 roles × 3 learning styles = 9 simulated users

Give each a name, committee, device and context. Use these learning styles:
- **A. Quick adapter:** tech-savvy, skims, uses shortcuts, gets annoyed by friction and slowness.
- **B. Average:** learns with a bit of guidance, reads labels, sometimes unsure what a tab means.
- **C. Struggles:** a slower learner, anxious about breaking things, reads every word or none, phone only, easily lost, may skip the tour. Include one persona whose English is a second language or who has lower vision and uses larger text.

**Regular member (e.g. a Logistics core member).** Tasks to attempt:
- First sign-in, setup wizard, install the app, turn on reminders.
- Find what's due this week and update a task, including marking it done.
- Find their committee's quick links.
- Ask another committee for help.
- Add an event to Google Calendar.
- Find who to ask about something.
- Read and acknowledge an announcement.
- Message the developer.
- Change their display name and theme.
- Recover from a mistake, for example an error or two people editing the same thing.

**Committee head (e.g. Stage Management head).** Tasks to attempt:
- See what their members owe, assign and reassign tasks, create a deliverable.
- Accept a deliverable.
- Add, pin and reorder committee links.
- Set up an agreement or handoff with another committee.
- Use the timeline Gantt for their committee.
- Filter lists to "My committee".
- Answer a request in the Inbox.
- Review publicity before it goes to MCD.
- Use the calendar to add a committee event.

**Admin (e.g. a Project Manager).** Tasks to attempt:
- Add 10 people from a pasted spreadsheet and nudge those not signed in.
- Place people in committees in bulk and change a role.
- Find one person among 65.
- Read the Data page.
- Preview the portal as a specific member.
- Publish an announcement.
- Publish reminder settings.
- Check Roles & access.
- Set up a service.
- Understand privacy tools and turnover without a manual.

For every task, record:
- whether they succeeded and how long it felt
- where they hesitated and why
- what they expected versus what happened
- what words confused them
- what was missing
- how it felt on a phone
- accessibility issues
- anything that felt slow, broken or "weird"

Also note anything that's great and should be kept.

## 5. Using the council

For each persona (or one council per role, with the three learning styles as inputs), invoke `/anthropic-skills:llm-council` with:
- their raw experience log
- the question: "What are the most important problems this person hit, what's the root cause, and what's the smallest change that fixes it for everyone?"

Have the council weigh ease of use for learning style C against power and speed for learning style A, and call out where those conflict.

## 6. Deliverable

Write the report to `email-previews/round9/user-testing-report.md`, and attach key screenshots from `email-previews/round9/` with SendUserFile. It should contain:

1. **Executive summary:** the 5 biggest issues and the 5 best things.
2. **Persona journeys:** a short narrative per persona (9 in all) with friction points.
3. **Prioritized fix list:** one table with these columns:
   - issue
   - who it affects (role and learning style)
   - severity (blocker, major, minor, polish)
   - evidence (route or file:line, screenshot)
   - proposed fix
   - effort (S, M or L)
   - whether it needs backend or a product decision
4. **Feature gaps:** what each role expected to exist but didn't find.
5. **Copy and terminology:** a glossary of confusing terms and suggested plain replacements.
6. **Onboarding:** what the tour, setup wizard and empty states should teach, by persona.
7. **Accessibility and phone findings.**
8. **The three open product decisions**, with the council's recommendation for each.

## 7. Ground rules from the owner

- **No changes in this round.** Review only: no code, database, Apps Script or deployment changes, no commits, no pushes.
- **For later rounds:** the owner approves screenshots before anything is pushed to `main`, because pushing to `main` deploys the site. Database migrations are applied by the coordinating chat, never by sub-agents.
- **UI copy:** no emoji and no em dashes. Plain, friendly language. TEDx red only as an accent. Every action needs immediate feedback.
- **Secrets:** never ask for or handle secrets, passwords or API keys. The owner enters those.
- **Data:** treat real member data as private. Don't paste names or emails into outside services.
- **Org note:** the user's organization instructions mention an unrelated company context file (Ritual Matcha). It doesn't apply to this TEDx project, so skip it.
