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

## Working markup

```html
<div class="tx-frame">
  <div class="tx-filter" id="filter" role="group" aria-label="Filter the programme"><button type="button">Everything</button><button type="button" data-show="one" data-tone="blue">Session one</button><button type="button" data-show="two" data-tone="teal">Session two</button></div>
  <ol class="tx-agenda" id="list" aria-label="Programme">
    <li data-past><span class="tx-agenda__time">1:00<small>PM</small></span><div><p class="tx-agenda__what">Doors open</p><p class="tx-agenda__who">Registration at the Leong Hall lobby</p></div><span class="tx-status tx-status--line">Done</span></li>
    <li data-now data-session="one" data-tone="blue"><span class="tx-agenda__time">2:00<small>PM</small></span><div><p class="tx-agenda__what">Session one: Beginnings</p><p class="tx-agenda__who">Three talks, 18 minutes each</p><div class="tx-faces" role="group" aria-label="Speakers in this session"><span><img src="stage/photo-2.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-1.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-3.webp" width="36" height="36" alt="[Describe the photograph]"></span></div></div><span class="tx-status tx-status--live"><span class="tx-status__dot"></span>On stage</span></li>
    <li><span class="tx-agenda__time">3:15<small>PM</small></span><div><p class="tx-agenda__what">Break</p><p class="tx-agenda__who">Coffee in the lobby</p></div><span class="tx-status">20 minutes</span></li>
    <li data-session="two" data-tone="teal"><span class="tx-agenda__time">3:35<small>PM</small></span><div><p class="tx-agenda__what">Session two: Turning points</p><p class="tx-agenda__who">Four talks and a performance</p><div class="tx-faces" role="group" aria-label="Speakers in this session"><span><img src="stage/photo-4.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-5.webp" width="36" height="36" alt="[Describe the photograph]"></span></div></div><span class="tx-status">Up next</span></li>
    <li data-session="two" data-tone="teal" data-moved><span class="tx-agenda__time"><s><span class="tx-sr">Previously </span>4:10</s>4:30<small>PM</small></span><div><p class="tx-agenda__what">Performance</p><p class="tx-agenda__who">Performer to be announced</p><p class="tx-agenda__note">This now begins 20 minutes later.</p></div><span class="tx-status">New time</span></li>
    <li data-session="two" data-tone="teal" data-cancelled><span class="tx-agenda__time">5:00<small>PM</small></span><div><p class="tx-agenda__what">Workshop</p><p class="tx-agenda__note">This will not take place. The sessions before it are not affected.</p></div><span class="tx-status">Cancelled</span></li>
  </ol>
</div>
<script>
TEDxStage.agendaFilter('#filter', '#list');
</script>
```
