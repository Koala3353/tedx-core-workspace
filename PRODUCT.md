# Product

<!-- impeccable:product-schema 1 -->

> Written 30 Nov 2026 from the round 9 user-testing report, the council input, the owner's decisions and the live site. The structured interview in impeccable `init` could not run (this was written by a delegated agent with no question tool), so every inferred fact is marked **(assumption)**. Confirm or correct those lines with the owner; everything unmarked is confirmed by the owner, the code or the live site.

## Platform

web

Installable phone-first web app (PWA, Add to Home Screen). Mobile web, not native. Desktop is a secondary but real surface for heads and admins.

## Users

The core team of TEDxAteneodeManilaU for the 2026-2027 term: about 60 to 70 students in 11 committees (External Relations, Finance, Logistics, Marketing & Communications (MCD), Marketing Strategy, PRISM, Programs & Activities, Recruitment Secretariat, Stage Management, Talent Recruitment, Website Development). Mostly on phones at 375px, between classes, in a hurry, often with patchy campus data.

| Role | Who | Situation | Main jobs |
|---|---|---|---|
| Regular member (core member) | Most of the team. 1st to 4th year students, mixed confidence with English (some Filipino first language), some at 150% system text | Opens the app for under a minute at a time, from a push or a group chat link | See what they owe today, update or finish a task, find who to ask, add an event to Google Calendar, read and acknowledge announcements |
| Committee head | One or two per committee, some first-time leaders | Phone first, laptop for planning | See what their members owe, assign and accept work, check what is waiting for their OK, ask other committees for help, keep committee links |
| Admin | Project Managers (3) and VP HRTD | Laptop and phone; some are afraid of breaking things for 65 people | Add and place people, give roles and access, open services, set the event phase, publish announcements and reminders, nudge stragglers, look at data |
| Review desks | MCD (publicity sign-off), FIN (finance review) | Process queues on Desk | Review and decide on requests sent to their committee |
| Guests | Invited speakers and outside contacts | Open a link once or twice, never install | See "My part": what is needed from them, their contact, where and when |

Learning styles seen in testing: A skims and wants speed, B reads labels and wants certainty that something saved, C struggles with jargon and three equal choices and needs one obvious next action per screen.

## Product Purpose

One place for the core team to run the event: who owes what, by when, who to ask, and what the event-day plan is. It replaces scattered Sheets trackers, Messenger threads and Drive folders for day-to-day coordination.

Success means: a member can finish a simple task in under 30 seconds from a notification; a head can see in one screen what is waiting for them; an admin can start a term in a clear order without fear; no help request ends in a closed door.

Event day: 17 Apr 2027 (138 days out on 30 Nov 2026). Online contest 28 Feb to 12 Mar; TEDify 20 Mar.

## Positioning

Built around this team's actual structure: committees, heads, the MCD and FIN review desks, between-committee requests, the event phase and the run of show, with roster-gated sign-in on the school Google domain. A generic task app cannot know who heads which committee, who accepts a deliverable, or that publicity sign-off is a separate step from finishing a task.

## Operating Context

- Navigation: regular members get a 5-tab bottom bar **Today, Tasks, Calendar, Help, Team**. Heads and admins keep **Today, Work, Event, Team, Desk**. Desktop uses a sidebar.
- Sign-in: Google with a `student.ateneo.edu` account on the term roster; email code fallback; guests through an invite link.
- Notifications: web push (on iPhone only from the installed Home Screen app) and email reminders (sent through Google Apps Script); quiet hours 10 PM to 7 AM.
- Time: everything shown in Manila time. Add to Google Calendar and .ics export.
- Data: Supabase (Postgres, RLS, Edge Functions). Hosted on GitHub Pages at `koala3353.github.io/tedx-core-workspace`.
- Rituals: term start (people, placements, heads, services, phase, privacy custodian, reminders), weekly committee check-ins, review queues, event-day war room and live run of show.

## Capabilities and Constraints

Confirmed capabilities: Today overview (Overdue, Due this week, Coming up, Waiting on others); tasks with checklists, notes, collaborators, dependencies and handoffs; deliverables with acceptance; requests between committees and a service catalog ("Ask a committee"); "Who do I ask?" chips; calendar; timeline (list, calendar, gantt); notifications and announcements; team directory, committees and quick links; Team setup with nudges and Paste a list; Roles & access with reviewed publish; Data (read-only grid, CSV); imports; privacy and turnover tools; event boards (war room, run of show, TEDify, online contest, inventory, QR check-in); guest and speaker pages; member preview for admins.

