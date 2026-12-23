import pathlib, textwrap
P = pathlib.Path(__file__).resolve().parent.parent / 'project' / 'components'
DARK='/_blob/abc10a5df8b03ed8197d6ffad0e1e175'; LIGHT='/_blob/8f463a03ca04e691ae53379b7fe9a8f3'
LOGO = f'<span class="tx-logo" style="width:{{w}}"><img class="tx-logo__dark" src="{DARK}" width="2087" height="322" alt="TEDxAteneodeManilaU, x = independently organized TED event"><img class="tx-logo__light" src="{LIGHT}" width="2087" height="322" alt="" aria-hidden="true"></span>'
def logo(w): return LOGO.replace('{w}', w)
REPLAY = '<button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Replay</button>'
C = {}
def comp(name, group, height, subtitle, body, script, readme):
    C[name] = (group, height, subtitle, body, script, readme)

comp('Logo', 'Brand', 260, 'The official lockup, both inks, and the licence line',
f'''<div class="tx-frame">
  <div class="tx-row" style="gap:24px;align-items:stretch">
    <div class="tx-card" style="flex:1 1 260px;display:grid;gap:12px;place-content:center">{logo('min(100%,340px)')}<p class="tx-cap">On the house: follows the theme</p></div>
    <div class="tx-stage" style="flex:1 1 260px;border-radius:var(--r-lg);padding:24px;display:grid;gap:12px;place-content:center">{logo('min(100%,340px)')}<p class="tx-cap">On the stage: always the white name</p></div>
  </div>
  <p class="tx-license">This independent TEDx event is operated under license from TED.</p>
</div>''', '', '''# Logo

The official TEDxAteneodeManilaU lockup: "TEDx" in TED red attached to the event name at the same height, with the superscript x. It is supplied artwork (2087 by 322 PNG, transparent); never redraw it, retype it, recolour it, or set it in a font.

**What you provide:** nothing but a width. Use the dark-ink file (`tedx-logo-on-dark.png`, white name) on `app-bg` dark and on any `tx-stage`; use the light-ink file (`tedx-logo-on-light.png`, near-black name) on light grounds. The `.tx-logo` wrapper swaps them by `data-theme` and forces the white one inside `.tx-stage`.

**Rules**
- Alt text is always `TEDxAteneodeManilaU, x = independently organized TED event`. The second image is `aria-hidden`.
- Minimum width 176px on phones, 212px in a header. Clear space on every side equals the height of the x.
- Never place it on red, on a photo without a scrim, or inside a pill. Never animate the letters apart; the only sanctioned motion is the Title sequence and the x reveal.
- Every page that shows the logo also carries the licence line, word for word: "This independent TEDx event is operated under license from TED." Set it in `caption` and `muted`.
''')

comp('TitleSequence', 'Brand', 340, 'The signature opener: shutter, light strike, logo focus and wipe',
f'''<div style="display:grid;gap:12px;padding:16px">
  <div class="tx-row"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-mode="full">Full (1.7s)</button><button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" data-mode="short">Short (0.8s)</button></div>
  <div id="boot" style="height:240px;border-radius:var(--r-xl);overflow:hidden"></div>
</div>''', '''var S = window.TEDxStage, host = document.getElementById('boot');
function run(mode) { host.className = ''; S.boot(host, { mode: mode }); }
run('full');
document.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { run(b.dataset.mode); }; });''',
'''# TitleSequence

The opener the portal plays while it loads, and the one the public site should play on the first visit to the home page. It reads as a stage at curtain-up: letterbox bars part like a shutter, a spotlight strikes from above with one flicker, a warm floor pool grows, the logo comes into focus from a blur while a soft mask wipes it on left to right, then a red bloom breathes behind the x and a glint crosses the logo every 4.8 seconds.

**What you provide:** a container with a height (it fills it) and optionally `mode`. Call `TEDxStage.boot(el, { mode: 'full' | 'short' })`.

**Beats (full):** bars 1000ms `ease-shutter` from 250ms; beam strike 1100ms from 400ms; pool 1200ms from 550ms; logo focus 1000ms + wipe 950ms from 550ms; bloom 900ms from 770ms; then breathe (5.2s), push (9s, scale 1.03) and glint (4.8s) loop.

**When**
- `full` on the first visit only. Store a flag (`localStorage['tedx-intro-seen']`) and play `short` after that: bars skipped, a 520ms focus.
- Never on every route change; never block content longer than 1.7s. Fade the whole stage out over 420ms (`cubic-bezier(0.4,0,0.2,1)`) while the mark scales to 1.06.
- Pause on `visibilitychange`; wait for the logo to decode before starting so it never plays on a blank image.

**Reduced motion:** a still frame fades up; only the beam breathes. No bars, wipe, push or glint.
''')

