# Agenda

The agenda shows the programme as one list on `s1`. Times are set in Inter 600 with tabular figures and a small AM/PM under them. The session in progress sits on a lighter row with a larger title and a live "On stage" status, while finished sessions dim to `muted`.

**What you provide:** an ordered list of sessions, each with a time, a title, one line of detail and an optional status. Mark the current session with `data-now` and finished ones with `data-past`, computed from Manila time (UTC+8).

**Rules:** use 12-hour times ("2:00 PM"), never 24-hour, and mark one `data-now` at most. On phones, the status moves under the title.

**Colour:** add `data-tone` to the rows and the filter button of a session. The colour marks the time, and it fills the row that is on stage now.

**Changes to the programme**
- **A new time:** add `data-moved`, keep the old time in an `s` element above the new one, and explain the change in `.tx-agenda__note`. Leave the note in place until the event is over, because people return to a time they remember.
- **A cancelled session:** add `data-cancelled` instead of deleting the row, so that nobody waits for it. Say whether the sessions around it are affected.
- For a change that affects everyone, add a **Notice banner** as well.

**Filter:** a group of buttons in `.tx-filter` shows one session at a time. Give each row a `data-session`, give each button the same word in `data-show`, and call `TEDxStage.agendaFilter(filter, list)`. Rows without a session, such as the break, appear only under "Everything". The number of rows is announced after each choice.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
