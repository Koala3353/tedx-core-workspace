# Agenda

The agenda shows the programme as one list on `s1`. Times are set in Inter 600 with tabular figures and a small AM/PM under them. The session in progress sits on a lighter row with a larger title and a live "On stage" status, while finished sessions dim to `muted`.

**What you provide:** an ordered list of sessions, each with a time, a title, one line of detail and an optional status. Mark the current session with `data-now` and finished ones with `data-past`, computed from Manila time (UTC+8).

**Rules:** use 12-hour times ("2:00 PM"), never 24-hour, and mark one `data-now` at most. On phones, the status moves under the title.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

## Working markup

```html
<div class="tx-frame">
  <ol class="tx-agenda" aria-label="Programme">
    <li data-past><span class="tx-agenda__time">1:00<small>PM</small></span><div><p class="tx-agenda__what">Doors open</p><p class="tx-agenda__who">Registration at the Leong Hall lobby</p></div><span class="tx-status tx-status--line">Done</span></li>
    <li data-now><span class="tx-agenda__time">2:00<small>PM</small></span><div><p class="tx-agenda__what">Session one: Beginnings</p><p class="tx-agenda__who">Three talks, 18 minutes each</p><div class="tx-faces" role="group" aria-label="Speakers in this session"><span><img src="stage/photo-2.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-1.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-3.webp" width="36" height="36" alt="[Describe the photograph]"></span></div></div><span class="tx-status tx-status--live"><span class="tx-status__dot"></span>On stage</span></li>
    <li><span class="tx-agenda__time">3:15<small>PM</small></span><div><p class="tx-agenda__what">Break</p><p class="tx-agenda__who">Coffee in the lobby</p></div><span class="tx-status">20 minutes</span></li>
    <li><span class="tx-agenda__time">3:35<small>PM</small></span><div><p class="tx-agenda__what">Session two: Turning points</p><p class="tx-agenda__who">Four talks and a performance</p><div class="tx-faces" role="group" aria-label="Speakers in this session"><span><img src="stage/photo-4.webp" width="36" height="36" alt="[Describe the photograph]"></span><span><img src="stage/photo-5.webp" width="36" height="36" alt="[Describe the photograph]"></span></div></div><span class="tx-status">Up next</span></li>
  </ol>
</div>
<script>

</script>
```