comp('XReveal', 'Brand', 300, 'The welcome x: two blades slide in along their strokes and lock',
f'''<div class="tx-stage" style="height:260px;margin:16px;border-radius:var(--r-xl);display:grid;place-items:center;gap:8px">
  <div id="x" style="--x-size:110px"></div>
  <div style="position:absolute;right:12px;bottom:12px">{REPLAY}</div>
</div>''', '''var S = window.TEDxStage, root = document.querySelector('.tx-stage');
S.stageLight(root, { haze: 6, pool: false });
var x = S.xReveal('#x', { delay: 300 });
document.querySelector('[data-replay]').onclick = function () { x.replay(); };''',
'''# XReveal

The x from the logo as a standalone motion mark, taken from the portal's welcome cinematic. Two red blades (`polygon 0,0 34,0 100,100 66,100` and its mirror) slide in along their own strokes from opposite corners, lock with a small overshoot (`ease-lock`), the mark pulses to 1.07 once, and a red glow flares and fades.

**What you provide:** an empty element; set its size with `--x-size` (default 120px). Call `TEDxStage.xReveal(el, { delay })`; it returns `{ replay }`.

**When:** a section break on the public site ("Speakers", "Tickets are open"), the moment a sign-up succeeds, a loading state longer than a second. Once per view. Never as decoration that loops.

**Do not** draw the x in other colours, rotate it, or use it as a bullet. It is always `logo-red` on a dark ground.

**Reduced motion:** the x fades in over 500ms, already locked.
''')

comp('StageLight', 'Brand', 560, 'One soft beam, haze, a pool of light and the red carpet. Five variations',
'''<div style="display:grid;gap:10px;padding:16px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="steady" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Steady: hero and sign-up ground</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="breathe" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Breathe: 7s, for long-lived pages</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="swing" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Swing with rig: searching (404)</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="dim" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Dim: a failing lamp (errors)</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px;grid-column:1/-1"><div class="tx-stage" data-v="follow" style="height:190px;border-radius:var(--r-lg);display:grid;place-items:center;cursor:crosshair"><p style="margin:0;font-family:var(--font-display);font-weight:700;color:var(--ink-2)">Move the pointer across</p></div><figcaption class="tx-cap">Follow: the beam tracks the pointer on a spring (new)</figcaption></figure>
</div>''', '''var S = window.TEDxStage;
document.querySelectorAll('[data-v]').forEach(function (el) {
  var v = el.dataset.v;
  S.stageLight(el, { haze: 6, breathe: v === 'breathe', swing: v === 'swing', rig: v === 'swing', dim: v === 'dim', pool: v !== 'dim', follow: v === 'follow' });
});''',
'''# StageLight

The house background of every big moment: a black stage, one warm tungsten beam from above, drifting haze motes, a pool of light on the floor and the red carpet glow at the foot. It is the visual idea behind the whole brand: a single speaker, lit, with the audience in the dark.

**What you provide:** a positioned container with the `tx-stage` class and a height. Call `TEDxStage.stageLight(el, { haze, swing, rig, dim, pool, breathe, follow })`. Content sits on top; the light is `z-index: -1` and `aria-hidden`.

**Variations**
- **Steady** (default): the public-site hero, sign-up and ticket pages.
- **Breathe**: the beam widens and brightens over 7s. For pages people sit on (a live-stream page, the countdown).
- **Swing + rig**: the lamp hangs from a rig and searches side to side over 6.5s; the pool follows. Only for "not found".
- **Dim**: the lamp flickers on a stepped curve and settles at 55%. Only for errors and offline.
- **Follow** (new): the beam, pool and carpet ease toward the pointer over 900ms. Use on one hero per site at most, laptops only.

**Rules**
- Always on `stage-black`, in both themes. Text on the stage uses `.tx-stage`'s own white ink.
- One stage light per viewport. Never under body copy longer than three lines.
- The light pauses itself when off screen.

**Reduced motion:** the beam and pool stand still and the haze is hidden.
''')