Owner decisions already made (Nov 2026):
- Members get the 5-tab bar above; heads and admins keep theirs.
- Members can complete simple tasks themselves (no head review when no deliverable or review gate is attached).
- Publicity sign-off leaves the Event tab; it stays on Desk for MCD and shows as a status on the work item.
- The TEDify board becomes a field ("Show on TEDify board"), not a title keyword.
- SHA-256 file hashes are hidden from members (kept behind technical details for MCD and admins).
- Admins can remove (end membership of) and restore members.

Technical constraints: React 19 + Vite + TypeScript; no animation library today (custom CSS, `useFlip`, `useReveal`, `celebrate.ts`); global reduced-motion kill switch; server-paged lists (no bulk edits yet); some copy comes from server strings and must be changed in the backend.

Terminology to keep: deliverable, Desk, MCD, FIN (spell out "Publicity (MCD)" and "Finance (FIN)" on member screens and add a "What does this mean?" tap). Terminology to change (council, round 9): Send for review -> "I'm done, send for review"; Mark blocked -> "I'm stuck"; agreement / handoff -> "Request"; Gantt -> "Timeline"; Overview layouts -> "Today layouts"; Waits on / next steps -> "Needs first"; Target -> "Aim to finish by".

Undecided:
- Whether heads keep a pre-check before MCD publicity sign-off (council D1 dissent).
- Undo window length for status changes (depends on what the server can reverse).
- Whether `motion` (Motion for React) is added as a dependency for sheets and layout animation. **(assumption: allowed if it stays under about 40 KB gzipped and respects reduced motion)**

## Brand Commitments

- Name: TEDxAteneodeManilaU. Official logo artwork in `public/brand/tedx-logo-on-dark.png` and `tedx-logo-on-light.png`; the logo lives on solid black on the sign-in stage.
- License line on sign-in and the sidebar: "This independent TEDx event is operated under license from TED."
- One accent colour: TEDx red `#eb0028`. Fonts: Inter (display) and Karla (body). Dark theme is the default; a light theme exists.
- Owner-chosen visual direction for the revamp: **Stage** (cinematic dark like a TED stage, red used as a spotlight on the one action that matters, tactile springy motion). Visual detail lives in DESIGN.md, not here.
- Voice: plain, short, warm, direct. Filipino-friendly simple English **(assumption: aim for about a grade 6 reading level on member screens)**. Every empty or closed state names a person or a working door. No emoji. No em dashes. No engineer words in user copy ("request key", "custody", "ceiling", "eligible approver").

## Evidence on Hand

- `email-previews/round9/user-testing-report.md` and 27 screenshots (`01`-`27`), `council-input.md`, `council-round1-anonymized.md` (simulated users, 3 roles x 3 learning styles; real members not yet observed).
- `email-previews/round10/design-audit.md` (this revamp's page audit).
- Live roster today: 5 people (3 PMs, VP HRTD, 1 head), no services open, no event phase, no deliverables, no announcements. Do not invent member counts, testimonials or usage numbers beyond these.

## Product Principles

1. **One obvious next step per screen.** Every screen answers "what do I do now" with a single primary action; everything else is secondary or tucked away.
2. **Never a closed door.** Every empty, closed or error state names a person or a working way forward.
3. **Show that it worked, where the person is looking.** Every save, send or failure is confirmed at the point of action, never only at the top of a long page.
4. **Plain words beat precise jargon.** Rename only what caused a failure, and explain the rest with a tap.
5. **Safe to try.** Reversible where the server allows, a plain summary before anything that affects many people, and no false "you're all set".

## Accessibility & Inclusion

- WCAG 2.2 AA. 44px minimum touch targets. Text never below 12px (tab labels 12px minimum).
- Must hold at 150% system text on a 375px phone with no horizontal scroll and no truncated primary labels.
- Reduced motion respected everywhere; every animation has a text equivalent and an `aria-live` announcement for state changes.
- Screen reader rows announce a meaningful name ("Open Core Dashboard"), not "open".
- Low-end Android and patchy data: show cached data instantly, never block on animation.
