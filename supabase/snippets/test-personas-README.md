# Test personas for UI/UX testing

Two hand-run SQL snippets. Neither one is a migration.

- `test-personas-seed.sql` adds 8 clearly labelled test people to the current term, with mock work.
- `test-personas-cleanup.sql` removes them again, or retires them where the database can't delete a row.

Every row the seed creates is recorded in `test_fixtures.test_fixture_rows`, so cleanup touches only those rows. The ledger sits in its own schema on purpose: a table in `public` or `app_private` would fail the privacy-disposition catalog check (`app_private.disposition_catalog_current()`) that later migrations run.

## What gets created

| Persona | Sign-in email | Position | Gives |
|---|---|---|---|
| Test Bea (LOG member) | keene.xander.brigado+t-log-member@student.ateneo.edu | Log Core | member of LOG |
| Test Carlo (LOG member) | keene.xander.brigado+t-log-member2@student.ateneo.edu | Log Core | member of LOG |
| Test Dani (StageMan member) | keene.xander.brigado+t-stageman-member@student.ateneo.edu | StageMan Core | member of STAGEMAN |
| Test Enzo (StageMan head) | keene.xander.brigado+t-stageman-head@student.ateneo.edu | StageMan Head | committee.manage, department.review |
| Test Faye (MCD head) | keene.xander.brigado+t-mcd-head@student.ateneo.edu | MCD Head | mcd.review, committee.manage |
| Test Gio (FIN head) | keene.xander.brigado+t-fin-head@student.ateneo.edu | FIN Head | finance.review, committee.manage |
| Test Hana (PRISM head) | keene.xander.brigado+t-prism-head@student.ateneo.edu | PRISM Head | feedback.review, committee.manage |
| Test Ivo (PM, no roles.manage) | keene.xander.brigado+t-pm@student.ateneo.edu | its own role, "Test PM (admin.configure, no roles.manage)" | admin.configure, reports.view, but **not** roles.manage, so not a full admin |

Seats use the roster's own helper (`app_private.tedx_materialize_seat`), so committee membership and grants look exactly like seats added in Team setup. People start as "invited". No welcome email is queued.

The mock data is all titled `[TEST] ...`. Dates are counted from the day you run the seed (Manila time).

- **21 tasks** across all 8 people:
  - overdue, due this week, coming up, and done;
  - 2 waiting for head review (a LOG one and a StageMan one, both under a deliverable);
  - 2 blocked, with a reason;
  - checklists in several states;
  - 2 with collaborators.
- **5 deliverables:**
  - LOG event-day logistics plan, with 4 linked tasks;
  - StageMan stage and tech rider, with 3 linked tasks;
  - LOG catering budget: budget work, so it needs FIN review;
  - StageMan recruitment poster: publicity work, so it needs MCD review;
  - PRISM feedback report.
- **6 calendar entries:**
  - a LOG huddle and a StageMan run-through, both visible to that committee;
  - 4 private meetings and deadlines, each visible only to its owner.
- **4 committee quick links:** 2 for STAGEMAN, added by Test Enzo, and 2 for LOG, added by you.

## Not seeded, and why

| Item | Why it's skipped |
|---|---|
| Requests and services (FIN, MCD, general) | Requests can only be submitted to a service that is open. Opening a service changes real configuration (`request_types`) and writes to the admin audit trail. Requests also need a signed-in submitter and write immutable history. To test them, open a service yourself in Admin, then submit a request as a persona. |
| Committee asks ("working together") | They need a signed-in actor and write immutable negotiation history. Create one in the app as Test Enzo or Test Bea after signing in. |
| Announcements | Each audience (core team or one committee) has exactly one announcement, and its versions are immutable. A test post would replace that audience's real current announcement for real members, and it can't be undone. Test posting as Test Ivo (Test PM) only if you accept that. |
| Notifications | These come from real events, so they appear naturally when you act in the app. For example, assign a task to Test Bea as Test Enzo. Faking them would mean writing to the delivery outbox, which the Telegram, email and push senders read. |

The deliverables that need FIN or MCD review show their requirement on the deliverable itself. The FIN and MCD inboxes only fill once someone submits a request through an open service.

## Run the seed