comp('Button', 'Actions', 300, 'Primary, secondary, quiet, inverse; press spring and the pending-to-done morph',
'''<div class="tx-frame">
  <div class="tx-row">
    <button class="tx-btn tx-btn--primary" type="button">Get your ticket</button>
    <button class="tx-btn tx-btn--secondary" type="button">See the programme</button>
    <button class="tx-btn tx-btn--quiet" type="button">Not now</button>
    <button class="tx-btn tx-btn--inverse" type="button">Watch the talks</button>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--primary tx-btn--lg" type="button" id="m1">Save my seat</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="m2">Try a failure</button>
    <button class="tx-btn tx-btn--primary tx-btn--sm" type="button">Small</button>
    <button class="tx-btn tx-btn--primary" type="button" disabled>Sold out</button>
  </div>
  <p class="tx-cap">Press and hold any button to feel the spring. Tap "Save my seat" for the morph.</p>
</div>''', '''var S = window.TEDxStage;
document.getElementById('m1').onclick = function () { S.morph(this, new Promise(function (r) { setTimeout(r, 1300); }), { doneLabel: 'Seat saved' }); };
document.getElementById('m2').onclick = function () { S.morph(this, new Promise(function (r, j) { setTimeout(j, 900); })).catch(function () {}); };''',
'''# Button

A pill with Inter 700 at 16px. The red primary is the one thing on the page you want people to do.

**What you provide:** a `<button>` or `<a>` with `tx-btn` plus one variant: `--primary`, `--secondary`, `--quiet`, `--inverse`. Sizes `--sm` (36px), default (48px, 44px on laptops is fine), `--lg` (56px, hero only). `--block` for full width on phones.

**Rules**
- **Exactly one red button per view.** A second action is `--secondary` or `--quiet`. On the stage, the secondary is `--inverse`.
- Label: sentence case, verb first, two to four words: "Get your ticket", "Save my seat", "See the programme". No "Click here", no "Submit", no exclamation marks.
- Press scales to 0.97 in 110ms and springs back on `spring-snappy`. Hover only changes colour (and only on a mouse).
- For anything that talks to a server use `TEDxStage.morph(button, promise, { doneLabel })`: the pill collapses to a circle with a spinner, then springs out green with a drawn tick and the done label, holds 1.4s and returns. A failure nudges it side to side (240ms) and leaves it as it was; show the error text beside it.
- Disabled is 42% opacity with no shadow. Prefer explaining why over disabling.
- Focus ring: 2px `focus`, 3px offset.
''')

comp('Tabs', 'Actions', 260, 'Segmented tabs with a sliding pill, and underline tabs',
'''<div class="tx-frame">
  <div class="tx-tabs" role="tablist" aria-label="Day" id="t1"><span class="tx-tabs__pill" aria-hidden="true"></span>
    <button class="tx-tabs__tab" role="tab" aria-selected="true">Morning</button><button class="tx-tabs__tab" role="tab" aria-selected="false">Afternoon</button><button class="tx-tabs__tab" role="tab" aria-selected="false">After party</button></div>
  <div class="tx-utabs" role="tablist" aria-label="Section" id="t2">
    <button class="tx-utabs__tab" role="tab" aria-selected="true" aria-controls="p1">Speakers</button><button class="tx-utabs__tab" role="tab" aria-selected="false" aria-controls="p2">Programme</button><button class="tx-utabs__tab" role="tab" aria-selected="false" aria-controls="p3">Venue</button></div>
  <div id="p1" role="tabpanel"><p style="margin:0;color:var(--ink-2)">Twelve speakers, one stage, one afternoon.</p></div>
  <div id="p2" role="tabpanel" hidden><p style="margin:0;color:var(--ink-2)">Doors open at 1 PM, and the first talk starts at 2.</p></div>
  <div id="p3" role="tabpanel" hidden><p style="margin:0;color:var(--ink-2)">Leong Hall, Ateneo de Manila University.</p></div>
</div>''', '''TEDxStage.tabs('#t1'); TEDxStage.tabs('#t2');''',
'''# Tabs

Two kinds. **Segmented** (`.tx-tabs`): a pill track on `fill-2` with a raised pill (`s4`, `e2`) that slides to the chosen tab on `spring-snappy`; use for two to four views of the same content (Morning / Afternoon). **Underline** (`.tx-utabs`): a 2px red rule that grows from the centre; use for page sections.

**What you provide:** buttons with `role="tab"`, `aria-selected`, and `aria-controls` pointing at `role="tabpanel"` elements. Call `TEDxStage.tabs(el)`; it wires clicks, Arrow, Home and End keys, panel visibility and the pill.

**Rules:** labels are one or two words. Never more than five tabs; past that, use a select. The pill is placed without animation on first paint so nothing slides on load. Panels enter with a 6px rise.
''')

comp('Card', 'Content', 300, 'Card, raised card and the hero card with its red corner light',
'''<div class="tx-frame" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
  <div class="tx-card"><h3>Doors open at 1 PM</h3><p>Registration is at the Leong Hall lobby. Bring your QR code.</p></div>
  <div class="tx-card tx-card--raised tx-card--lift" tabindex="0"><h3>Raised, lifts on hover</h3><p>Use for anything clickable, so it rises 3px as the pointer arrives.</p></div>
  <div class="tx-hero"><span class="tx-status tx-status--live"><span class="tx-status__dot"></span>Registration open</span><h3 style="margin-top:12px">17 April 2027</h3><p>One afternoon of ideas worth spreading.</p></div>
</div>''', '', '''# Card

Surfaces that group one idea. `.tx-card` (s1, `r-lg` 22px, `e1`), `.tx-card--raised` (s2, `e2`), add `.tx-card--lift` when the whole card is a link: it rises 3px on `spring-soft`. `.tx-hero` (s2, `r-xl` 28px, `e3`) carries a soft red light in its top-right corner and is used once per page for the most important card.

**What you provide:** content; a heading (`h3`, Inter 700 19px) then one or two lines in `ink-2`. Padding is fluid, 16 to 24px.

**Rules:** no coloured left borders, no icons in circles above the title, no nested cards. Depth comes from a lighter surface and the 1px top highlight in the shadow, never from borders.
''')

comp('SpeakerCard', 'Content', 440, 'Portrait in the dark; the light finds them on hover',
'''<div class="tx-frame" style="grid-template-columns:repeat(auto-fit,minmax(148px,1fr))">
  <a class="tx-speaker" href="#" data-tx-reveal="rise" style="--i:0"><div class="tx-speaker__photo"><svg viewBox="0 0 160 200" aria-hidden="true"><rect width="160" height="200" fill="#2a2a2f"/><circle cx="80" cy="78" r="34" fill="#6d6d70"/><path d="M18 200c4-46 30-72 62-72s58 26 62 72z" fill="#55555a"/></svg></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker name</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">Talk title goes here</p></div></a>
  <a class="tx-speaker" href="#" data-tx-reveal="rise" style="--i:1"><div class="tx-speaker__photo"><svg viewBox="0 0 160 200" aria-hidden="true"><rect width="160" height="200" fill="#26262a"/><circle cx="84" cy="80" r="32" fill="#7a7a7d"/><path d="M22 200c6-44 30-70 62-70s56 26 60 70z" fill="#4c4c50"/></svg></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker name</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">Talk title goes here</p></div></a>
  <a class="tx-speaker" href="#" data-tx-reveal="rise" style="--i:2"><div class="tx-speaker__photo"><svg viewBox="0 0 160 200" aria-hidden="true"><rect width="160" height="200" fill="#2c2c30"/><circle cx="78" cy="76" r="35" fill="#68686b"/><path d="M14 200c6-48 32-74 64-74s58 26 64 74z" fill="#58585c"/></svg></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker name</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">Talk title goes here</p></div></a>
</div>''', '''TEDxStage.reveal(document.body);''',
'''# SpeakerCard

*Intentional addition for the public site.* A 4:5 portrait card. At rest the photo is black and white and slightly dark, as if the speaker is waiting in the wings; on hover or focus a narrow spotlight cone falls on them, the photo warms to colour, scales to 1.06 over 900ms (`ease-stage`), the card lifts 4px, and the talk title rises in red. On touch screens the talk title is always shown.

**What you provide:** the photo (a real portrait, cropped head and shoulders, at least 800px tall, no cutouts), name, role and organisation, and the talk title. The whole card is one link to the speaker's page.

**Rules:** the name is Inter 800 19px white on a bottom gradient; keep it to the person's name as they write it. Never use stock photos or AI faces. Grid: `repeat(auto-fit, minmax(148px, 1fr))`, gap 16 to 24px. Enter with `data-tx-reveal="rise"` and a `--i` stagger.

**Reduced motion:** no scale or lift; the colour change still happens.
''')

comp('Agenda', 'Content', 400, 'The programme as a list; the session on stage now is lit',
'''<div class="tx-frame">
  <ol class="tx-agenda" aria-label="Programme">
    <li data-past><span class="tx-agenda__time">1:00<small>PM</small></span><div><p class="tx-agenda__what">Doors open</p><p class="tx-agenda__who">Registration at the Leong Hall lobby</p></div><span class="tx-status tx-status--line">Done</span></li>
    <li data-now><span class="tx-agenda__time">2:00<small>PM</small></span><div><p class="tx-agenda__what">Session one: Beginnings</p><p class="tx-agenda__who">Three talks, 18 minutes each</p></div><span class="tx-status tx-status--live"><span class="tx-status__dot"></span>On stage</span></li>
    <li><span class="tx-agenda__time">3:15<small>PM</small></span><div><p class="tx-agenda__what">Break</p><p class="tx-agenda__who">Coffee and partner booths</p></div><span class="tx-status">20 min</span></li>
    <li><span class="tx-agenda__time">3:35<small>PM</small></span><div><p class="tx-agenda__what">Session two: Turning points</p><p class="tx-agenda__who">Four talks and a performance</p></div><span class="tx-status">Up next</span></li>
  </ol>
</div>''', '',
'''# Agenda

*Intentional addition for the public site.* The programme as one list on `s1`. Times are Inter 700 with tabular figures and a small AM/PM under them; the session in progress gets a red-tinted row and a red bar that grows down its left edge, plus a live "On stage" status. Finished sessions dim to `muted`.

**What you provide:** an ordered list of sessions (time, title, one line of detail, optional status). Mark the current one with `data-now` and finished ones with `data-past`, computed from Manila time (UTC+8).

**Rules:** use 12-hour times ("2:00 PM"), never 24-hour. One `data-now` at most. On phones the status moves under the title.
''')