1. Sign in to the portal yourself at least once. The seed looks you up by `keene.xander.brigado@student.ateneo.edu`. Change `c_owner_email` at the top if that isn't your roster address.
2. Open the Supabase SQL editor (role `postgres`), paste `test-personas-seed.sql` and run it.
3. The result lists each persona with its `preview_path`.

The seed is all-or-nothing:

- It stops without changing anything if there is no active term covering today.
- It also stops if any of these is missing: a committee (LOG, STAGEMAN, MCD, FIN, PRISM), a position, or the owner account.
- It stops if a persona address is already on the roster.
- It refuses to run while fixtures from a previous run are still live.

## Sign in as a persona

1. Use a private window or a separate browser profile for each persona, so you stay signed in as yourself elsewhere.
2. On the sign-in page, choose the emailed code and enter the persona's address, for example `keene.xander.brigado+t-fin-head@student.ateneo.edu`.
3. Google Workspace delivers `+tag` mail to your own inbox. Enter the 8-digit code.

On first sign-in the app links that address to the roster row and the persona becomes active. Supabase Auth limits how many codes it sends per hour. If a code doesn't arrive, wait and try again.

## Preview as a member, without signing in again

1. Go to **Admin > Preview as member** (`/member-preview?member=<membership id>`, using the ids from the seed output).
2. Pick a `Test ...` person.

Things to know about the preview:

- It works only for people who have signed in at least once. Before that it shows "not signed in yet".
- It is read-only and shows Today, Work and notifications.
- Restricted items appear with generic titles. All seeded tasks and deliverables are "ordinary", so they show in full.
- Only full admins can use it. That's your account, not Test Ivo, by design.

## Clean up

Paste `test-personas-cleanup.sql` into the SQL editor and run it. It is safe to run more than once.

It processes only ledger rows of kind `row`. Each row is deleted where possible, otherwise retired:

| What | Outcome |
|---|---|
| Committee links, calendar entries, seats, committee deployments, role grants, Test PM role | Deleted. If something the app wrote later still points at a row, it's revoked, archived or cancelled instead. |
| Tasks and deliverables | Archived, never deleted. Each one got an immutable `TASK-`/`DEL-` reference when it was created. |
| Term memberships | Revoked. In practice always, because they own the archived tasks. |
| Members | Archived and unlinked from their sign-in. The address is renamed to `...+t-tag.retired-<id>@student.ateneo.edu`, which blocks sign-in and lets you seed again later. |

The output starts with **`live tagged rows remaining (must be 0)`**, followed by what was deleted or retired and what remains in the ledger.

Cleanup never writes to immutable or audit tables. These rows stay forever, as for any real task:

- `task_revisions` and `deliverable_revisions`. They name you as the actor, because they need a real account.
- `work_references`.
- The default acceptance policy on each deliverable.
- Any `audit_events`, `restricted_access_events`, `member_view_audit` and comment history you create while testing.

The ledger keeps listing them. The last line of the cleanup file shows how to drop the ledger if you don't want it.

## Caveats (read before running on the live project)

- **Real people will see the test data.** The personas sit in real committees, so they appear to:
  - real members and heads of LOG, STAGEMAN, MCD, FIN and PRISM, in the roster, directory, committee pages, quick links, coordination board and the LOG/StageMan calendars;
  - admins, in Team setup and Roles & access, where the Test PM role is listed.

  Everything is prefixed `Test` or `[TEST]`. Consider telling those heads before you run the seed.
- Tasks and deliverables use up `TASK-`/`DEL-` numbers, so the next real task skips about 21 numbers and the next deliverable about 5.
- Each seeded deliverable pins a default acceptance policy to a current real head or full admin who is signed in. This is the normal trigger behaviour. That row is immutable.
- After a persona signs in, it can turn on reminders. Reminder emails then go to your inbox through the plus address, which is harmless. Personas have no Telegram link.
- Anything you do while signed in as a persona isn't in the ledger and isn't deleted: comments, new tasks, requests, acknowledgements. Cleanup still retires the persona. Archive or cancel such items in the app if they matter.
- Sign-in accounts (`auth.users`) for the plus addresses stay after cleanup. They can't open the workspace, because no active roster row matches. Remove them in Supabase > Authentication only if nothing in the audit history points at them.
- Don't run the seed while the term is frozen for turnover. It requires an active term anyway.