comp('Accordion', 'Content', 380, 'FAQ disclosure; plain and numbered',
'''<div class="tx-frame">
  <div class="tx-acc" id="a1">
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="true"><span class="tx-acc__q">Who can attend?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>Anyone with a ticket. Students and guests from outside the university are welcome, and seats are limited to 100.</div></div></div></div>
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="false"><span class="tx-acc__q">Will the talks be recorded?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>Yes. Every talk goes up on the TEDx YouTube channel a few weeks after the event.</div></div></div></div>
  </div>
  <div class="tx-acc tx-acc--numbered" id="a2">
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="false"><span class="tx-acc__q">How do I get there?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>Take the LRT-2 to Katipunan, then walk ten minutes to Gate 3.</div></div></div></div>
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="false"><span class="tx-acc__q">Can I get a refund?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>Until 10 April, yes. After that, you can pass your ticket to a friend instead.</div></div></div></div>
  </div>
</div>''', '''TEDxStage.accordion('#a1'); TEDxStage.accordion('#a2', { single: true });''',
'''# Accordion

FAQ and other "more detail if you want it" content. The body opens by animating `grid-template-rows` from 0fr to 1fr on `spring-soft`; the text fades and rises 4px after a 60ms delay; the chevron turns 180 degrees on `spring-snappy`. The **numbered** variant puts a tabular 01, 02, 03 in the gutter that turns red when open.

**What you provide:** `.tx-acc__item` blocks, each a `<button class="tx-acc__btn" aria-expanded>` followed by `.tx-acc__body > .tx-acc__inner > div`. Call `TEDxStage.accordion(el, { single })`; closed bodies are made `inert`.

**Rules:** questions are written the way people ask them ("Can I get a refund?"). Answers are one to three sentences and lead with the answer. Rows are at least 56px tall.

**Reduced motion:** opens instantly.
''')

comp('Countdown', 'Content', 380, 'Chip, hero number and the rolling-digit countdown',
'''<div class="tx-frame">
  <div class="tx-row"><span class="tx-chip"><span class="tx-chip__dot"></span><span id="chip">117 days to go</span></span></div>
  <div class="tx-count" style="max-width:20rem"><span class="tx-count__n" id="hero">117</span><span class="tx-count__cap">days until 17 April 2027</span></div>
  <div class="tx-stage" style="border-radius:var(--r-xl);padding:24px;display:grid;gap:8px" id="cd">
    <div class="tx-roll" role="timer" aria-label="Time until the event">
      <div class="tx-roll__unit"><span class="tx-roll__num tx-roll__num--big" data-d></span><span class="tx-roll__lab">days</span></div>
      <div class="tx-roll__unit"><span class="tx-roll__num tx-roll__num--sm" data-h></span><span class="tx-roll__lab">hours</span></div>
      <div class="tx-roll__unit"><span class="tx-roll__num tx-roll__num--sm" data-m></span><span class="tx-roll__lab">min</span></div>
      <div class="tx-roll__unit"><span class="tx-roll__num tx-roll__num--sm" data-s></span><span class="tx-roll__lab">sec</span></div>
    </div>
    <span class="tx-roll__lab">until doors open, 1 PM Manila time</span>
  </div>
</div>''', '''var S = window.TEDxStage, end = new Date('2027-04-17T13:00:00+08:00'), d = Math.max(0, Math.ceil((end - Date.now()) / 864e5));
document.getElementById('chip').textContent = d === 0 ? 'Event day' : d + (d === 1 ? ' day' : ' days') + ' to go';
document.getElementById('hero').textContent = d;
S.stageLight('#cd', { haze: 4, breathe: true });
S.countdown('#cd', '2027-04-17T13:00:00+08:00');''',
'''# Countdown

Three sizes of the same promise. **Chip** (`.tx-chip`): a pill with a 6px red dot, "117 days to go", for headers. **Hero number** (`.tx-count`): Inter 800 up to 72px, tabular, over a 2px red rule. **Rolling** (`.tx-roll`): each digit is a 0 to 9 column that rolls to its value on `spring-snappy` (460ms); on load every digit starts at 0 and rolls up together, then the seconds tick.

**What you provide:** the target time (doors open: `2027-04-17T13:00:00+08:00`) and elements marked `data-d`, `data-h`, `data-m`, `data-s`. Call `TEDxStage.countdown(el, iso)`.

**Rules**
- Always count in Manila time, whatever the visitor's time zone.
- Write "1 day to go", "117 days to go" and "Event day". Never "0 days".
- The ticking version stops updating while the tab is hidden and has `role="timer"`; screen readers get the value, not every tick.

**Reduced motion:** digits change in place without rolling.
''')

comp('Status', 'Content', 160, 'Status pills: always an icon or dot plus a word',
'''<div class="tx-frame"><div class="tx-row">
  <span class="tx-status tx-status--live"><span class="tx-status__dot"></span>Registration open</span>
  <span class="tx-status tx-status--ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.6"/></svg>Confirmed</span>
  <span class="tx-status tx-status--warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>12 seats left</span>
  <span class="tx-status tx-status--info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>Livestream at 2 PM</span>
  <span class="tx-status">Sold out</span>
  <span class="tx-status tx-status--line">Past event</span>
</div></div>''', '',
'''# Status

A 26px pill in Inter 600 13px that states where something stands. Tones: `--live` (red tint with a pulsing dot: open now, on stage now), `--ok`, `--warn`, `--info`, neutral, and `--line` (outlined).

**What you provide:** one to three words and a 14px icon (stroke 2.2) or the dot.

**Rules:** colour never carries meaning alone: there is always a word, and success and warning also have distinct icons. Danger is never a red fill; red as a fill belongs to the primary button. The live dot pulses only while something really is live.
''')

comp('EmptyState', 'Content', 360, 'Line drawings on a little stage that draw themselves in',
f'''<div class="tx-frame">
  <div class="tx-empty">
    <svg class="tx-art" id="art" viewBox="0 0 200 140" aria-hidden="true">
      <defs><linearGradient id="cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".14"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient>
      <radialGradient id="carpet"><stop offset="0" stop-color="#eb0028" stop-opacity=".34"/><stop offset=".55" stop-color="#eb0028" stop-opacity=".12"/><stop offset="1" stop-color="#eb0028" stop-opacity="0"/></radialGradient>
      <filter id="blur"><feGaussianBlur stdDeviation="2.4"/></filter></defs>
      <path class="cone" d="M90 0h20l48 118H42Z" fill="url(#cone)" filter="url(#blur)"/>
      <ellipse class="carpet" cx="100" cy="118" rx="66" ry="11" fill="url(#carpet)"/>
      <path class="ln" pathLength="1" d="M100 112V66"/>
      <path class="ln" pathLength="1" d="M86 112h28"/>
      <path class="ln" pathLength="1" d="M92 44a8 8 0 0 1 16 0v14a8 8 0 0 1-16 0z"/>
      <path class="ln" pathLength="1" d="M86 54a14 14 0 0 0 28 0"/>
      <g class="pop"><path class="dsh" d="M126 40l8-6M128 52h10M126 64l8 6"/></g>
    </svg>
    <h3>No announcements yet</h3>
    <p>When the speakers are confirmed, they will show up here first.</p>
    {REPLAY}
  </div>
</div>''', '''var a = TEDxStage.drawArt('#art'); document.querySelector('[data-replay]').onclick = function () { a && a.replay(); };''',
'''# EmptyState

When there is nothing to show, show a small stage instead: a soft spotlight cone, a red carpet ellipse (the only red), and a single object drawn in 1.4px `ink-2` lines. The lines draw themselves in one after another (1s each, 120ms apart), the cone fades down, the carpet settles on `spring-settle`, and a burst pops in last.

**What you provide:** an SVG on `viewBox 0 0 200 140` using the classes `ln` (with `pathLength="1"`), `dsh`, `cone`, `carpet`, `pop`; a title (Inter 700 18px) that says what is missing; one sentence that says what happens next; at most one button. Call `TEDxStage.drawArt(svg)`.

**Scenes the portal already has:** clipboard (nothing assigned), check with burst (all done), paper plane (no requests), calendar dots (nothing that day), microphone on a stand (no announcements), magnifier (no matches), struck cloud (offline), one lit person and two dashed (no one matches), stanchions and rope (no access).

**Rules:** never two red buttons. Write the title as a plain fact and the body as what happens next, not as an apology.

**Reduced motion:** the drawing is shown complete.
''')

comp('Reveal', 'Motion', 520, 'Scroll entrances: rise, focus, wipe, curtain, spotlight and word-by-word',
f'''<div class="tx-frame">
  <div class="tx-row" style="justify-content:space-between"><p class="tx-cap">Each enters once when 15% is on screen.</p>{REPLAY}</div>
  <h2 class="tx-h" id="hl" style="font-size:clamp(28px,5vw,44px);line-height:1">Ideas worth spreading, from the people next to you</h2>
  <div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">
    <div class="tx-card" data-tx-reveal="rise" style="--i:0"><h3>Rise</h3><p>18px up, 800ms</p></div>
    <div class="tx-card" data-tx-reveal="focus" style="--i:1"><h3>Focus</h3><p>From a 10px blur</p></div>
    <div class="tx-card" data-tx-reveal="wipe" style="--i:2"><h3>Wipe</h3><p>Left to right</p></div>
    <div class="tx-card" data-tx-reveal="curtain" style="--i:3"><h3>Curtain</h3><p>Top down</p></div>
    <div class="tx-card" data-tx-reveal="spot" style="--i:4"><h3>Spotlight</h3><p>Lights come up</p></div>
  </div>
</div>''', '''var S = window.TEDxStage; S.words('#hl'); S.reveal(document.body);
document.querySelector('[data-replay]').onclick = function () { document.querySelectorAll('.is-in').forEach(function (e) { e.classList.remove('is-in'); }); setTimeout(function () { S.reveal(document.body); }, 80); };''',
'''# Reveal

How things arrive as the visitor scrolls. All use `ease-stage` (`cubic-bezier(0.16, 1, 0.3, 1)`), 700 to 900ms, staggered 75ms by `--i`.

| Attribute | What it does | Use for |
|---|---|---|
| `data-tx-reveal="rise"` | fades in and rises 18px | cards, list items (the default) |
| `data-tx-reveal="focus"` | sharpens from a 10px blur and 1.04 scale | photos, the logo, big numbers |
| `data-tx-reveal="wipe"` | uncovers left to right | headlines on the stage, quotes |
| `data-tx-reveal="curtain"` | uncovers top down while rising | section openers |
| `data-tx-reveal="spot"` | the lights come up on it | the one thing a section is about |
| `TEDxStage.words(el)` | each word rises from behind a mask | one hero headline per page |

**What you provide:** the attribute (and `--i` for order), then one call to `TEDxStage.reveal(root)` after render. It uses one IntersectionObserver and unobserves after entry.

**Rules:** content above the fold must not wait for a reveal; put reveals on what is below it. Never reveal body paragraphs word by word. Nothing re-animates when scrolled back unless `{ once: false }` is passed, and that is only for the stage hero.

**Reduced motion:** everything fades in over 160ms with no movement.
''')

comp('Skeleton', 'Motion', 260, 'Loading rows with a spotlight that sweeps across them',
'''<div class="tx-frame"><div class="tx-skel" role="status" aria-label="Loading speakers">
  <div class="tx-skel__row"><span class="tx-skel__av"></span><span class="tx-skel__lines"><i></i><i></i></span></div>
  <div class="tx-skel__row"><span class="tx-skel__av"></span><span class="tx-skel__lines"><i style="width:80%"></i><i></i></span></div>
  <div class="tx-skel__row"><span class="tx-skel__av"></span><span class="tx-skel__lines"><i style="width:65%"></i><i></i></span></div>
</div></div>''', '',
'''# Skeleton

Placeholder rows in the shape of what is coming, with a soft spotlight that sweeps across them every 1.7s instead of a flat shimmer.

**What you provide:** the number of rows and their rough shape (avatar, title, meta). Give the container `role="status"` and an `aria-label` that says what is loading.

**Rules:** wait 300ms before showing a skeleton and keep it at least 500ms once shown, so fast loads never flash. Match the real layout's heights so nothing jumps when content lands.

**Reduced motion:** the sweep is hidden; the shapes stay.
''')

comp('SignUpForm', 'Forms', 640, 'Fields, amber errors, a nudge, a popping checkbox and the submit morph',
'''<div class="tx-frame" style="max-width:440px">
  <form id="f" novalidate style="display:grid;gap:14px">
    <div class="tx-field"><label for="n">Full name</label><input class="tx-input" id="n" autocomplete="name" placeholder="Juan dela Cruz"></div>
    <div class="tx-field"><label for="e">Email address</label><input class="tx-input" id="e" type="email" autocomplete="email" placeholder="you@example.com" aria-describedby="eh"><p class="tx-hint" id="eh">Your ticket and QR code go here.</p></div>
    <div class="tx-field"><label for="s">How did you hear about us?</label><select class="tx-input" id="s"><option>Instagram</option><option>A friend</option><option>Your org or class</option><option>Somewhere else</option></select></div>
    <label class="tx-check"><input type="checkbox" id="c"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>I agree to the event privacy notice and to being photographed in the audience.</span></label>
    <div class="tx-row" style="justify-content:space-between"><span class="tx-label" style="font-weight:600">Remind me the day before</span><button class="tx-switch" type="button" role="switch" aria-checked="true" aria-label="Remind me the day before"></button></div>
    <button class="tx-btn tx-btn--primary tx-btn--block" type="submit" id="go">Save my seat</button>
  </form>
</div>''', '''var S = window.TEDxStage, f = document.getElementById('f');
document.querySelector('.tx-switch').onclick = function () { this.setAttribute('aria-checked', this.getAttribute('aria-checked') !== 'true'); };
function err(input, msg) {
  var id = input.id + '-err', old = document.getElementById(id); if (old) old.remove();
  if (!msg) { input.removeAttribute('aria-invalid'); return false; }
  var p = document.createElement('p'); p.className = 'tx-err'; p.id = id;
  p.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.3v.2"/></svg><span></span>';
  p.querySelector('span').textContent = msg; input.closest('.tx-field').appendChild(p);
  input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', id); S.nudge(input); return true;
}
f.onsubmit = function (ev) {
  ev.preventDefault();
  var n = document.getElementById('n'), e = document.getElementById('e');
  var bad = err(n, n.value.trim() ? '' : 'Please add your name, so we can print it on your ticket.');
  bad = err(e, /.+@.+\\..+/.test(e.value) ? '' : 'That email looks incomplete. Check for a missing @ or dot.') || bad;
  if (bad) { (n.getAttribute('aria-invalid') ? n : e).focus(); return; }
  var b = document.getElementById('go');
  S.morph(b, new Promise(function (r) { setTimeout(r, 1200); }), { doneLabel: 'Seat saved' }).then(function () {});
  setTimeout(function () { S.celebrate(b, { count: 56 }); }, 1250);
};''',
'''# SignUpForm

The sign-up and ticket form for the public site, built from the portal's controls. Fields are 48px tall on `s1` with a `line-strong` border; focus turns the border to `ink` with a 1px ring (no red). Errors are **amber** (`warn`), never red, appear under the field with an icon, are linked by `aria-describedby`, and the field nudges 4px side to side once. The checkbox fills green on `spring-pop` and draws its tick; the switch knob stretches while pressed and lands on `spring-settle`. Submit uses the button morph, and success ends with confetti.

**What you provide:** the fields you need (keep it to name, email and at most two more), real `autocomplete` values, the consent text, and the submit handler as a promise.

**Rules**
- Label every field above it; placeholders are examples, not labels.
- Validate on submit, not while typing. Move focus to the first broken field. Write errors as what to do: "Please add your name, so we can print it on your ticket."
- Never ask for anything the event does not need. Consent is its own unticked checkbox.
- The submit label says what they get: "Save my seat", "Get my ticket", never "Submit".

**Reduced motion:** no nudge, no confetti, no morph spring; states still change.
''')

comp('Ticket', 'Forms', 260, 'The confirmation ticket that drops in after sign-up',
f'''<div class="tx-frame" style="max-width:460px">
  <div class="tx-ticket is-new" id="tk">
    <div class="tx-ticket__main"><span class="tx-cap">Your seat is saved</span><strong style="font-family:var(--font-display);font-size:20px;letter-spacing:-0.02em">Juan dela Cruz</strong><span style="color:var(--ink-2);font-size:14px">Saturday, 17 April 2027, 1:00 PM</span><span style="color:var(--muted);font-size:13px">Leong Hall, Ateneo de Manila University</span></div>
    <div class="tx-ticket__stub" aria-label="Seat B 14"><span><small>SEAT</small><b>B14</b></span></div>
  </div>
  {REPLAY}
</div>''', '''document.querySelector('[data-replay]').onclick = function () { var t = document.getElementById('tk'); t.classList.remove('is-new'); void t.offsetWidth; t.classList.add('is-new'); };''',
'''# Ticket

*Intentional addition for the public site.* The confirmation that appears once a sign-up succeeds: a raised card with two punched notches and a perforated red stub carrying the seat. It drops in from 24px below with a slight tilt that straightens over 900ms on `ease-stage`.

**What you provide:** the name, the date and time, the venue, and the seat or ticket code. If there is a QR code, put it on the main part, at least 160px, with a "Save to phone" action under the ticket.

**Rules:** the stub is the one red fill on this view, so the actions under it are secondary or quiet. Do not drop it in twice.

**Reduced motion:** it fades in.
''')

comp('Toast', 'Feedback', 200, 'Short confirmations that spring up from the bottom',
'''<div class="tx-frame"><div class="tx-row">
  <button class="tx-btn tx-btn--secondary" type="button" id="t1">Copy the event link</button>
  <button class="tx-btn tx-btn--quiet" type="button" id="t2">Add to calendar</button>
</div></div>''', '''var S = window.TEDxStage;
document.getElementById('t1').onclick = function () { S.toast('Link copied. Share it anywhere.'); };
document.getElementById('t2').onclick = function () { S.toast('Added to your calendar.', { action: 'Undo' }); };''',
'''# Toast

A dark pill-cornered bar (`toast-bg`, dark in both themes, `e4`) that springs up 14px from the bottom on `spring-snappy`, stays 4 seconds, and slips away. Bottom of the screen on phones, bottom right (400px) on laptops.

**What you provide:** one sentence that confirms what just happened, and optionally one action ("Undo", "View"). Call `TEDxStage.toast(message, { action, onAction })`.

**Rules:** only for confirmations. Errors that need a fix stay next to what caused them. No toasts on page load. One at a time is best; never more than three.
''')

for name, (group, height, subtitle, body, script, readme) in C.items():
    d = P / name; d.mkdir(parents=True, exist_ok=True)
    marker = f'<!-- @dsCard group="{group}" height={height} subtitle="{subtitle}" -->'
    html = f'{marker}\n<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{name}</title></head>\n<body>\n{body}\n<script>\n{script}\n</script>\n</body>\n</html>\n'
    (d / 'preview.html').write_text(html)
    (d / 'README.md').write_text(readme)
print(len(C), 'components')
