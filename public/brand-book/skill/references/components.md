# Components

Each entry: the guidelines, then working markup from its live preview.

## Accordion

The accordion holds FAQs and other content that people can open when they want more detail. The body opens by animating `grid-template-rows` from 0fr to 1fr on `spring-soft`. The text then fades and rises 4px after a 60ms delay, and the chevron turns 180 degrees on `spring-snappy`. The **numbered** variant puts a tabular 01, 02, 03 in the gutter, and each number turns red when its row is open.

**What you provide:** a set of `.tx-acc__item` blocks, each made of a `<button class="tx-acc__btn" aria-expanded>` followed by `.tx-acc__body > .tx-acc__inner > div`. Call `TEDxStage.accordion(el, { single })`, and it makes closed bodies `inert`.

**Rules:** write questions the way people ask them ("Are refunds available?"). Answers run one to three sentences and lead with the answer, and rows are at least 56px tall.

**Reduced motion:** the body opens instantly, with no movement.

```html
<div class="tx-frame">
  <div class="tx-acc" id="a1">
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="true"><span class="tx-acc__q">Who can attend?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>The event is open to all ticket holders, including students and guests from outside the university. Seating is limited to 100.</div></div></div></div>
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="false"><span class="tx-acc__q">Will the talks be recorded?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>All talks will be recorded and published on the TEDx YouTube channel several weeks after the event.</div></div></div></div>
  </div>
  <div class="tx-acc tx-acc--numbered" id="a2">
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="false"><span class="tx-acc__q">How do I reach the venue?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>Take the LRT-2 to Katipunan Station, and then walk approximately ten minutes to Gate 3.</div></div></div></div>
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="false"><span class="tx-acc__q">Are refunds available?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>Refunds are available until 10 April 2027. After that date, you may transfer your ticket to another person instead.</div></div></div></div>
  </div>
</div>
<script>
TEDxStage.accordion('#a1'); TEDxStage.accordion('#a2', { single: true });
</script>
```

## Agenda

The agenda shows the programme as one list on `s1`. Times are set in Inter 600 with tabular figures and a small AM/PM under them. The session in progress gets a red-tinted row, a red bar that grows down its left edge and a live "On stage" status, while finished sessions dim to `muted`.

**What you provide:** an ordered list of sessions, each with a time, a title, one line of detail and an optional status. Mark the current session with `data-now` and finished ones with `data-past`, computed from Manila time (UTC+8).

**Rules:** use 12-hour times ("2:00 PM"), never 24-hour, and mark one `data-now` at most. On phones, the status moves under the title.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

```html
<div class="tx-frame">
  <ol class="tx-agenda" aria-label="Programme">
    <li data-past><span class="tx-agenda__time">1:00<small>PM</small></span><div><p class="tx-agenda__what">Doors open</p><p class="tx-agenda__who">Registration at the Leong Hall lobby</p></div><span class="tx-status tx-status--line">Done</span></li>
    <li data-now><span class="tx-agenda__time">2:00<small>PM</small></span><div><p class="tx-agenda__what">Session one: Beginnings</p><p class="tx-agenda__who">Three talks, 18 minutes each</p></div><span class="tx-status tx-status--live"><span class="tx-status__dot"></span>On stage</span></li>
    <li><span class="tx-agenda__time">3:15<small>PM</small></span><div><p class="tx-agenda__what">Break</p><p class="tx-agenda__who">Coffee in the lobby</p></div><span class="tx-status">20 min</span></li>
    <li><span class="tx-agenda__time">3:35<small>PM</small></span><div><p class="tx-agenda__what">Session two: Turning points</p><p class="tx-agenda__who">Four talks and a performance</p></div><span class="tx-status">Up next</span></li>
  </ol>
</div>
<script>

</script>
```

## Button

The button has softly rounded 12px corners (`r-control`) and is set in Inter 600 at 16px, with no glow or coloured shadow. The red primary marks the one thing on the page you want people to do.

**What you provide:** a `<button>` or `<a>` with `tx-btn` plus one variant: `--primary`, `--secondary`, `--quiet` or `--inverse`. The sizes are `--sm` (36px), the default (48px, though 44px on laptops is fine) and `--lg` (56px, for the hero only), and `--block` makes it full width on phones.

**Rules**
- **Exactly one red button per view.** A second action is `--secondary` or `--quiet`, and on the stage the secondary is `--inverse`.
- Labels are in sentence case, start with a verb and run two to four words, such as "Register to attend", "Reserve a seat" or "View the programme". Never use "Click here", "Submit" or exclamation marks.
- A press scales to 0.97 in 110ms and springs back on `spring-snappy`. Hover only changes colour, and only on a mouse.
- For anything that talks to a server, use `TEDxStage.morph(button, promise, { doneLabel })`. The button collapses to a circle with a spinner, then springs out green with a drawn tick and the done label, holds 1.4s and returns. A failure nudges it side to side (240ms) and leaves it as it was, so put the error text beside it.
- A disabled button is 42% opacity with no shadow, though explaining why is better than disabling.
- The focus ring is 2px `focus` with a 3px offset.

```html
<div class="tx-frame">
  <div class="tx-row">
    <button class="tx-btn tx-btn--primary" type="button">Register to attend</button>
    <button class="tx-btn tx-btn--secondary" type="button">View the programme</button>
    <button class="tx-btn tx-btn--quiet" type="button">Not now</button>
    <button class="tx-btn tx-btn--inverse" type="button">Watch the talks</button>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--primary tx-btn--lg" type="button" id="m1">Reserve a seat</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="m2">Try a failure</button>
    <button class="tx-btn tx-btn--primary tx-btn--sm" type="button">Small</button>
    <button class="tx-btn tx-btn--primary" type="button" disabled>Sold out</button>
  </div>
  <p class="tx-cap">Press and hold any button to feel the spring. Tap "Reserve a seat" for the morph.</p>
</div>
<script>
var S = window.TEDxStage;
document.getElementById('m1').onclick = function () { S.morph(this, new Promise(function (r) { setTimeout(r, 1300); }), { doneLabel: 'Seat reserved' }); };
document.getElementById('m2').onclick = function () { S.morph(this, new Promise(function (r, j) { setTimeout(j, 900); })).catch(function () {}); };
</script>
```

## ButtonMotion

Seven small button animations that sit beside the standard button, each one giving a little feedback for a specific job.

The magnetic button drifts a few pixels toward a nearby pointer and springs home when the pointer leaves, and it carries a shine that sweeps across on hover. That pairing is meant for the one red button in a hero. Hold to confirm fills the button while you press and springs back if you let go early, which suits actions that are hard to undo. The copy button swaps its icon for a tick and its label for "Copied", then returns. "Save talk" fills its heart, scatters a small burst of red and white dots and rolls its count. The arrow button nudges its arrow forward on hover, and "Share" springs open into three icon buttons.

**What you provide:** a normal `.tx-btn` with one of these helpers. `TEDxStage.magnetic(btn, { strength, radius })` adds the pull, and `.tx-btn--shine` adds the sweep. `TEDxStage.hold(btn, { ms, onConfirm })` adds hold to confirm, and `TEDxStage.copyButton(btn, text)` expects a `.tx-swap` with two icons and a `.tx-swap-label` with two spans. `TEDxStage.burst(btn)` plays the dots, `.tx-btn--arrow` with a `.tx-btn__arrow` icon adds the nudge, and the share fan is a `.tx-share` with a button and a `.tx-share__menu`.

**Rules**
- Keep exactly one red button in a view. Every other button here is secondary, quiet or inverse.
- Use one effect per button, apart from the hero's magnet and shine, which belong together.
- Hold to confirm is for actions that are hard to undo, such as cancelling a ticket, and it still shows an Undo toast afterwards.
- The copy and save buttons announce their result to screen readers, so the change is never visual only.
- The share fan closes on Escape or a click outside, and focus returns to "Share".

**Reduced motion:** the magnet, shine and burst are off, the hold fill still shows progress, and the icons swap with a fade.

_Intentional addition: the portal has no magnetic, hold or share buttons, so we designed these for the public site._

```html
<div class="tx-frame">
  <div class="tx-hero" style="display:grid;gap:14px;justify-items:start;padding:28px 24px">
    <h3 class="tx-h" style="font-size:24px">Ideas that stay with you</h3>
    <p style="margin:0;max-width:44ch">The event takes place at Leong Hall on Saturday, 17 April 2027, and presents eight talks in one afternoon.</p>
    <button class="tx-btn tx-btn--primary tx-btn--lg tx-btn--shine" type="button" id="magnet">Register to attend</button>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="hold">Hold to cancel registration</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="copy">
      <span class="tx-swap" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6.5A2.5 2.5 0 0 0 13.5 4h-7A2.5 2.5 0 0 0 4 6.5v7A2.5 2.5 0 0 0 6.5 16H8"/></svg><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>
      <span class="tx-swap-label"><span>Copy event link</span><span aria-hidden="true">Copied</span></span>
    </button>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary tx-like" type="button" id="like" aria-pressed="false">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/></svg>
      <span>Save talk</span><span class="tx-like__n" id="like-n"></span>
    </button>
    <a class="tx-btn tx-btn--quiet tx-btn--arrow" href="#programme">View the programme <svg class="tx-btn__arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
  </div>
  <div class="tx-share" id="share">
    <button class="tx-btn tx-btn--inverse tx-share__btn" type="button" aria-expanded="false" aria-controls="share-menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>Share</button>
    <div class="tx-share__menu" id="share-menu" role="group" aria-label="Share options" hidden>
      <button class="tx-share__item" type="button" style="--i:0" aria-label="Copy link"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg></button>
      <button class="tx-share__item" type="button" style="--i:1" aria-label="Send by email"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="2.5"/><path d="M4 7l8 6 8-6"/></svg></button>
      <button class="tx-share__item" type="button" style="--i:2" aria-label="Send as a message"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5c0 4.1-3.6 7.5-8 7.5-1.2 0-2.3-.2-3.3-.6L4 19.5l1.2-3.6A7.2 7.2 0 0 1 4 11.5C4 7.4 7.6 4 12 4s8 3.4 8 7.5z"/></svg></button>
    </div>
  </div>
  <p class="tx-cap">Move the pointer near "Register to attend", and press and hold the cancel button for 1.5 seconds.</p>
</div>
<script>
var S = window.TEDxStage;
S.magnetic('#magnet');
var holdBtn = document.getElementById('hold'), holdLabel = holdBtn.firstChild;
var h = S.hold(holdBtn, { ms: 1500, onConfirm: function () {
  holdLabel.textContent = 'Registration cancelled';
  S.toast('Your registration is cancelled, and the seat has been released.', { action: 'Undo', onAction: function () { h.reset(); holdLabel.textContent = 'Hold to cancel registration'; } });
  setTimeout(function () { h.reset(); holdLabel.textContent = 'Hold to cancel registration'; }, 4200);
} });
S.copyButton('#copy', 'https://tedxateneodemanilau.com/2027');
var likes = 127, like = document.getElementById('like');
S.odometer('#like-n', likes);
like.onclick = function () {
  var on = like.getAttribute('aria-pressed') !== 'true';
  like.setAttribute('aria-pressed', on); likes += on ? 1 : -1; S.odometer('#like-n', likes);
  like.classList.remove('is-pop'); void like.offsetWidth;
  if (on) { like.classList.add('is-pop'); S.burst(like); }
};
var share = document.getElementById('share'), sb = share.querySelector('.tx-share__btn'), menu = document.getElementById('share-menu');
function setShare(open, focusBack) {
  sb.setAttribute('aria-expanded', open); menu.hidden = !open;
  if (open) menu.querySelector('button').focus(); else if (focusBack) sb.focus();
}
sb.onclick = function () { setShare(sb.getAttribute('aria-expanded') !== 'true'); };
share.addEventListener('keydown', function (e) {
  if (e.key === 'Escape' && !menu.hidden) { setShare(false, true); return; }
  var items = Array.prototype.slice.call(menu.querySelectorAll('button')), i = items.indexOf(document.activeElement);
  if (i < 0) return;
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); items[(i + (e.key === 'ArrowRight' ? 1 : -1) + items.length) % items.length].focus(); }
});
document.addEventListener('pointerdown', function (e) { if (!share.contains(e.target) && !menu.hidden) setShare(false); });
menu.addEventListener('click', function (e) { var b = e.target.closest('button'); if (!b) return; setShare(false, true); S.toast(b.getAttribute('aria-label') === 'Copy link' ? 'The event link has been copied.' : 'A draft message has been opened.'); });
</script>
```

## Card

Cards are surfaces that each group one idea. `.tx-card` uses s1, `r-lg` 14px and `e1`, while `.tx-card--raised` uses s2 and `e2`. Add `.tx-card--lift` when the whole card is a link, and it rises 3px on `spring-soft`. `.tx-hero` (s2, `r-xl` 18px, `e3`) carries a soft red light in its top-right corner, and it is used once per page for the most important card.

**What you provide:** the content, which is a heading (`h3`, Inter 700 19px) followed by one or two lines in `ink-2`. Padding is fluid, from 16 to 24px.

**Rules:** use no coloured left borders, no icons in circles above the title and no nested cards. Depth comes from a lighter surface and the 1px top highlight in the shadow, never from borders.

```html
<div class="tx-frame" style="grid-template-columns:repeat(auto-fit,minmax(220px,1fr))">
  <div class="tx-card"><h3>Doors open at 1:00 PM</h3><p>Registration takes place in the Leong Hall lobby, where your QR code will be scanned.</p></div>
  <div class="tx-card tx-card--raised tx-card--lift" tabindex="0"><h3>Raised card</h3><p>Use this card for linked content, because it rises 3px under the pointer.</p></div>
  <div class="tx-hero"><span class="tx-status tx-status--live"><span class="tx-status__dot"></span>Registration open</span><h3 style="margin-top:12px">17 April 2027</h3><p>An afternoon programme of eight talks at Leong Hall.</p></div>
</div>
<script>

</script>
```

## Choices

Checkbox rows, selectable radio cards, a segmented control and a switch row for the choices people make while signing up.

Every group sits in a `fieldset` with a `legend`, so a screen reader hears the question before the options. Checking a box draws the tick and softly highlights the whole row. A radio card takes an `inverse` ring when chosen, and its check pops in on `spring-pop`. The segmented control is a pair of real radios with a marker that slides on `spring-snappy`, and the switch row reuses `.tx-switch`. Because the cards and segments are native radios, the arrow keys move between them with no extra script.

**What you provide:** a `fieldset.tx-fs` with a `legend`, then `.tx-checks` holding `.tx-check` labels, `.tx-rcards` holding `label.tx-rcard` with a radio inside, or a `.tx-seg` of labelled radios. Call `TEDxStage.segmented(el)` for the sliding marker. A switch row is a `.tx-switchrow` with a text block and a `.tx-switch` that you toggle with `aria-checked`.

**Rules**
- Chosen states use `inverse` or `ok`, never a red fill, because the one red thing on the form is the submit button.
- The legend asks the question in sentence case, and each option is a short label with one line of detail under it.
- Use radio cards for two to four options that need a price or a sentence each, and a segmented control for two or three short words.
- Never preselect a choice that costs money or shares data. The switch for emails starts off.
- Keep each row and card at least 48px tall, so they are easy to tap.

**Reduced motion:** the tick and ring still appear, but the pop and slide are instant.

_Intentional addition: the portal has no radio cards or segmented radios, so we designed these for the public site._

```html
<div class="tx-frame" style="max-width:560px;gap:28px">
  <fieldset class="tx-fs">
    <legend>Talks of interest</legend>
    <p class="tx-hint">You may select more than one, and a priority seat will be held for one of them.</p>
    <div class="tx-checks">
      <label class="tx-check"><input type="checkbox" name="talks" value="Designing a city for walking" checked><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Designing a city for walking<span class="tx-check__sub">Talk 1, 2:00 PM</span></span></label>
      <label class="tx-check"><input type="checkbox" name="talks" value="What a seed bank remembers"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>What a seed bank remembers<span class="tx-check__sub">Talk 3, 3:10 PM</span></span></label>
      <label class="tx-check"><input type="checkbox" name="talks" value="Learning to listen in Filipino Sign Language"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Learning to listen in Filipino Sign Language<span class="tx-check__sub">Talk 5, 4:20 PM</span></span></label>
    </div>
  </fieldset>
  <fieldset class="tx-fs">
    <legend>Ticket type</legend>
    <div class="tx-rcards">
      <label class="tx-rcard"><input type="radio" name="ticket" value="Student" checked><span class="tx-rcard__t">Student</span><span class="tx-rcard__p">Free</span><span class="tx-rcard__d">A valid Ateneo ID is required on entry.</span><span class="tx-rcard__tick" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span></label>
      <label class="tx-rcard"><input type="radio" name="ticket" value="Staff"><span class="tx-rcard__t">Staff</span><span class="tx-rcard__p">Free</span><span class="tx-rcard__d">For faculty and staff of the university.</span><span class="tx-rcard__tick" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span></label>
      <label class="tx-rcard"><input type="radio" name="ticket" value="Guest"><span class="tx-rcard__t">Guest</span><span class="tx-rcard__p">PHP 350</span><span class="tx-rcard__d">For guests from outside the university.</span><span class="tx-rcard__tick" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span></label>
    </div>
  </fieldset>
  <fieldset class="tx-fs">
    <legend>Mode of attendance</legend>
    <div class="tx-seg" id="seg">
      <label><input type="radio" name="mode" value="hall" checked>In person</label>
      <label><input type="radio" name="mode" value="online">Watch online</label>
    </div>
    <p class="tx-hint" id="mode-hint">You will attend at Leong Hall, where doors open at 1:00 PM.</p>
  </fieldset>
  <div class="tx-switchrow">
    <div><span class="tx-switchrow__t" id="sw-l">Notify me when the programme is published</span><p class="tx-hint" id="sw-h">You will receive one email, and your address will not be used for any other purpose.</p></div>
    <button class="tx-switch" type="button" role="switch" aria-checked="false" aria-labelledby="sw-l" aria-describedby="sw-h"></button>
  </div>
</div>
<script>
var S = window.TEDxStage;
S.segmented('#seg');
document.getElementById('seg').addEventListener('change', function (e) {
  document.getElementById('mode-hint').textContent = e.target.value === 'hall' ? 'You will attend at Leong Hall, where doors open at 1:00 PM.' : 'The livestream link will be sent by email on the morning of 17 April.';
});
var sw = document.querySelector('.tx-switch');
sw.onclick = function () { sw.setAttribute('aria-checked', sw.getAttribute('aria-checked') !== 'true'); };
</script>
```

## Confirmation email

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

```html
<div class="tx-frame" style="display:grid;gap:16px">
  <div class="tx-row" style="justify-content:center">
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-w="680">Laptop width</button>
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-w="390">Phone width</button>
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="again">Replay the light</button>
  </div>
  <div class="mail" id="mail" style="max-width:680px">
    <div class="mail__head"><b>Your seat at TEDxAteneodeManilaU is reserved</b>TEDxAteneodeManilaU to Juan dela Cruz</div>
    <iframe id="m" title="Confirmation email" src="../assets/email/registration-confirmed.sample.html" style="height:1400px"></iframe>
  </div>
</div>
<script>
var m = document.getElementById('m');
function fit() { try { m.style.height = m.contentDocument.querySelector('table').offsetHeight + 'px'; } catch (e) { /* not ready */ } }
m.onload = function () { fit(); setTimeout(fit, 400); };
window.addEventListener('resize', fit);
Array.prototype.forEach.call(document.querySelectorAll('[data-w]'), function (b) { b.onclick = function () { document.getElementById('mail').style.maxWidth = b.dataset.w + 'px'; setTimeout(fit, 450); }; });
document.getElementById('again').onclick = function () { var i = m.contentDocument.querySelector('img[src^="light-strike"]'); i.src = 'light-strike.gif?' + Date.now(); };
</script>
```

## Countdown

The countdown comes in three sizes that all state the same fact. The **chip** (`.tx-chip`) is a small label with a 6px red dot that reads "117 days to go", for headers. The **hero number** (`.tx-count`) is Inter 700 up to 72px, tabular, over a 2px red rule. In the **rolling** version (`.tx-roll`), each digit is a 0 to 9 column that rolls to its value on `spring-snappy` (460ms). On load, every digit starts at 0 and they all roll up together, and then the seconds tick.

**What you provide:** the target time, which is doors open (`2027-04-17T13:00:00+08:00`), and elements marked `data-d`, `data-h`, `data-m` and `data-s`. Then call `TEDxStage.countdown(el, iso)`.

**Rules**
- Always count in Manila time, whatever the visitor's time zone.
- Write "1 day to go", "117 days to go" and "Event day", but never "0 days".
- The ticking version stops updating while the tab is hidden and has `role="timer"`, so screen readers get the value rather than every tick.

**Reduced motion:** the digits change in place without rolling.

```html
<div class="tx-frame">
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
</div>
<script>
var S = window.TEDxStage, end = new Date('2027-04-17T13:00:00+08:00'), d = Math.max(0, Math.ceil((end - Date.now()) / 864e5));
document.getElementById('chip').textContent = d === 0 ? 'Event day' : d + (d === 1 ? ' day' : ' days') + ' to go';
document.getElementById('hero').textContent = d;
S.stageLight('#cd', { haze: 4, breathe: true });
S.countdown('#cd', '2027-04-17T13:00:00+08:00');
</script>
```

## DatePicker

The date picker lets someone choose one day from a calendar, either in a popover under a field or inline on the page.

The field looks like a text input with a calendar icon, and it opens a calendar card that rises 6px out of the field, scales up from 0.96 and comes into focus. On phones under 480px wide, the same calendar slides up as a bottom sheet over a dimmed page. The month title is set in Inter, the week starts on Sunday, and today carries a small dot under its number. Days from the next and previous months are muted, while days you cannot pick are crossed out with a thin slash. The chosen day fills with an `inverse` circle that springs in on `spring-pop`, and hovering a day shows a soft `fill-2` circle first. Changing the month slides the grid 12px in the direction you are going, with a short fade.

**What you provide:** a label element with an id, an empty `div` that points to it with `aria-labelledby`, and a call to `TEDxStage.datePicker(div, { min, max, value, month, onChange, inline, note })`. Dates are `YYYY-MM-DD` strings or `Date` objects, and `onChange(date, label)` receives a label such as "Saturday, 17 April 2027".

**Rules**
- Write the chosen date in full, as "Saturday, 17 April 2027", so nobody has to count weekdays.
- When you set `min` or `max`, say why in a sentence near the calendar with `note`, because crossed-out days with no reason feel like a bug.
- Keep selected days in `inverse`, not red, so the page's one red action stays the main thing to press.
- The grid is a real `role="grid"`: arrow keys move by day and week, Home and End go to the start and end of the week, PageUp and PageDown change the month (add Shift for a year), Enter picks, and Escape closes and returns focus to the field.

**Reduced motion:** the popover and the sheet fade in place, the month changes with a fade only, and the selected circle appears without the spring.

_Intentional addition: the portal has no date picker, so we designed this for the public site._

```html
<div class="tx-frame">
  <div class="demo">
    <div class="col">
      <div class="tx-field">
        <span class="tx-label" id="l1">Available date</span>
        <div id="dp1" aria-labelledby="l1"></div>
        <p class="tx-hint">You will be assigned to a team that requires support on that day.</p>
      </div>
      <div class="tx-field">
        <span class="tx-label" id="l2">Refund request date</span>
        <div id="dp2" aria-labelledby="l2"></div>
        <p class="tx-hint">If you are unable to attend, you may request a refund until 10 April 2027.</p>
      </div>
    </div>
    <div class="tx-field">
      <span class="tx-label" id="l3">Rehearsal day in Leong Hall</span>
      <div id="dp3" aria-labelledby="l3"></div>
    </div>
  </div>
</div>
<script>
var S = window.TEDxStage;
S.datePicker('#dp1', { onChange: function (d, label) { S.toast('You can help on ' + label + '.'); } });
S.datePicker('#dp2', {
  max: '2027-04-10', month: '2027-04-01', min: new Date(),
  note: 'Days after 10 April are crossed out, because refunds close a week before the event.'
});
S.datePicker('#dp3', { inline: true, value: '2027-04-16', month: '2027-04-01', min: new Date() });
</script>
```

## DateRangePicker

The date range picker lets someone choose a first and a last day, and it shows the nights in between as one continuous band.

The first click sets the start, and from then on the band follows your pointer or your arrow keys, so you can see the range before you commit to it. The second click sets the end. Both ends are filled `inverse` circles that spring in, and the days between sit on a `fill-2` strip whose ends round off at the edges of each week. On laptops the popover shows two months side by side, while on phones it shows one month in a bottom sheet. Quick picks for "This weekend", "Next 7 days" and "Event week" (12 to 17 April 2027) jump straight to a range, and the footer counts the nights, as in "3 nights selected", next to Clear and Apply.

**What you provide:** a label with an id, an empty `div` that points to it with `aria-labelledby`, and `TEDxStage.dateRangePicker(div, { onChange, min, max })`. `onChange(start, end, nights)` runs when someone presses "Apply dates".

**Rules**
- Use it only when the two dates belong together, such as a hotel stay or a volunteer week, and use two date pickers when they do not.
- The footer always tells the person what to do next, so it reads "Pick the night you arrive" before the first click and "Now pick the day you leave" after it.
- Nothing changes until "Apply dates" is pressed, and Escape or a tap outside keeps the dates you had before.
- "Apply dates" is the one red button in the popover, so the range itself stays in `inverse` and `fill-2`.

**Reduced motion:** the band and circles appear without the spring, the popover and sheet fade in place, and months change with a fade.

_Intentional addition: the portal has no date range picker, so we designed this for the public site._

```html
<div class="tx-frame">
  <div class="tx-field" style="max-width:400px">
    <span class="tx-label" id="lr">Dates of stay</span>
    <div id="dr" aria-labelledby="lr"></div>
    <p class="tx-hint">Accommodation near campus is arranged for visiting speakers. Please select your arrival and departure dates.</p>
  </div>
</div>
<script>
var S = window.TEDxStage;
S.dateRangePicker('#dr', {
  onChange: function (start, end, n) { S.toast('We saved ' + n + (n === 1 ? ' night' : ' nights') + ' for you.'); }
});
</script>
```

## Dialog

The dialog puts one focused task or decision in front of the page, and it comes in three forms: a modal, an alert dialog and a sheet.

All three use the native `<dialog>` element. The scrim fades in over 240ms with a slight blur, while a modal panel rises from 8px and scale 0.96 into focus on `spring-soft`. The alert dialog is the confirm step before something that cannot be undone, such as cancelling a ticket, and the sheet slides up from the bottom on phones and in from the right on laptops. While any of them is open, focus stays inside, the page behind cannot scroll, and Escape closes it and hands focus back to the button that opened it.

**What you provide:** a `<dialog class="tx-dlg">` with `aria-labelledby` and a `.tx-dlg__panel` inside it, which holds `.tx-dlg__title`, `.tx-dlg__text`, an optional `.tx-dlg__body` and a `.tx-dlg__foot` for the buttons. Add `role="alertdialog"` for a confirm step, or `tx-dlg--sheet` and a `.tx-dlg__grab` handle for a sheet. Call `TEDxStage.dialog(el).open()` and `.close(value)`, or `TEDxStage.sheet(el)` with the same methods. Any button with `data-close="value"` closes it, and the dialog fires `tx-close` with that value in `event.detail`.

**Rules**
- The title names the task in sentence case, and the text says what happens next in one or two full sentences.
- In an alert dialog, the safe choice comes first and takes focus, and the confirm is a secondary button that names the outcome, such as "Cancel registration". It never says "Yes" or "OK", and the scrim does not close it.
- A modal or sheet can hold one red primary action, which then is the only red thing in view.
- On phones the footer buttons stack full width in reverse order, so the button on the right sits on top, and a sheet can be dragged down by its handle to close.
- Keep dialogs rare. If the task fits on the page, put it on the page.

**Reduced motion:** the scrim and panel fade in and out in place, with no rise, scale or slide.

_Intentional addition: the portal has no shared dialog or sheet, so we designed this for the public site._

```html
<div class="tx-frame">
  <p class="tx-cap">Each one traps focus, closes with Escape and hands focus back to the button that opened it.</p>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="o1">Edit the badge name</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="o3">Select a volunteer shift</button>
    <button class="tx-btn tx-btn--quiet" type="button" id="o2">Cancel registration</button>
  </div>
</div>

<dialog class="tx-dlg" id="d1" aria-labelledby="d1t" aria-describedby="d1d">
  <form class="tx-dlg__panel" id="d1f" novalidate>
    <button class="tx-dlg__x" type="button" data-close aria-label="Close this window"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <h2 class="tx-dlg__title" id="d1t">Change the name on your badge</h2>
    <p class="tx-dlg__text" id="d1d">This name will be printed on your badge, so please enter it as it should appear.</p>
    <div class="tx-dlg__body">
      <div class="tx-field"><label for="bn">Name on your badge</label><input class="tx-input" id="bn" value="Andrea Santos" autocomplete="name" data-autofocus></div>
    </div>
    <div class="tx-dlg__foot">
      <button class="tx-btn tx-btn--quiet" type="button" data-close>Keep it as is</button>
      <button class="tx-btn tx-btn--primary" type="submit">Save the name</button>
    </div>
  </form>
</dialog>

<dialog class="tx-dlg" id="d2" role="alertdialog" aria-labelledby="d2t" aria-describedby="d2d">
  <div class="tx-dlg__panel">
    <span class="tx-dlg__mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 4.2 2.9 17.1A2 2 0 0 0 4.6 20h14.8a2 2 0 0 0 1.7-2.9L13.7 4.2a2 2 0 0 0-3.4 0z"/><path d="M12 9.5v4M12 16.8v.1"/></svg></span>
    <h2 class="tx-dlg__title" id="d2t">Cancel your registration</h2>
    <p class="tx-dlg__text" id="d2d">If you cancel, seat F12 will be offered to the next person on the waitlist, and this action cannot be reversed.</p>
    <div class="tx-dlg__foot">
      <button class="tx-btn tx-btn--inverse" type="button" data-close="keep" data-autofocus>Keep registration</button>
      <button class="tx-btn tx-btn--secondary" type="button" data-close="cancel-ticket">Cancel registration</button>
    </div>
  </div>
</dialog>

<dialog class="tx-dlg tx-dlg--sheet" id="d3" aria-labelledby="d3t" aria-describedby="d3d">
  <form class="tx-dlg__panel" id="d3f" novalidate>
    <div class="tx-dlg__grab" aria-hidden="true"></div>
    <button class="tx-dlg__x" type="button" data-close aria-label="Close this panel"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <h2 class="tx-dlg__title" id="d3t">Select a volunteer shift</h2>
    <p class="tx-dlg__text" id="d3d">Each shift lasts three hours on Saturday, 17 April 2027, and full details are sent by email the day before.</p>
    <fieldset class="tx-dlg__body" style="border:0;padding:0;margin-inline:0">
      <legend class="tx-sr">Volunteer shifts</legend>
      <label class="tx-check"><input type="radio" name="shift" value="Registration desk, 11:00 AM to 2:00 PM" checked><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Registration desk, 11:00 AM to 2:00 PM</span></label>
      <label class="tx-check"><input type="radio" name="shift" value="Ushering in Leong Hall, 1:00 PM to 4:00 PM"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Ushering in Leong Hall, 1:00 PM to 4:00 PM</span></label>
      <label class="tx-check"><input type="radio" name="shift" value="Speaker green room, 2:00 PM to 5:00 PM"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Speaker green room, 2:00 PM to 5:00 PM</span></label>
      <label class="tx-check"><input type="radio" name="shift" value="Clean-up crew, 5:00 PM to 8:00 PM"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Clean-up crew, 5:00 PM to 8:00 PM</span></label>
    </fieldset>
    <div class="tx-dlg__foot"><button class="tx-btn tx-btn--primary tx-btn--block" type="submit">Confirm shift</button></div>
  </form>
</dialog>

<script>
var S = window.TEDxStage;
var d1 = S.dialog('#d1'), d2 = S.dialog('#d2'), d3 = S.sheet('#d3');
document.getElementById('o1').onclick = function () { d1.open(this); };
document.getElementById('o2').onclick = function () { d2.open(this); };
document.getElementById('o3').onclick = function () { d3.open(this); };
document.getElementById('d1f').onsubmit = function (e) {
  e.preventDefault(); var v = document.getElementById('bn');
  if (!v.value.trim()) { S.nudge(v); v.setAttribute('aria-invalid', 'true'); v.focus(); return; }
  v.removeAttribute('aria-invalid'); d1.close('save');
  S.toaster.success('Your badge will read ' + v.value.trim() + '.');
};
document.getElementById('d2').addEventListener('tx-close', function (e) {
  if (e.detail === 'cancel-ticket') S.toaster.info('Your registration is cancelled, and seat F12 has been released to the waitlist.');
});
document.getElementById('d3f').onsubmit = function (e) {
  e.preventDefault(); var c = this.querySelector('input[name="shift"]:checked');
  d3.close('save'); S.toaster.success('You are down for ' + c.value + '.');
};
</script>
```

## EmptyState

The empty state shows a small stage when there is nothing else to show. It has a soft spotlight cone, a red carpet ellipse (the only red) and a single object drawn in 1.4px `ink-2` lines. The lines draw themselves in one after another (1s each, 120ms apart), then the cone fades down, the carpet settles on `spring-settle` and a burst pops in last.

**What you provide:** an SVG on `viewBox 0 0 200 140` that uses the classes `ln` (with `pathLength="1"`), `dsh`, `cone`, `carpet` and `pop`. Add a title (Inter 600 18px) that says what is missing, one sentence that says what happens next and at most one button, then call `TEDxStage.drawArt(svg)`.

**Scenes the portal already has:** you can reuse the clipboard (nothing assigned), the check with a burst (all done), the paper plane (no requests), the calendar dots (nothing that day), the microphone on a stand (no announcements), the magnifier (no matches), the struck cloud (offline), one lit person with two dashed (no one matches), and the stanchions and rope (no access).

**Rules:** never use two red buttons. Write the title as a plain fact and the body as what happens next, not as an apology.

**Reduced motion:** the drawing is shown complete, with no draw-in.

```html
<div class="tx-frame">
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
    <p>Speakers will be listed here once they are confirmed.</p>
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Replay</button>
  </div>
</div>
<script>
var a = TEDxStage.drawArt('#art'); document.querySelector('[data-replay]').onclick = function () { a && a.replay(); };
</script>
```

## FileDrop

A drop zone for uploading a photo, which lifts when a file is dragged over it and lists each file with a thumbnail and a progress bar.

The whole zone is a label for a real file input, so a click, a tap, or Enter and Space from the keyboard all open the picker. When a file is dragged over, the zone rises a few pixels and its border turns solid with a soft glow. Each accepted file appears as a row with a thumbnail, its name, its size and a progress bar that fills and then turns green with "Uploaded". A remove button sits on every row. A file of the wrong type, or one that is too large, is turned away with an amber sentence that says what to do instead.

**What you provide:** a wrapper holding a `label.tx-drop` with a file input, an icon, a title and a hint inside it, and an empty `ul.tx-files` after it. Then call `TEDxStage.fileDrop(el, { accept, maxBytes, onFiles })`, where `accept` is a list of MIME types and `onFiles(files)` receives the files that passed. The returned `add(files)` adds files from your own code.

**Rules**
- The hint names the types and the size limit in a full sentence, before anyone picks a file.
- Errors are amber and say what to do, such as "That photo is 7.8 MB, so please choose one under 5 MB."
- Replace the simulated progress with your real upload progress, and keep the bar `inverse` until it finishes.
- After a row is removed, focus moves to the next remove button, or back to the picker.
- Ask only for the files the event needs, and say who will see them.

**Reduced motion:** the zone changes colour on drag without lifting, and rows appear and leave without moving.

_Intentional addition: the portal has no file upload, so we designed this for the public site._

```html
<div class="tx-frame" style="max-width:500px">
  <div id="drop" style="display:grid;gap:10px">
    <span class="tx-label" id="drop-l">Upload a photo for your speaker nomination</span>
    <label class="tx-drop">
      <input type="file" multiple aria-labelledby="drop-l" aria-describedby="drop-h">
      <span class="tx-drop__icon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V5M7.5 9.5L12 5l4.5 4.5"/><path d="M5 15v2.5A2.5 2.5 0 0 0 7.5 20h9a2.5 2.5 0 0 0 2.5-2.5V15"/></svg></span>
      <span class="tx-drop__t">Drop a photo here, or <u>choose one</u></span>
      <span class="tx-drop__s" id="drop-h">JPG, PNG and WebP images up to 5 MB are accepted, and a clear portrait is preferred.</span>
    </label>
    <ul class="tx-files"></ul>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="demo-ok">Try a sample photo</button>
    <button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="demo-bad">Try a PDF</button>
    <button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="demo-big">Try a large photo</button>
  </div>
</div>
<script>
var S = window.TEDxStage;
var drop = S.fileDrop('#drop', { accept: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * 1024 * 1024 });
function sample(name, type, bytes, cb) {
  if (type.indexOf('image/') !== 0) return cb(new File([new Uint8Array(bytes)], name, { type: type }));
  var c = document.createElement('canvas'); c.width = c.height = 88; var x = c.getContext('2d');
  var g = x.createRadialGradient(44, 20, 4, 44, 44, 70); g.addColorStop(0, '#fff4e8'); g.addColorStop(0.5, '#6b5a52'); g.addColorStop(1, '#111'); x.fillStyle = g; x.fillRect(0, 0, 88, 88);
  x.fillStyle = '#2a2a2f'; x.beginPath(); x.arc(44, 38, 14, 0, 7); x.fill(); x.fillRect(22, 58, 44, 30);
  c.toBlob(function (b) { var pad = new Uint8Array(Math.max(0, bytes - b.size)); cb(new File([b, pad], name, { type: type })); }, type);
}
document.getElementById('demo-ok').onclick = function () { sample('maria-santos-headshot.png', 'image/png', 1400000, function (f) { drop.add([f]); }); };
document.getElementById('demo-bad').onclick = function () { sample('nomination-letter.pdf', 'application/pdf', 220000, function (f) { drop.add([f]); }); };
document.getElementById('demo-big').onclick = function () { sample('stage-photo-raw.png', 'image/png', 7800000, function (f) { drop.add([f]); }); };
</script>
```

## Loaders

Loaders show that something is in progress when its length is unknown, and they come in four types and five sizes so that one always fits the space.

The **ring** is the default. The **dots** suit a short wait beside text. The **voice** bars move like someone speaking, so they belong with talks, audio and video. The **spotlight** is a small stage light that swings from side to side, and it is kept for large areas and event moments.

| Size | Class | Use |
|---|---|---|
| 16px | `tx-load--xs` | beside a line of text |
| 20px | `tx-load--sm` | inside buttons and fields |
| 28px | `tx-load--md` | inside cards, and the default |
| 44px | `tx-load--lg` | in the middle of a section |
| 72px | `tx-load--xl` | on a full page or a stage |

**What you provide:** a `span` with `tx-load`, one type and one size, such as `<span class="tx-load tx-load--ring tx-load--md" aria-hidden="true"></span>`. Dots need three empty `<i>` elements inside, and voice needs five. Wrap the loader and its text in `.tx-loading` with `role="status"`, and add `tx-loading--block` to centre both in a section. For page changes, call `var bar = TEDxStage.pageBar()`, then `bar.start()` and `bar.done()`.

**Which one to use**
- Under 300ms, show nothing, because a loader that flashes is distracting.
- When the layout is known, use a skeleton instead, so nothing moves when the content arrives.
- When progress can be measured, use the progress bar.
- For the first load of the site, use the loading logo.

**Rules**
- Always say what is loading, such as "Checking seat availability", either beside the loader or in an `aria-label`.
- Show one loader per area. Several at once compete for attention.
- Loaders take the text colour. Red is reserved for the loading line, since it appears only for a moment.

**Reduced motion:** the ring turns slowly, and the other loaders fade gently in place.

_Intentional addition: the portal has the ring and the loading line, while the other types and the sizes were designed for the public site._

```html
<div class="tx-frame">
  <div class="tx-card demo-grid">
  <span></span><span class="tx-cap demo-cell">16</span><span class="tx-cap demo-cell">20</span><span class="tx-cap demo-cell">28</span><span class="tx-cap demo-cell">44</span><span class="tx-cap demo-cell">72</span>
  <span class="demo-name">Ring</span><span class="demo-cell"><span class="tx-load tx-load--ring tx-load--xs" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--ring tx-load--sm" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--ring tx-load--md" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--ring tx-load--lg" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--ring tx-load--xl" aria-hidden="true"></span></span>
  <span class="demo-name">Dots</span><span class="demo-cell"><span class="tx-load tx-load--dots tx-load--xs" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--dots tx-load--sm" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--dots tx-load--md" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--dots tx-load--lg" aria-hidden="true"><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--dots tx-load--xl" aria-hidden="true"><i></i><i></i><i></i></span></span>
  <span class="demo-name">Voice</span><span class="demo-cell"><span class="tx-load tx-load--voice tx-load--xs" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--voice tx-load--sm" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--voice tx-load--md" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--voice tx-load--lg" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span><span class="demo-cell"><span class="tx-load tx-load--voice tx-load--xl" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span>
  <span class="demo-name">Spotlight</span><span class="demo-cell"><span class="tx-load tx-load--beam tx-load--xs" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--beam tx-load--sm" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--beam tx-load--md" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--beam tx-load--lg" aria-hidden="true"></span></span><span class="demo-cell"><span class="tx-load tx-load--beam tx-load--xl" aria-hidden="true"></span></span>
  </div>
  <div class="tx-row demo-two">
    <div class="tx-card">
      <p class="tx-loading" role="status"><span class="tx-load tx-load--xs tx-load--ring" aria-hidden="true"></span>Checking seat availability</p>
      <p class="tx-loading" role="status" style="margin-top:16px"><span class="tx-load tx-load--sm tx-load--voice" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span>Preparing the recording</p>
    </div>
    <div class="tx-card demo-page" id="page">
      <p class="tx-cap">Loading line</p>
      <p style="margin:6px 0 14px;color:var(--ink-2)">This line runs across the top of a page while the next one loads.</p>
      <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="go">Load a page</button>
    </div>
  </div>
  <div class="tx-stage demo-stage"><div class="tx-loading tx-loading--block" role="status" style="color:#d6d6d2"><span class="tx-load tx-load--xl tx-load--beam" style="color:var(--stage-light)" aria-hidden="true"></span>Loading the programme</div></div>
</div>
<script>
var bar = window.TEDxStage.pageBar('#page');
document.getElementById('go').onclick = function () { bar.start(); setTimeout(bar.done, 1800); };
</script>
```

## Loading logo

The loading logo is the same loader the Core Workspace shows while a page gets its data: the lockup comes into focus behind a soft wipe, a red glow warms behind the x, and then a band of light passes over the artwork every few seconds until the content is ready.

Use it wherever people wait for more than about half a second, such as the first load of the site, a section that fetches speakers, or the moment after someone submits the sign-up form. For waits that are shorter than that, use a skeleton instead, because a logo that flashes for a moment feels like a glitch.

**What you provide:** a `div` with `tx-loader` that holds the lockup (`.tx-logo` with both images), then call `TEDxStage.loader(el, { label, short })`. It returns `replay()` and `done()`, and `done()` crossfades the loader out while the lockup eases toward the viewer, then removes it. Add `tx-loader--sm` inside cards, `tx-loader--lg` on a full stage, and `tx-loader--cover` to lay it over a section while that section loads.

**Rules**
- Use the supplied artwork only, because the loader animates the logo as it is and never redraws or recolours it.
- Play the full version on the first load and `short: true` after that, so people who come back are not held up.
- Always give a label that says what is loading, such as "Loading speakers", since screen readers announce it.
- Never hold content back to finish the animation. Call `done()` as soon as the data arrives, and the crossfade takes care of the rest.
- On a stage, it sits on `--stage-black`; in a card or section, it sits on solid black, or on solid white in the light theme, because TED permits the logo on no other ground.

**Reduced motion:** the lockup and label simply fade in, and nothing sweeps, glows or loops.

```html
<div class="tx-frame">
  <div class="tx-stage demo-stage">
    <div class="tx-loader tx-loader--lg" id="l1"><span class="tx-logo"><img class="tx-logo__dark" src="/_blob/abc10a5df8b03ed8197d6ffad0e1e175" width="2087" height="322" alt=""><img class="tx-logo__light" src="/_blob/8f463a03ca04e691ae53379b7fe9a8f3" width="2087" height="322" alt=""></span></div>
  </div>
  <div class="tx-row" style="align-items:stretch">
    <div class="tx-card demo-card" style="flex:2 1 280px"><div class="tx-loader" id="l3"><span class="tx-logo"><img class="tx-logo__dark" src="/_blob/abc10a5df8b03ed8197d6ffad0e1e175" width="2087" height="322" alt=""><img class="tx-logo__light" src="/_blob/8f463a03ca04e691ae53379b7fe9a8f3" width="2087" height="322" alt=""></span></div></div>
    <div class="tx-card demo-card" style="flex:1 1 200px"><div class="tx-loader tx-loader--sm" id="l4"><span class="tx-logo"><img class="tx-logo__dark" src="/_blob/abc10a5df8b03ed8197d6ffad0e1e175" width="2087" height="322" alt=""><img class="tx-logo__light" src="/_blob/8f463a03ca04e691ae53379b7fe9a8f3" width="2087" height="322" alt=""></span></div></div>
  </div>
  <div class="tx-row" style="align-items:stretch">
    <div class="tx-card demo-card" style="flex:1 1 260px" id="card">
      <p>The eight confirmed speakers are listed below, together with their talks.</p>
      <div class="tx-loader tx-loader--sm tx-loader--cover" id="l2"><span class="tx-logo"><img class="tx-logo__dark" src="/_blob/abc10a5df8b03ed8197d6ffad0e1e175" width="2087" height="322" alt=""><img class="tx-logo__light" src="/_blob/8f463a03ca04e691ae53379b7fe9a8f3" width="2087" height="322" alt=""></span></div>
    </div>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="replay">Replay</button>
    <button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="reload">Load the section again</button>
  </div>
</div>
<script>
var S = window.TEDxStage, big = S.loader('#l1', { label: 'Loading the programme' });
var card = document.getElementById('card'), small;
function section() { small = S.loader(card.querySelector('.tx-loader'), { label: 'Loading speakers', short: true }); setTimeout(function () { small.done(); }, 2600); }
section();
var mid = S.loader('#l3', { label: 'Standard size' }), sm = S.loader('#l4', { label: 'Small size' });
document.getElementById('replay').onclick = function () { big.replay(); mid.replay(); sm.replay(); };
document.getElementById('reload').onclick = function () {
  if (card.querySelector('.tx-loader')) return;
  var d = document.createElement('div'); d.className = 'tx-loader tx-loader--sm tx-loader--cover';
  d.innerHTML = document.querySelector('#l1 .tx-logo').outerHTML; card.appendChild(d); section();
};
</script>
```

## Logo

The logo is the official TEDxAteneodeManilaU lockup, with "TEDx" in TED red attached to the event name at the same height and a superscript x. It is supplied artwork (a 2087 by 322 transparent PNG), so never redraw it, retype it, recolour it or set it in a font.

**What you provide:** you only need to give it a width. Use the dark-ink file (`tedx-logo-on-dark.png`, white name) on solid black, which includes any `tx-stage`, and use the light-ink file (`tedx-logo-on-light.png`, near-black name) on solid white. The `.tx-logo` wrapper swaps them by `data-theme` and forces the white one inside `.tx-stage`.

**Rules**
- The alt text is always `TEDxAteneodeManilaU, x = independently organized TED event`, and the second image is `aria-hidden`.
- The minimum width is 176px on phones and 212px in a header. Clear space on every side equals the height of the x.
- Place it on solid black or solid white only, because TED permits no other ground. Never place it on red, on a photo or inside a badge. Never animate the letters apart either, because the only sanctioned motion is the Title sequence and the Loading logo.
- Every page that shows the logo also carries the licence line, word for word: "This independent TEDx event is operated under license from TED." Set it in `caption` and `muted`.

```html
<div class="tx-frame">
  <div class="tx-row" style="gap:24px;align-items:stretch">
    <div class="tx-card demo-ground" style="flex:1 1 260px;display:grid;gap:12px;place-content:center"><span class="tx-logo" style="width:min(100%,340px)"><img class="tx-logo__dark" src="/_blob/abc10a5df8b03ed8197d6ffad0e1e175" width="2087" height="322" alt="TEDxAteneodeManilaU, x = independently organized TED event"><img class="tx-logo__light" src="/_blob/8f463a03ca04e691ae53379b7fe9a8f3" width="2087" height="322" alt="" aria-hidden="true"></span><p class="tx-cap">On the house: follows the theme</p></div>
    <div class="tx-stage" style="flex:1 1 260px;border-radius:var(--r-lg);padding:24px;display:grid;gap:12px;place-content:center"><span class="tx-logo" style="width:min(100%,340px)"><img class="tx-logo__dark" src="/_blob/abc10a5df8b03ed8197d6ffad0e1e175" width="2087" height="322" alt="TEDxAteneodeManilaU, x = independently organized TED event"><img class="tx-logo__light" src="/_blob/8f463a03ca04e691ae53379b7fe9a8f3" width="2087" height="322" alt="" aria-hidden="true"></span><p class="tx-cap">On the stage: always the white name</p></div>
  </div>
  <p class="tx-license">This independent TEDx event is operated under license from TED.</p>
</div>
<script>

</script>
```

## NumberInput

A stepper, a slider, a two-thumb range and a star rating for answers that are numbers or scores.

The stepper's digit rolls up or down as it changes, and its minus or plus button dims at the limit and nudges the value if pressed. The slider is a native range input with a filled track, and a value bubble follows the thumb on a spring. Two range inputs on one track make a time or price range that keeps a minimum gap. The star rating is five real radios, so arrow keys move through it, a mouse hover previews the score, and the chosen stars fill on `spring-pop` with a short label such as "Loved it".

**What you provide:** for the stepper, a `.tx-step` with two `.tx-step__btn` buttons (`data-step="-1"` and `data-step="1"`) around a `.tx-step__val`, then `TEDxStage.stepper(el, { min, max, text })`. For a slider, a `.tx-slider` with a bubble, a track and one or two range inputs, then `TEDxStage.slider(el, { format, gap })`. For a rating, a `fieldset.tx-rate` with five `label.tx-rate__star` radios and a `.tx-rate__say`, then `TEDxStage.rating(el, { labels, onChange })`.

**Rules**
- Every number has a plain label and a hint that says the limit in a sentence, such as "The largest number is 4 guests."
- Give each value readable text through `format` or `text`, so a screen reader hears "12 km" or "11:00 AM to 3:00 PM" rather than a bare number.
- Filled tracks and stars use `inverse`, never red, so the submit button stays the only red thing.
- The stepper value is a `spinbutton`, so the arrow keys, Home and End work on it as well as the buttons.
- Use a star rating only after the talk, and always say thanks once someone rates.

**Reduced motion:** digits change without rolling, the bubble jumps to the thumb, and stars fill without the pop.

_Intentional addition: the portal has no steppers, sliders or ratings, so we designed these for the public site._

```html
<div class="tx-frame" style="max-width:480px;gap:28px">
  <div class="tx-field">
    <span class="tx-label" id="g-l">Number of guests</span>
    <div class="tx-step" id="guests">
      <button class="tx-step__btn" type="button" data-step="-1" aria-label="One fewer guest"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 12h12"/></svg></button>
      <span class="tx-step__val" aria-labelledby="g-l" aria-describedby="g-h" aria-valuenow="1"></span>
      <button class="tx-step__btn" type="button" data-step="1" aria-label="One more guest"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M12 6v12M6 12h12"/></svg></button>
    </div>
    <p class="tx-hint" id="g-h">You may register up to 4 guests, and each requires a Guest ticket.</p>
  </div>
  <div class="tx-field">
    <label class="tx-label" for="km">Distance travelled</label>
    <div class="tx-slider" id="dist">
      <span class="tx-slider__bubble" aria-hidden="true"></span>
      <span class="tx-slider__track"><span class="tx-slider__fill"></span></span>
      <input type="range" id="km" min="0" max="50" step="1" value="12">
      <div class="tx-slider__ends" aria-hidden="true"><span>0 km</span><span>50 km</span></div>
    </div>
  </div>
  <fieldset class="tx-fs">
    <legend>Volunteer availability</legend>
    <div class="tx-slider" id="hours">
      <span class="tx-slider__bubble" aria-hidden="true"></span>
      <span class="tx-slider__track"><span class="tx-slider__fill"></span></span>
      <input type="range" aria-label="From" min="16" max="40" step="1" value="22">
      <input type="range" aria-label="Until" min="16" max="40" step="1" value="30">
      <div class="tx-slider__ends" aria-hidden="true"><span>8:00 AM</span><span>8:00 PM</span></div>
    </div>
    <p class="tx-hint">Each shift lasts at least two hours, and the range maintains that minimum.</p>
  </fieldset>
  <fieldset class="tx-fs tx-rate" id="rate">
    <legend>How was "Designing a city for walking"?</legend>
    <div class="tx-rate__stars">
      <label class="tx-rate__star"><input type="radio" name="r" value="1"><span class="tx-sr">1 star, Poor</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg></label>
      <label class="tx-rate__star"><input type="radio" name="r" value="2"><span class="tx-sr">2 stars, Fair</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg></label>
      <label class="tx-rate__star"><input type="radio" name="r" value="3"><span class="tx-sr">3 stars, Good</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg></label>
      <label class="tx-rate__star"><input type="radio" name="r" value="4"><span class="tx-sr">4 stars, Very good</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg></label>
      <label class="tx-rate__star"><input type="radio" name="r" value="5"><span class="tx-sr">5 stars, Excellent</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l2.6 5.5 6 .8-4.4 4.2 1.1 6-5.3-2.9-5.3 2.9 1.1-6L3.4 9.5l6-.8z"/></svg></label>
    </div>
    <p class="tx-rate__say" aria-hidden="true"></p>
  </fieldset>
</div>
<script>
var S = window.TEDxStage;
S.stepper('#guests', { min: 0, max: 4, text: function (v) { return v === 1 ? '1 guest' : v + ' guests'; } });
S.slider('#dist', { format: function (v) { return v + ' km'; } });
function time(h) { var hr = Math.floor(h / 2), m = h % 2 ? '30' : '00', ap = hr >= 12 ? 'PM' : 'AM'; hr = hr % 12 || 12; return hr + ':' + m + ' ' + ap; }
S.slider('#hours', { format: time, gap: 4 });
S.rating('#rate', { onChange: function (n, label) { S.toast('Thanks for rating the talk, and we will pass it on to the speaker.'); } });
</script>
```

## OtpCode

A six-box code entry for confirming an email address, which folds into a green "Verified" tick once the code is right.

Each box takes one digit and moves to the next, a paste or an autofilled code fills all six at once, and Backspace in an empty box steps back. Once the last digit is in, the code is checked straight away, so there is no button to press. A right code makes the boxes slide together and fade, and a "Verified" label springs in with a drawn tick. A wrong code shakes the boxes, turns them amber, explains what happened in a sentence and clears them for another try. The "Send a new code" link waits 30 seconds between sends and counts down while it waits.

**What you provide:** a `.tx-otp` holding an empty `.tx-otp__boxes` and a `.tx-err.tx-otp__msg` for the error, then `TEDxStage.otp(el, { length, onComplete })`, where `onComplete(code)` returns true, false or a promise of either. For the link, use a `.tx-linkbtn` and `TEDxStage.resend(button, { seconds, onSend })`.

**Rules**
- Say where the code went before the boxes, such as "We sent a 6-digit code to ana.reyes@example.com."
- The first box carries `autocomplete="one-time-code"`, so phones can offer the code from the message.
- A wrong code is amber with a sentence, never red, and the message says what to do next.
- Keep the resend wait visible as a number, so people know when they can try again.
- The boxes group has one label for the whole code, and each box says which digit it is.

**Reduced motion:** the boxes fade out without sliding, the label appears without the spring, and there is no shake.

_Intentional addition: the portal has no code entry, so we designed this for the public site._

```html
<div class="tx-frame" style="max-width:460px">
  <div style="display:grid;gap:6px">
    <h3 class="tx-h" style="font-size:19px">Check your email</h3>
    <p style="margin:0;color:var(--ink-2)" id="otp-h">A 6-digit code has been sent to ana.reyes@example.com. Please enter it below to confirm your registration.</p>
  </div>
  <div class="tx-otp" id="otp">
    <div class="tx-otp__boxes" aria-label="Verification code, 6 digits" aria-describedby="otp-h"></div>
    <p class="tx-err tx-otp__msg"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5M12 16.3v.2"/></svg><span></span></p>
  </div>
  <div class="tx-row" style="gap:4px 16px">
    <button class="tx-linkbtn" type="button" id="resend">Send a new code</button>
    <button class="tx-linkbtn" type="button" id="again">Start over</button>
  </div>
  <p class="tx-cap">In this demo, any code works except 000000. Try pasting 417202 into the first box.</p>
</div>
<script>
var S = window.TEDxStage;
var code = S.otp('#otp', { length: 6, onComplete: function (c) { return new Promise(function (r) { setTimeout(function () { r(c !== '000000'); }, 500); }); } });
S.resend('#resend', { seconds: 30, onSend: function () { S.toast('We sent a new code, so check your inbox.'); } });
document.getElementById('again').onclick = function () { code.reset(); };
</script>
```

## Popover

Popovers float small panels next to the control that opened them, and this set covers an anchored popover, a tooltip and a dropdown menu.

Each one scales from 0.96 and moves 6px away from its anchor into focus on `spring-snappy`, with its transform origin on the anchor. Positioning flips to the other side when the panel would leave the screen, and it is clamped 8px from every edge, so it never overflows a phone. The tooltip waits about half a second before it appears, but once it is showing it glides and resizes from one icon to the next. The menu has a highlight that slides between items, and it supports arrow keys, Home, End and type-ahead.

**What you provide:** a trigger button and a `.tx-float` panel. Call `TEDxStage.popover(trigger, panel, { placement })` for a panel with its own content, where placement is `bottom-start`, `top`, `right-end` and so on. Give icon buttons `data-tip="Save talk"` and call `TEDxStage.tooltip(root)` once for the group. For a menu, fill a `.tx-float.tx-menu` with `<button class="tx-menu__item" role="menuitem" data-value>` items and call `TEDxStage.menu(trigger, menuEl, { onSelect })`.

**Rules**
- A tooltip only names or explains a control in a few words. Anything people need to act on belongs in a popover.
- A popover closes on Escape, on a click outside and when focus leaves it, and focus then returns to the trigger.
- Menu items start with a verb, and a destructive or reporting item sits last, after a separator, in amber.
- Tooltips never appear on touch, because the icon buttons already carry an accessible name.
- Panels live in the top layer, so a dialog, sheet or clipped card never cuts them off.

**Reduced motion:** every panel fades in place, and the menu highlight jumps rather than slides.

_Intentional addition: the portal has no popover, tooltip or dropdown menu, so we designed these for the public site._

```html
<div class="tx-frame">
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="pt">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Filter the programme</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="mt">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>Talk options</button>
  </div>
  <p class="tx-cap">Hover across the icons, and the tooltip glides from one to the next.</p>
  <div class="tx-row" id="tips">
    <button class="tx-tipbtn" type="button" data-tip="Save talk"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg></button>
    <button class="tx-tipbtn" type="button" data-tip="Share with a friend"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg></button>
    <button class="tx-tipbtn" type="button" data-tip="Add to calendar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg></button>
    <button class="tx-tipbtn" type="button" data-tip="Directions to Leong Hall"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.4-6-10.5a6 6 0 0 1 12 0C18 15.6 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/></svg></button>
  </div>
</div>

<div class="tx-float tx-pop" id="pp" aria-labelledby="ppt">
  <p class="tx-pop__title" id="ppt">Show talks about</p>
  <p class="tx-pop__text">Select one or more topics. The full programme remains available at any time.</p>
  <div style="display:grid;margin:8px 0 12px">
    <label class="tx-check"><input type="checkbox" checked><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Science and health</span></label>
    <label class="tx-check"><input type="checkbox"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Arts and culture</span></label>
    <label class="tx-check"><input type="checkbox" checked><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Work and the city</span></label>
  </div>
  <button class="tx-btn tx-btn--inverse tx-btn--block" type="button" data-close>Show 6 talks</button>
</div>

<div class="tx-float tx-menu" id="mm" aria-label="Talk options">
  <button class="tx-menu__item" role="menuitem" type="button" data-value="save"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>Add to programme</button>
  <button class="tx-menu__item" role="menuitem" type="button" data-value="share"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg>Share this talk</button>
  <button class="tx-menu__item" role="menuitem" type="button" data-value="cal"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>Add to calendar</button>
  <button class="tx-menu__item" role="menuitem" type="button" data-value="copy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>Copy the talk link</button>
  <div class="tx-menu__sep" role="separator"></div>
  <button class="tx-menu__item tx-menu__item--warn" role="menuitem" type="button" data-value="report"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4h11l-1.5 4L16 12H5"/></svg>Report a problem</button>
</div>

<script>
var S = window.TEDxStage;
S.popover('#pt', '#pp', { placement: 'bottom-start' });
S.tooltip(document.getElementById('tips'));
var said = { save: 'The talk has been added to your programme.', share: 'On the live site, the sharing options open here.', cal: 'The talk has been added to your calendar at 2:30 PM, Manila time.', copy: 'The link has been copied.', report: 'Your report has been received and will be reviewed today.' };
S.menu('#mt', '#mm', { onSelect: function (v) { (v === 'report' ? S.toaster.info : S.toaster.success)(said[v]); } });
</script>
```

## Progress

Progress shows how far along something is, with a bar, a ring and a step tracker for forms that take more than one screen.

The bar fills on `spring-soft` and turns green with a tick and the word "Done" when it reaches the end. When the length of the wait is unknown, a soft spotlight sweeps across the track instead, the same light that moves across the skeleton. The ring draws its arc while the percentage rolls digit by digit, and the step tracker marks each finished step with a drawn tick and fills the line to the next one.

**What you provide:** a `.tx-prog` with a `.tx-prog__head`, a `[data-prog-val]` value and a `.tx-prog__track[role="progressbar"]` holding `.tx-prog__bar`, or a `.tx-ring` with its SVG and `.tx-ring__digits`. Call `TEDxStage.progress(el).set(0.64)`, and pass `null` for the spotlight sweep. For forms, build an `<ol>` of `.tx-steps__item` blocks under a `.tx-steps__cap` caption and call `TEDxStage.steps(el).go(index)`, which also gives you `.next()` and `.back()`.

**Rules**
- Always label the bar with what is happening, such as "Uploading your photo", and show the number beside it.
- Use the sweep only when you cannot measure progress, and switch to a number as soon as you can.
- The caption reads "Step 2 of 4: Ticket type", so the position never relies on the dots alone. On phones, only the current step keeps its label.
- Progress fills use `inverse`, and completion uses `ok`, so the one red element on the screen stays free for the main action.
- Keep forms to four steps or fewer, and let people go back without losing what they typed.

**Reduced motion:** values land without sliding, the sweep becomes a still, dim bar, and ticks appear without drawing.

_Intentional addition: the portal has no progress bar, ring or step tracker, so we designed these for the public site._

```html
<div class="tx-frame demo-col">
  <div class="tx-prog" id="up">
    <div class="tx-prog__head"><span id="upl">Uploading your photo</span><span class="tx-prog__val" data-prog-val>0%</span></div>
    <div class="tx-prog__track" role="progressbar" aria-labelledby="upl"><div class="tx-prog__bar"></div></div>
  </div>
  <div class="tx-prog" id="busy" data-value="indeterminate">
    <div class="tx-prog__head"><span id="bsl">Checking availability</span><span class="tx-prog__val" data-prog-val></span></div>
    <div class="tx-prog__track" role="progressbar" aria-labelledby="bsl"><div class="tx-prog__bar"></div></div>
  </div>
  <div class="demo-split">
    <div class="tx-ring" id="ring" role="progressbar" aria-label="Volunteer shifts filled">
      <svg viewBox="0 0 48 48" aria-hidden="true"><circle class="tx-ring__track" cx="24" cy="24" r="20"/><circle class="tx-ring__arc" cx="24" cy="24" r="20" pathLength="100"/></svg>
      <span class="tx-ring__num" aria-hidden="true"><span class="tx-ring__digits"></span><small>%</small></span>
    </div>
    <div style="display:grid;gap:10px;flex:1 1 200px">
      <p class="tx-cap">Volunteer shifts filled so far</p>
      <div class="tx-row"><button class="tx-btn tx-btn--secondary" type="button" id="go">Upload a photo</button><button class="tx-btn tx-btn--quiet" type="button" id="rf">Refresh the count</button></div>
    </div>
  </div>
  <div class="tx-steps" id="st">
    <p class="tx-steps__cap" aria-live="polite"></p>
    <ol class="tx-steps__list">
      <li class="tx-steps__item"><span class="tx-steps__dot"><span class="tx-steps__n">1</span></span><span class="tx-steps__lab">Your details</span></li>
      <li class="tx-steps__item" aria-current="step"><span class="tx-steps__dot"><span class="tx-steps__n">2</span></span><span class="tx-steps__lab">Ticket type</span></li>
      <li class="tx-steps__item"><span class="tx-steps__dot"><span class="tx-steps__n">3</span></span><span class="tx-steps__lab">Volunteer shift</span></li>
      <li class="tx-steps__item"><span class="tx-steps__dot"><span class="tx-steps__n">4</span></span><span class="tx-steps__lab">Confirm</span></li>
    </ol>
    <div class="tx-row" style="justify-content:space-between">
      <button class="tx-btn tx-btn--quiet" type="button" id="back">Go back</button>
      <button class="tx-btn tx-btn--primary" type="button" id="next"></button>
    </div>
  </div>
</div>
<script>
var S = window.TEDxStage;
var up = S.progress('#up'), busy = S.progress('#busy', { busyText: 'Looking it up' }), ring = S.progress('#ring'), st = S.steps('#st');
up.set(0); ring.set(0);
setTimeout(function () { ring.set(0.68); }, 300);
var timer = null;
document.getElementById('go').onclick = function () {
  clearInterval(timer); var v = 0; up.set(0);
  timer = setInterval(function () { v = Math.min(1, v + 0.06 + Math.random() * 0.14); up.set(v); if (v >= 1) clearInterval(timer); }, 380);
};
var counts = [0.68, 0.74, 0.81, 0.93, 1];
var ci = 0;
document.getElementById('rf').onclick = function () { ci = (ci + 1) % counts.length; ring.set(counts[ci]); };
var labels = ['Continue to ticket type', 'Continue to shift', 'Review details', 'Reserve a seat', 'Start again'];
var next = document.getElementById('next'), back = document.getElementById('back');
function paint() { var i = st.index(); next.textContent = labels[i]; back.disabled = i === 0 || i >= 4; }
next.onclick = function () { if (st.index() >= 4) st.go(0); else st.next(); paint(); };
back.onclick = function () { st.back(); paint(); };
paint();
setTimeout(function () { busy.set(null); }, 0);
</script>
```

## Reveal

Reveals control how things arrive as the visitor scrolls. All of them use `ease-stage` (`cubic-bezier(0.16, 1, 0.3, 1)`) over 700 to 900ms, staggered 75ms by `--i`.

| Attribute | What it does | Use for |
|---|---|---|
| `data-tx-reveal="rise"` | fades in and rises 18px | cards, list items (the default) |
| `data-tx-reveal="focus"` | sharpens from a 10px blur and 1.04 scale | photos, the logo, big numbers |
| `data-tx-reveal="wipe"` | uncovers left to right | headlines on the stage, quotes |
| `data-tx-reveal="curtain"` | uncovers top down while rising | section openers |
| `data-tx-reveal="spot"` | the lights come up on it | the one thing a section is about |
| `TEDxStage.words(el)` | each word rises from behind a mask | one hero headline per page |

**What you provide:** the attribute, plus `--i` for order, and then one call to `TEDxStage.reveal(root)` after render. It uses one IntersectionObserver and stops observing each element once it has entered.

**Rules:** content above the fold must not wait for a reveal, so keep reveals for what is below it. Never reveal body paragraphs word by word. Nothing re-animates when scrolled back unless `{ once: false }` is passed, and that is only for the stage hero.

**Reduced motion:** everything fades in over 160ms with no movement.

```html
<div class="tx-frame">
  <div class="tx-row" style="justify-content:space-between"><p class="tx-cap">Each enters once when 15% is on screen.</p><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Replay</button></div>
  <h2 class="tx-h" id="hl" style="font-size:clamp(28px,5vw,44px);line-height:1">Ideas worth spreading, from our own community</h2>
  <div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">
    <div class="tx-card" data-tx-reveal="rise" style="--i:0"><h3>Rise</h3><p>18px up, 800ms</p></div>
    <div class="tx-card" data-tx-reveal="focus" style="--i:1"><h3>Focus</h3><p>From a 10px blur</p></div>
    <div class="tx-card" data-tx-reveal="wipe" style="--i:2"><h3>Wipe</h3><p>Left to right</p></div>
    <div class="tx-card" data-tx-reveal="curtain" style="--i:3"><h3>Curtain</h3><p>Top down</p></div>
    <div class="tx-card" data-tx-reveal="spot" style="--i:4"><h3>Spotlight</h3><p>Lights come up</p></div>
  </div>
</div>
<script>
var S = window.TEDxStage; S.words('#hl'); S.reveal(document.body);
document.querySelector('[data-replay]').onclick = function () { document.querySelectorAll('.is-in').forEach(function (e) { e.classList.remove('is-in'); }); setTimeout(function () { S.reveal(document.body); }, 80); };
</script>
```

## Select

The select family covers three ways to choose from a list: a custom select, a searchable combobox and a multi-select tag input.

The custom select is built over a real `<select>`, so the form still submits the value. It opens a list that springs out of the field, each option can carry a one-line description, and the chosen option gets a check that pops in. Typing a letter jumps to the first option that starts with it. The combobox filters as you type, shows the matching part of each name in `ink` while the rest goes `muted`, and says so in a full sentence when nothing matches. The tag input turns each pick into a chip that pops in on `spring-pop` and shrinks away when removed, and Backspace in the empty input removes the last chip. A counter, such as "2 of 3 picked", sits under the field, and a polite live message reads out each change.

**What you provide:** for the select, a `div` around a `<select>` with a `<label for>`, then `TEDxStage.select(div, { onChange })`. Put descriptions in `data-desc` on each `<option>`, and use an empty first option as the placeholder. For the combobox, a `div` around a `.tx-input` with a `<label for>`, then `TEDxStage.combobox(div, { options })`. For tags, the same markup with `TEDxStage.tags(div, { options, max })`.

**Rules**
- Use the plain select for up to about seven options, the combobox when the list is long, and tags only when people may pick more than one.
- Keep descriptions to one sentence that helps someone choose, such as what to bring to the door.
- When a limit is reached, say what to do next ("remove one before you add another"), and never just grey everything out.
- Focus stays in the field while the list is open, and `aria-activedescendant` points to the highlighted option. Escape closes the list, and pressing it again in the combobox clears the text.

**Reduced motion:** the lists fade in without scaling, and chips and checks appear without the spring.

_Intentional addition: the portal has no custom select, combobox or tag input, so we designed this for the public site._

```html
<div class="tx-frame" style="max-width:460px">
  <div class="tx-field">
    <label for="tt">Ticket type</label>
    <div id="sel">
      <select id="tt" name="ticket">
        <option value="">Choose a ticket type</option>
        <option value="student" data-desc="Bring your school ID, because we check it at the door.">Student</option>
        <option value="staff" data-desc="Sign up with your Ateneo email, so we can confirm it.">Ateneo staff</option>
        <option value="guest" data-desc="For family, friends and anyone curious about the talks.">Guest</option>
      </select>
    </div>
  </div>
  <div class="tx-field">
    <label for="sc">Your school</label>
    <div id="cbx"><input class="tx-input" id="sc" placeholder="Start typing your school" aria-describedby="sch"></div>
    <p class="tx-hint" id="sch">If your institution is not listed, please enter its full name.</p>
  </div>
  <div class="tx-field">
    <label for="tg">Preferred talks</label>
    <div id="tags"><input class="tx-input" id="tg" aria-describedby="tgh"></div>
    <p class="tx-hint" id="tgh">Select up to three talks, and a reminder will be sent before each one begins.</p>
  </div>
</div>
<script>
var S = window.TEDxStage;
S.select('#sel', { onChange: function (v, text) {} });
S.combobox('#cbx', { options: [
  'Ateneo de Manila University', 'University of the Philippines Diliman', 'De La Salle University', 'University of Santo Tomas',
  'Mapúa University', 'Far Eastern University', 'Polytechnic University of the Philippines', 'University of Asia and the Pacific',
  'Adamson University', 'Miriam College', 'Pamantasan ng Lungsod ng Maynila', 'Ateneo de Davao University',
  'Silliman University', 'University of San Carlos', 'Xavier University', 'Lyceum of the Philippines University'
] });
S.tags('#tags', { max: 3, listLabel: 'Talks you picked', listboxLabel: 'Talks', options: [
  'Designing calmer cities', 'What rice farmers know about risk', 'The quiet power of public libraries', 'Learning to code at 60',
  'Why Manila floods, and what helps', 'Music as memory', 'Small kitchens, big ideas', 'Reading the jeepney map'
] });
</script>
```

## SignUpForm

This is the full sign-up and ticket form for the public site, and it is built from the same floating-label fields as TextField, so every form on the site looks and behaves alike. Each field checks itself when focus leaves it, and the whole form is checked again on submit with `TEDxStage.validateForm`. A broken field turns **amber** (`warn`) with a soft amber wash, its message appears under it with an icon, and the field shakes so it is obvious which one needs attention. Errors are never red, because red belongs to the brand and the one primary action. On a failed submit, a summary at the top lists every problem as a link, and focus moves to the first one. Once each problem is fixed, its message and its line in the summary disappear on their own. On success, `TEDxStage.reserve` turns the page into the confirmation described below.

**What you provide:** the fields you need, keeping it to name, email, mobile and at most two more, with real `autocomplete` values. Also provide a `validate` function for each field that returns a sentence or an empty string, the consent text, and the submit handler as a promise.

**The ending:** call `TEDxStage.reserve(form, promise, options)` on submit, and resolve the promise with `{ name, email, seat, reference }`. The sequence takes about three seconds:
1. The button shows that it is busy, and then turns green with "Seat reserved".
2. The form lifts away and a black stage opens in its place.
3. The spotlight strikes, a tick is drawn and the attendee is greeted by first name.
4. The ticket rises into the light, and the seat number is stamped onto the red stub as the confetti falls.
5. A band of light crosses the ticket, and then "Add to calendar" appears, which downloads a calendar file.

If the request fails, the form stays as it was with every answer intact, and a message asks the person to try again. The confirmation email is described under **Confirmation email**.

**Data validation in the demo**
- **Name:** required, needs a surname, and cannot contain numbers.
- **Email:** required, must have an @ and a domain, and flags common typos such as gmial.com.
- **Mobile:** required, 10 digits starting with 9, and a leading 0 or 63 is stripped for you.
- **Ticket type, "How did you hear", consent:** each must be answered before the seat is saved.

**Rules**
- Label every field, because placeholders are examples, not labels.
- Check a field when focus leaves it and again on submit, never on every keystroke, so people are not told off while still typing.
- Write each error as what to do next, in a full sentence: "Please include your surname, because the guest list is arranged by full name."
- Never ask for anything the event does not need. Consent is its own unticked checkbox.
- The submit label says what they get, such as "Reserve a seat" or "Get my ticket", and never "Submit".
- Always check the same rules again on the server, because anyone can skip the browser's checks.

**Reduced motion:** fields do not shake. Instead their amber outline pulses once, and there is no confetti or morph spring, and the confirmation fades in complete. Every state still changes.

```html
<div class="tx-frame" style="max-width:480px">
  <form id="f" novalidate style="display:grid;gap:18px">
    <p class="tx-sum" id="sum" role="alert" hidden></p>
    <div class="tx-tf" id="tf-name">
      <div class="tx-tf__box">
        <input class="tx-tf__input" id="name" autocomplete="name" required>
        <label class="tx-tf__label" for="name">Full name</label>
        <span class="tx-tf__tools"><button class="tx-tf__clear" type="button" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></span>
      </div>
      <p class="tx-hint">This name will be printed on your ticket and should match your identification.</p>
    </div>
    <div class="tx-tf" id="tf-email">
      <div class="tx-tf__box">
        <input class="tx-tf__input" id="email" type="email" autocomplete="email" required>
        <label class="tx-tf__label" for="email">Email address</label>
        <span class="tx-tf__tools"><span class="tx-tf__ok" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></span>
      </div>
      <p class="tx-hint">Your ticket and QR code will be sent to this address.</p>
    </div>
    <div class="tx-tf tx-tf--pre" id="tf-phone" data-float>
      <div class="tx-tf__box">
        <span class="tx-tf__pre" aria-hidden="true">+63</span>
        <input class="tx-tf__input" id="phone" type="tel" autocomplete="tel-national" placeholder="917 123 4567" required>
        <label class="tx-tf__label" for="phone" style="left:15px">Mobile number</label>
      </div>
      <p class="tx-hint">This number is used only on the event day, if the programme changes.</p>
    </div>
    <fieldset class="tx-fs" id="fs-ticket">
      <legend>Ticket type</legend>
      <div class="tx-rcards">
      <label class="tx-rcard"><input type="radio" name="ticket" value="Student"><span class="tx-rcard__t">Student</span><span class="tx-rcard__p">Free</span><span class="tx-rcard__d">A valid Ateneo ID is required on entry.</span><span class="tx-rcard__tick" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span></label>
      <label class="tx-rcard"><input type="radio" name="ticket" value="Guest"><span class="tx-rcard__t">Guest</span><span class="tx-rcard__p">PHP 350</span><span class="tx-rcard__d">For guests from outside the university.</span><span class="tx-rcard__tick" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span></label>
      </div>
    </fieldset>
    <div class="tx-field" id="fd-heard">
      <label for="heard">How did you hear about us?</label>
      <div id="heard-sel">
        <select id="heard" name="heard">
          <option value="">Choose one</option>
          <option value="instagram">Instagram</option>
          <option value="friend">A friend</option>
          <option value="org">Organisation or class</option>
          <option value="other">Other</option>
        </select>
      </div>
    </div>
    <label class="tx-check" id="consent"><input type="checkbox" required><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>I agree to the event privacy notice and consent to being photographed in the audience.</span></label>
    <div class="tx-switchrow">
      <div><span class="tx-switchrow__t" id="sw-l">Send a reminder the day before</span><p class="tx-hint" id="sw-h">You will receive one email, and your address will not be used for any other purpose.</p></div>
      <button class="tx-switch" type="button" role="switch" aria-checked="true" aria-labelledby="sw-l" aria-describedby="sw-h"></button>
    </div>
    <button class="tx-btn tx-btn--primary tx-btn--block" type="submit" id="go">Reserve a seat</button>
    <p class="tx-hint" style="text-align:center">Press Reserve a seat with the form empty to see every error at once.</p>
  </form>
  <div class="tx-row"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="see">See the confirmation</button>
  <span id="tools" class="tx-row" hidden><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="replay">Replay</button><button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="back">Return to the form</button></span></div>
</div>
<script>
var S = window.TEDxStage;
var fName = S.field('#tf-name', { emptyMessage: 'Please enter your full name as it should appear on your ticket.', validate: function (v) {
  v = v.trim(); if (!v) return 'Please enter your full name as it should appear on your ticket.';
  if (v.split(/\s+/).length < 2) return 'Please include your surname, because the guest list is arranged by full name.';
  return /[0-9]/.test(v) ? 'Please enter your name without numbers.' : '';
} });
var fEmail = S.field('#tf-email', { validate: function (v) {
  v = v.trim(); if (!v) return 'Please enter your email address, because your ticket will be sent to it.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Please enter a complete email address, such as name@example.com.';
  return /@(gmial|gmal|yaho|yahooo)\./i.test(v) ? 'Please check the spelling after the @ symbol, because it appears to contain an error.' : '';
} });
var ph = S.phone('#phone');
var fPhone = S.field('#tf-phone', { validate: function (v) { return v ? ph.check(v) : 'Please enter your mobile number, which is used only on the event day.'; } });
S.select('#heard-sel');
document.querySelector('.tx-switch').onclick = function () { this.setAttribute('aria-checked', this.getAttribute('aria-checked') !== 'true'); };
var form = S.validateForm('#f', {
  fields: [fName, fEmail, fPhone],
  groups: [
    { el: '#fs-ticket', message: 'Please select a ticket type.' },
    { el: '#heard-sel', message: 'Please indicate how you heard about the event.' },
    { el: '#consent', label: 'Privacy notice', message: 'Please agree to the privacy notice, because it is required for registration.' }
  ],
  summary: '#sum', noun: 'reserve your seat'
});
/* Replace the timer with the real request. It should resolve with what the server saved. */
function send() { return new Promise(function (r) { setTimeout(function () { r({ name: fName.input.value.trim(), email: fEmail.input.value.trim(), seat: 'B14', reference: 'ADMU-2714' }); }, 1200); }); }
var options = { when: 'Saturday, 17 April 2027, 1:00 PM', where: 'Leong Hall, Ateneo de Manila University', start: '2027-04-17T13:00:00+08:00', more: { label: 'View the programme', href: '#' } };
var ended = null, tools = document.getElementById('tools');
function finished(x) { ended = x; tools.hidden = false; document.getElementById('see').hidden = true; }
document.getElementById('f').onsubmit = function (e) {
  e.preventDefault();
  if (form.check()) S.reserve('#f', send(), options).then(finished, function () {});
};
/* These buttons belong to this preview only. */
document.getElementById('see').onclick = function () {
  S.reserve('#f', Promise.resolve({ name: 'Juan dela Cruz', email: 'juan@example.com', seat: 'B14', reference: 'ADMU-2714' }), Object.assign({ preview: true }, options)).then(finished);
};
document.getElementById('replay').onclick = function () { ended.replay(); };
document.getElementById('back').onclick = function () { ended.reset(); tools.hidden = true; document.getElementById('see').hidden = false; };
</script>
```

## Site footer

The site footer carries the wording and links that TED requires on the homepage of every TEDx event, so it should be used as it stands.

**What it includes**
- The "What is TEDx?" text, with our event name filled in.
- A visible link to the TEDx program at `https://www.ted.com/tedx`.
- The licence line: "This independent TEDx event is operated under license from TED."
- The logo on solid black, together with the site navigation.

**What you provide:** the links in the navigation. "About" must lead to the page with TED's "About TED" and "About TEDx" text, and "Sponsors" must lead to a separate page.

**Rules**
- Do not rewrite TED's text, even where its spelling or style differs from ours.
- The homepage shows the whole footer. Other pages may leave out the "What is TEDx?" section, but they keep the logo and the licence line together.
- Never add a sponsor's name or logo to the footer, because the footer appears on the homepage.

_Intentional addition: the portal has no public footer, so we designed this one to meet TED's requirements._

```html
<footer class="tx-foot"><div class="tx-foot__in">
  <section class="tx-foot__about" aria-labelledby="what-tedx">
    <h2 id="what-tedx">What is TEDx?</h2>
    <div style="display:grid;gap:14px">
      <p>In the spirit of ideas worth spreading, TED has created a program called TEDx. TEDx is a program of local, self-organized events that bring people together to share a TED-like experience. Our event is called TEDxAteneodeManilaU, where x = independently organized TED event. At our TEDxAteneodeManilaU event, TEDTalks video and live speakers will combine to spark deep discussion and connection in a small group. The TED Conference provides general guidance for the TEDx program, but individual TEDx events, including ours, are self-organized.</p>
      <p><a href="https://www.ted.com/tedx" target="_blank" rel="noopener">Visit the TEDx program</a></p>
    </div>
  </section>
  <div class="tx-foot__bar">
    <img class="tx-foot__logo" src="/_blob/abc10a5df8b03ed8197d6ffad0e1e175" width="2087" height="322" alt="TEDxAteneodeManilaU, x = independently organized TED event">
    <nav aria-label="Footer"><a href="#">Speakers</a><a href="#">Programme</a><a href="#">Venue</a><a href="#">About</a><a href="#">Sponsors</a><a href="#">Privacy</a></nav>
    <p class="tx-foot__line">This independent TEDx event is operated under license from TED.</p>
  </div>
</div></footer>
```

## Skeleton

A skeleton shows placeholders in the shape of the content that is on its way, while a soft spotlight sweeps across them every 1.7s.

It suits lists, cards, articles and forms, because people can see what is coming and nothing moves when it arrives.

**Rows in three sizes:** `.tx-skel__row` is 64px tall. Add `tx-skel__row--sm` for 48px and `tx-skel__row--lg` for 84px, together with the matching avatar, `tx-skel__av--sm` or `tx-skel__av--lg`.

**Shapes for any other layout:** combine `.tx-sk` blocks inside `.tx-skel`.

| Shape | Class |
|---|---|
| Line of text, or a thinner one | `tx-sk`, `tx-sk tx-sk--sm` |
| Heading | `tx-sk tx-sk--title` |
| Portrait or picture | `tx-sk tx-sk--media` |
| Form field | `tx-sk tx-sk--field` |
| Button | `tx-sk tx-sk--btn` |
| Status label | `tx-sk tx-sk--tag` |

Add `tx-skel--pad` to give the container padding, or `tx-skel--bare` to remove its background. `.tx-skel__grid` lays speaker cards out in columns.

**What you provide:** the skeleton, followed by the real content with the `hidden` attribute. Call `var sk = TEDxStage.skeleton(el, { label: 'Loading speakers' })`, then `sk.done(content)` once the data arrives. The helper waits 300ms before showing anything and keeps the skeleton for at least 500ms, so quick loads never flash. It also adds `role="status"` and the label.

**Rules:** match the height of the real layout, show no more than about six rows, and vary the line widths so the placeholder reads as text.

**Reduced motion:** the sweep is hidden, the shapes stay, and the content fades in.

```html
<div class="tx-frame">
  <div class="demo-sk">
    <div><p class="tx-cap">Small rows</p><div class="tx-skel" role="status" aria-label="Loading the list">
      <div class="tx-skel__row tx-skel__row--sm"><span class="tx-skel__av tx-skel__av--sm"></span><span class="tx-skel__lines"><i style="width:70%"></i><i></i></span></div>
      <div class="tx-skel__row tx-skel__row--sm"><span class="tx-skel__av tx-skel__av--sm"></span><span class="tx-skel__lines"><i style="width:85%"></i><i></i></span></div>
      <div class="tx-skel__row tx-skel__row--sm"><span class="tx-skel__av tx-skel__av--sm"></span><span class="tx-skel__lines"><i style="width:60%"></i><i></i></span></div>
    </div></div>
    <div><p class="tx-cap">Standard rows</p><div class="tx-skel" role="status" aria-label="Loading the list">
      <div class="tx-skel__row"><span class="tx-skel__av"></span><span class="tx-skel__lines"><i style="width:90%"></i><i></i></span></div>
      <div class="tx-skel__row"><span class="tx-skel__av"></span><span class="tx-skel__lines"><i style="width:72%"></i><i></i></span></div>
    </div></div>
    <div><p class="tx-cap">Large rows</p><div class="tx-skel" role="status" aria-label="Loading speakers">
      <div class="tx-skel__row tx-skel__row--lg"><span class="tx-skel__av tx-skel__av--lg"></span><span class="tx-skel__lines"><i style="width:75%"></i><i></i></span></div>
      <div class="tx-skel__row tx-skel__row--lg"><span class="tx-skel__av tx-skel__av--lg"></span><span class="tx-skel__lines"><i style="width:60%"></i><i></i></span></div>
    </div></div>
    <div><p class="tx-cap">Programme</p><div class="tx-skel" role="status" aria-label="Loading the programme"><div class="tx-skel__row"><span class="tx-sk" style="width:44px"></span><span class="tx-skel__lines"><i style="width:70%"></i><i></i></span><span class="tx-sk tx-sk--tag"></span></div><div class="tx-skel__row"><span class="tx-sk" style="width:44px"></span><span class="tx-skel__lines"><i style="width:85%"></i><i></i></span><span class="tx-sk tx-sk--tag"></span></div><div class="tx-skel__row"><span class="tx-sk" style="width:44px"></span><span class="tx-skel__lines"><i style="width:60%"></i><i></i></span><span class="tx-sk tx-sk--tag"></span></div></div></div>
    <div><p class="tx-cap">Article</p><div class="tx-skel tx-skel--pad" role="status" aria-label="Loading the article"><span class="tx-sk tx-sk--title"></span><span class="tx-sk"></span><span class="tx-sk" style="width:94%"></span><span class="tx-sk" style="width:98%"></span><span class="tx-sk" style="width:62%"></span></div></div>
    <div><p class="tx-cap">Form</p><div class="tx-skel tx-skel--pad" role="status" aria-label="Loading the form"><span class="tx-sk tx-sk--field"></span><span class="tx-sk tx-sk--field"></span><span class="tx-sk tx-sk--btn"></span></div></div>
    <div class="demo-wide"><p class="tx-cap">Speaker cards</p><div class="tx-skel tx-skel--bare" role="status" aria-label="Loading speakers"><div class="tx-skel__grid"><div><span class="tx-sk tx-sk--media"></span><span class="tx-sk" style="width:80%"></span><span class="tx-sk tx-sk--sm" style="width:55%"></span></div><div><span class="tx-sk tx-sk--media"></span><span class="tx-sk" style="width:80%"></span><span class="tx-sk tx-sk--sm" style="width:55%"></span></div><div><span class="tx-sk tx-sk--media"></span><span class="tx-sk" style="width:80%"></span><span class="tx-sk tx-sk--sm" style="width:55%"></span></div></div></div></div>
    <div class="demo-wide"><p class="tx-cap">From loading to loaded</p>
      <div id="slot"></div>
      <p style="margin:12px 0 0"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="again">Load again</button></p>
    </div>
  </div>
</div>
<template id="tpl"><div class="tx-skel"><div class="tx-skel__row"><span class="tx-sk" style="width:44px"></span><span class="tx-skel__lines"><i style="width:40%"></i><i style="width:30%"></i></span><span class="tx-sk tx-sk--tag"></span></div><div class="tx-skel__row"><span class="tx-sk" style="width:44px"></span><span class="tx-skel__lines"><i style="width:46%"></i><i style="width:26%"></i></span><span class="tx-sk tx-sk--tag"></span></div></div>
<ul class="tx-agenda" hidden><li><span class="tx-agenda__time">2:00<small>PM</small></span><div><p class="tx-agenda__what">Session one: Beginnings</p><p class="tx-agenda__who">Three talks, 18 minutes each</p></div><span class="tx-status">Up next</span></li><li><span class="tx-agenda__time">3:15<small>PM</small></span><div><p class="tx-agenda__what">Break</p><p class="tx-agenda__who">Coffee in the lobby</p></div><span class="tx-status">20 min</span></li></ul></template>
<script>
function load() {
  var slot = document.getElementById('slot');
  slot.replaceChildren(document.getElementById('tpl').content.cloneNode(true));
  var sk = window.TEDxStage.skeleton(slot.querySelector('.tx-skel'), { label: 'Loading the programme' });
  setTimeout(function () { sk.done(slot.querySelector('.tx-agenda')); }, 2400);
}
document.getElementById('again').onclick = load; load();
</script>
```

## SpeakerCard

The speaker card is a 4:5 portrait with the speaker's name, role and talk below it. At rest, the photo is black and white and slightly dark, as if the speaker is waiting in the wings. On hover or focus, a narrow spotlight cone falls on them, the photo warms to colour and scales to 1.06 over 900ms (`ease-stage`), the card lifts 4px and the talk title turns red.

**What you provide:** the photo, the name, the role and organisation, and the talk title. The photo is a real portrait cropped to head and shoulders, at least 800px tall, with no cutouts. The whole card is one link to the speaker's page.

**Rules:** nothing is placed on the photograph, because TED does not permit text, labels or logos on photos. The name is Inter 700 19px below the picture, and it stays the person's name as they write it. Never use stock photos or AI faces. Lay the cards out in a `repeat(auto-fit, minmax(148px, 1fr))` grid with a gap of 16 to 24px, and enter them with `data-tx-reveal="rise"` and a `--i` stagger.

**Reduced motion:** there is no scale or lift, but the colour change still happens.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

```html
<div class="tx-frame" style="grid-template-columns:repeat(auto-fit,minmax(148px,1fr))">
  <a class="tx-speaker" href="#" data-tx-reveal="rise" style="--i:0"><div class="tx-speaker__photo"><svg viewBox="0 0 160 200" aria-hidden="true"><rect width="160" height="200" fill="#2a2a2f"/><circle cx="80" cy="78" r="34" fill="#6d6d70"/><path d="M18 200c4-46 30-72 62-72s58 26 62 72z" fill="#55555a"/></svg></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker name</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">Talk title goes here</p></div></a>
  <a class="tx-speaker" href="#" data-tx-reveal="rise" style="--i:1"><div class="tx-speaker__photo"><svg viewBox="0 0 160 200" aria-hidden="true"><rect width="160" height="200" fill="#26262a"/><circle cx="84" cy="80" r="32" fill="#7a7a7d"/><path d="M22 200c6-44 30-70 62-70s56 26 60 70z" fill="#4c4c50"/></svg></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker name</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">Talk title goes here</p></div></a>
  <a class="tx-speaker" href="#" data-tx-reveal="rise" style="--i:2"><div class="tx-speaker__photo"><svg viewBox="0 0 160 200" aria-hidden="true"><rect width="160" height="200" fill="#2c2c30"/><circle cx="78" cy="76" r="35" fill="#68686b"/><path d="M14 200c6-48 32-74 64-74s58 26 64 74z" fill="#58585c"/></svg></div>
    <div class="tx-speaker__body"><p class="tx-speaker__name">Speaker name</p><p class="tx-speaker__role">Role, organisation</p><p class="tx-speaker__talk">Talk title goes here</p></div></a>
</div>
<script>
TEDxStage.reveal(document.body);
</script>
```

## StageLight

The stage light is the standard background of every principal moment: a black stage, one warm tungsten beam from above, drifting haze motes, a pool of light on the floor and the red carpet glow at the foot. It is the visual idea behind the whole brand, which is a single speaker, lit, with the audience in the dark.

**What you provide:** a positioned container with the `tx-stage` class and a height. Call `TEDxStage.stageLight(el, { haze, swing, rig, dim, pool, breathe, follow })`. Content sits on top, while the light sits at `z-index: -1` and is `aria-hidden`.

**Variations**
- **Steady** (default): use it for the public-site hero, sign-up and ticket pages.
- **Breathe**: the beam widens and brightens over 7s, which suits pages people sit on, such as a live-stream page or the countdown.
- **Swing + rig**: the lamp hangs from a rig and searches side to side over 6.5s while the pool follows. Use it only for "not found".
- **Dim**: the lamp flickers on a stepped curve and settles at 55%. Use it only for errors and offline.
- **Follow** (new): the beam, pool and carpet ease toward the pointer over 900ms. Use it on one hero per site at most, and only on laptops.

**Rules**
- The light always sits on `stage-black`, in both themes. Text on the stage uses `.tx-stage`'s own white ink.
- Use one stage light per viewport, and never put one under body copy longer than three lines.
- The light pauses itself when it is off screen.

**Reduced motion:** the beam and pool stand still and the haze is hidden.

```html
<div style="display:grid;gap:10px;padding:16px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="steady" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Steady: hero and sign-up ground</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="breathe" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Breathe: 7s, for long-lived pages</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="swing" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Swing with rig: searching (404)</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px"><div class="tx-stage" data-v="dim" style="height:170px;border-radius:var(--r-lg)"></div><figcaption class="tx-cap">Dim: a failing lamp (errors)</figcaption></figure>
  <figure style="margin:0;display:grid;gap:6px;grid-column:1/-1"><div class="tx-stage" data-v="follow" style="height:190px;border-radius:var(--r-lg);display:grid;place-items:center;cursor:crosshair"><p style="margin:0;font-family:var(--font-display);font-weight: 600;color:var(--ink-2)">Move the pointer across</p></div><figcaption class="tx-cap">Follow: the beam tracks the pointer on a spring (new)</figcaption></figure>
</div>
<script>
var S = window.TEDxStage;
document.querySelectorAll('[data-v]').forEach(function (el) {
  var v = el.dataset.v;
  S.stageLight(el, { haze: 6, breathe: v === 'breathe', swing: v === 'swing', rig: v === 'swing', dim: v === 'dim', pool: v !== 'dim', follow: v === 'follow' });
});
</script>
```

## Status

The status label is 26px tall, in Inter 600 13px that states where something stands. Its tones are `--live` (a red tint with a pulsing dot, for open now or on stage now), `--ok`, `--warn`, `--info`, neutral and `--line` (outlined).

**What you provide:** one to three words, plus either a 14px icon (stroke 2.2) or the dot.

**Rules:** colour never carries meaning alone, so there is always a word, and success and warning also have distinct icons. Danger is never a red fill, because red as a fill belongs to the primary button. The live dot pulses only while something really is live.

```html
<div class="tx-frame"><div class="tx-row">
  <span class="tx-status tx-status--live"><span class="tx-status__dot"></span>Registration open</span>
  <span class="tx-status tx-status--ok"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.6"/></svg>Confirmed</span>
  <span class="tx-status tx-status--warn"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>12 seats left</span>
  <span class="tx-status tx-status--info"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>Livestream, 2:00 PM</span>
  <span class="tx-status">Sold out</span>
  <span class="tx-status tx-status--line">Past event</span>
</div></div>
<script>

</script>
```

## Tabs

Tabs come in two kinds. The **segmented** kind (`.tx-tabs`) is a track on `fill-2` with a raised marker (`s4`, `e2`) that slides to the chosen tab on `spring-snappy`, and it suits two to four views of the same content (Morning / Afternoon). The **underline** kind (`.tx-utabs`) is a 2px red rule that grows from the centre, and it suits page sections.

**What you provide:** buttons with `role="tab"`, `aria-selected` and `aria-controls` pointing at `role="tabpanel"` elements. Call `TEDxStage.tabs(el)`, which wires up clicks, the Arrow, Home and End keys, panel visibility and the marker.

**Rules:** labels are one or two words, and there are never more than five tabs. Past that, use a select instead. The marker is placed without animation on first paint, which means nothing slides on load, and panels enter with a 6px rise.

```html
<div class="tx-frame">
  <div class="tx-tabs" role="tablist" aria-label="Day" id="t1"><span class="tx-tabs__pill" aria-hidden="true"></span>
    <button class="tx-tabs__tab" role="tab" aria-selected="true">Morning</button><button class="tx-tabs__tab" role="tab" aria-selected="false">Afternoon</button><button class="tx-tabs__tab" role="tab" aria-selected="false">Reception</button></div>
  <div class="tx-utabs" role="tablist" aria-label="Section" id="t2">
    <button class="tx-utabs__tab" role="tab" aria-selected="true" aria-controls="p1">Speakers</button><button class="tx-utabs__tab" role="tab" aria-selected="false" aria-controls="p2">Programme</button><button class="tx-utabs__tab" role="tab" aria-selected="false" aria-controls="p3">Venue</button></div>
  <div id="p1" role="tabpanel"><p style="margin:0;color:var(--ink-2)">Twelve speakers will present in a single afternoon.</p></div>
  <div id="p2" role="tabpanel" hidden><p style="margin:0;color:var(--ink-2)">Doors open at 1:00 PM, and the first talk begins at 2:00 PM.</p></div>
  <div id="p3" role="tabpanel" hidden><p style="margin:0;color:var(--ink-2)">Leong Hall, Ateneo de Manila University.</p></div>
</div>
<script>
TEDxStage.tabs('#t1'); TEDxStage.tabs('#t2');
</script>
```

## TextEffects

Three text animations for headlines and numbers: a scramble that resolves into a headline, a word that rolls in place inside a sentence, and an odometer for stats.

The scramble shows quiet grey glyphs that settle into the real letters from left to right, each letter coming into focus as it lands, and it takes about a second. The word roll swaps one word in a sentence, such as "ideas", "stories" and "voices", by lifting the old word out and the new one in, while the gap around it springs to the new width. It runs through the words twice, then rests on the first one. The odometer rolls each digit of a number to its value with a small stagger and keeps the commas still, so "1,200 people registered" reads cleanly the whole time.

**What you provide:** an element with the final text, then `TEDxStage.scramble(el, { ms })`, `TEDxStage.wordRoll(el, words, { ms, cycles })` or `TEDxStage.odometer(el, value)`. Call `odometer` again with a new value to roll to it, and call `replay()` on what `scramble` or `wordRoll` returns to play it again.

**Rules**
- Use one text effect per view, and only on a headline, a single word or a number.
- The real text is always available to screen readers through `aria-label` or hidden text, so the effect never hides the words.
- Keep the scramble glyphs grey and the landed letters in `ink`. The rolling word may use `accent-ink`, because red text is allowed where a red fill is not.
- Numbers use Inter with tabular figures, so the width never jumps while digits roll.
- Never loop forever. The word roll stops after two rounds and pauses while it is off screen.

**Reduced motion:** the headline appears whole, the word stays on the first choice, and numbers change without rolling.

_Intentional addition: the portal has no text effects like these, so we designed them for the public site._

```html
<div class="tx-frame" style="gap:24px">
  <div style="display:grid;gap:10px">
    <h2 class="tx-h" id="scr" style="font-size:clamp(28px,6vw,40px);line-height:1.05">The programme begins at 2:00 PM</h2>
    <p style="margin:0;color:var(--ink-2);font-size:18px">Come for the <span id="roll">ideas</span>, and stay for the people you meet in the lobby.</p>
  </div>
  <div class="tx-stats">
    <div class="tx-stat"><span class="tx-stat__n" id="o1">0</span><span class="tx-stat__l">people registered</span></div>
    <div class="tx-stat"><span class="tx-stat__n" id="o2">0</span><span class="tx-stat__l">talks in one afternoon</span></div>
    <div class="tx-stat"><span class="tx-stat__n" id="o3">0</span><span class="tx-stat__l">volunteers on the day</span></div>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="replay">Play it again</button>
    <button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" id="more">Add a sign-up</button>
  </div>
</div>
<script>
var S = window.TEDxStage;
var count = 1200;
var scr = S.scramble('#scr');
var roll = S.wordRoll('#roll', ['ideas', 'stories', 'voices'], { ms: 2400 });
function stats() { S.odometer('#o1', count); S.odometer('#o2', 8); S.odometer('#o3', 46); }
stats();
document.getElementById('replay').onclick = function () {
  scr.replay(); roll.replay();
  ['#o1', '#o2', '#o3'].forEach(function (s) { var el = document.querySelector(s); el.removeAttribute('data-shape'); });
  stats();
};
document.getElementById('more').onclick = function () { count += 1; S.odometer('#o1', count); };
</script>
```

## TextField

A text field with a label that sits inside the box and rises out of the way when you type, so the form stays calm and compact.

The label floats up and shrinks on `spring-snappy` when the field has focus or a value. A clear button appears once there is text, an email field shows a soft green tick once the address looks right, and a mobile field keeps a fixed +63 and formats the number as you type. The textarea grows with its content, and its counter turns amber near the limit and nudges if you go over. Errors are amber and appear only after you leave a field, so nobody is scolded mid-word.

**What you provide:** a `.tx-tf` wrapper with a `.tx-tf__box` that holds the `.tx-tf__input`, then the `.tx-tf__label` after it, and optional `.tx-tf__tools` for a clear button, a show toggle or the tick. Add a `.tx-hint` under the box. Then call `TEDxStage.field(wrapper, { validate, emptyMessage })`, `TEDxStage.counter(textarea, { max })` and `TEDxStage.phone(input)`, whose `check()` you can pass to `validate`.

**Rules**
- The label is the field's name, while the hint answers the question the field raises in one full sentence.
- Errors say what to do next, such as "Please enter your full name as it should appear on your ticket." They show after blur, then clear the moment the value is fixed.
- Use the "Show" toggle for access codes and other short secrets, and never for a real password on the public site.
- Give every field a real `autocomplete` value, and keep the +63 outside the input, so people type only the 10 digits.
- Focus turns the border to `ink`, never red, and the caret is the only red in a field.

**Reduced motion:** the label moves without the spring, the clear button and tick fade instead of popping, and nothing nudges.

_Intentional addition: the portal has no floating-label field, so we designed this for the public site._

```html
<div class="tx-frame" style="max-width:460px">
  <form id="f" novalidate style="display:grid;gap:16px">
    <div class="tx-tf" id="tf-name">
      <div class="tx-tf__box">
        <input class="tx-tf__input" id="name" autocomplete="name" required>
        <label class="tx-tf__label" for="name">Full name</label>
        <span class="tx-tf__tools"><button class="tx-tf__clear" type="button" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button></span>
      </div>
      <p class="tx-hint">This name will be printed on your ticket and should match your identification.</p>
    </div>
    <div class="tx-tf" id="tf-email">
      <div class="tx-tf__box">
        <input class="tx-tf__input" id="email" type="email" autocomplete="email" required>
        <label class="tx-tf__label" for="email">Email address</label>
        <span class="tx-tf__tools"><span class="tx-tf__ok" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M5 12.5l4.5 4.5L19 7.5"/></svg></span></span>
      </div>
      <p class="tx-hint">Your ticket will be sent to this address.</p>
    </div>
    <div class="tx-tf tx-tf--pre" id="tf-phone" data-float>
      <div class="tx-tf__box">
        <span class="tx-tf__pre" aria-hidden="true">+63</span>
        <input class="tx-tf__input" id="phone" type="tel" placeholder="917 123 4567">
        <label class="tx-tf__label" for="phone" style="left:15px">Mobile number</label>
      </div>
      <p class="tx-hint">This number is used only on the event day, if the programme changes.</p>
    </div>
    <div class="tx-tf" id="tf-code">
      <div class="tx-tf__box">
        <input class="tx-tf__input" id="code" type="password" autocomplete="off" spellcheck="false">
        <label class="tx-tf__label" for="code">Access code</label>
        <span class="tx-tf__tools"><button class="tx-tf__show" type="button" aria-label="Show access code">Show</button></span>
      </div>
      <p class="tx-hint">This code is held by your organisation's representative and applies to reserved group seating.</p>
    </div>
    <div class="tx-tf" id="tf-why">
      <div class="tx-tf__box">
        <textarea class="tx-tf__input" id="why" rows="3"></textarea>
        <label class="tx-tf__label" for="why">Why do you want to attend?</label>
      </div>
      <div class="tx-tf__meta"><p class="tx-hint">This is optional, although it assists us in planning the programme.</p><p class="tx-tf__count"></p></div>
    </div>
    <button class="tx-btn tx-btn--primary tx-btn--block" type="submit" id="go">Reserve a seat</button>
  </form>
</div>
<script>
var S = window.TEDxStage;
var fName = S.field('#tf-name', { emptyMessage: 'Please enter your full name as it should appear on your ticket.' });
var fEmail = S.field('#tf-email', { emptyMessage: 'Please enter your email address, because your ticket will be sent to it.' });
var ph = S.phone('#phone');
var fPhone = S.field('#tf-phone', { validate: function (v) { return ph.check(v); } });
var fCode = S.field('#tf-code', { validate: function (v) { return v && v.length < 6 ? 'Access codes are 6 letters or more, so check the one your org leader sent.' : ''; } });
var fWhy = S.field('#tf-why');
var count = S.counter('#why', { max: 280 });
document.getElementById('f').onsubmit = function (e) {
  e.preventDefault();
  var ok = [fName, fEmail, fPhone, fCode].map(function (f) { return f.validate(); });
  if (count.over()) { ok.push(false); S.nudge(document.querySelector('.tx-tf__count')); }
  var first = ok.indexOf(false);
  if (first > -1) { [fName, fEmail, fPhone, fCode, fWhy][first].input.focus(); return; }
  S.morph(document.getElementById('go'), new Promise(function (r) { setTimeout(r, 1100); }), { doneLabel: 'Seat reserved' });
};
</script>
```

## Ticket

The ticket is the confirmation that appears once a sign-up succeeds: a raised card with two punched notches and a perforated red stub carrying the seat. It drops in from 24px below with a slight tilt that straightens over 900ms on `ease-stage`.

**What you provide:** the name, the date and time, the venue, and the seat or ticket code. If there is a QR code, put it on the main part at no less than 160px, with a "Save to phone" action under the ticket.

**Rules:** the stub is the one red fill on this view, so the actions under it are secondary or quiet. Do not drop it in twice.

**Reduced motion:** the ticket fades in, with no drop or tilt.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._

```html
<div class="tx-frame" style="max-width:460px">
  <div class="tx-ticket is-new" id="tk">
    <div class="tx-ticket__main"><span class="tx-cap">Your seat is reserved</span><strong style="font-family:var(--font-display);font-size:20px;letter-spacing:-0.02em">Juan dela Cruz</strong><span style="color:var(--ink-2);font-size:14px">Saturday, 17 April 2027, 1:00 PM</span><span style="color:var(--muted);font-size:13px">Leong Hall, Ateneo de Manila University</span></div>
    <div class="tx-ticket__stub" aria-label="Seat B 14"><span><small>SEAT</small><b>B14</b></span></div>
  </div>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Replay</button>
</div>
<script>
document.querySelector('[data-replay]').onclick = function () { var t = document.getElementById('tk'); t.classList.remove('is-new'); void t.offsetWidth; t.classList.add('is-new'); };
</script>
```

## TimePicker

The time picker comes in two forms: a grid of time slots for choosing a shift, and a compact time field you can type into or pick from a list.

In the slot grid, each time is a bordered cell, and the selected one is marked by an `inverse` fill that slides between choices on `spring-snappy`. A full slot stays in place but is struck through, with an amber "Full" tag, so people can see the shift exists and is taken. In the time field, the hour, minute and AM or PM are separate segments: you can type "930p" straight through, or move with the arrow keys. The clock button opens a list in 15-minute steps that scrolls the chosen time into the middle when it opens.

**What you provide:** for slots, a `role="radiogroup"` of `.tx-pk-slot` buttons with `role="radio"` and `data-value`, then `TEDxStage.timeSlots(el, { onChange })`. For the field, an empty `div` with `aria-labelledby`, then `TEDxStage.timeField(el, { step, onChange })`, where `onChange(minutes, label)` gets minutes after midnight and a label such as "1:15 PM".

**Rules**
- Always show "Manila time (UTC+8)" in the helper text, because guests and speakers may join from abroad.
- Write times as "2:00 PM", with the minutes, a space and capital AM or PM.
- Never hide a full slot, because a missing time makes people think the schedule is wrong. Disable it and say "Full".
- The slots are a radio group, so arrow keys move and choose at once. The segments are `spinbutton`s, so Up and Down change the value, Left and Right move between them, and A or P sets the half of the day.

**Reduced motion:** the selection marker jumps instead of sliding, and the digits change without rising.

_Intentional addition: the portal has no time picker, so we designed this for the public site._

```html
<div class="tx-frame">
  <div class="demo">
    <div class="tx-field">
      <span class="tx-label" id="ls">Your volunteer shift on 17 April</span>
      <div id="slots" role="radiogroup" aria-labelledby="ls" aria-describedby="hs">
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="08:00"><span class="tx-pk-slot__t">8:00 AM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="true" data-value="09:00"><span class="tx-pk-slot__t">9:00 AM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="10:00"><span class="tx-pk-slot__t">10:00 AM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" aria-disabled="true" data-value="11:00"><span class="tx-pk-slot__t">11:00 AM</span><span class="tx-pk-slot__tag">Full</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="12:00"><span class="tx-pk-slot__t">12:00 PM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="13:00"><span class="tx-pk-slot__t">1:00 PM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="14:00"><span class="tx-pk-slot__t">2:00 PM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="15:00"><span class="tx-pk-slot__t">3:00 PM</span></button>
        <button type="button" class="tx-pk-slot" role="radio" aria-checked="false" data-value="16:00"><span class="tx-pk-slot__t">4:00 PM</span></button>
      </div>
      <p class="tx-hint" id="hs">All shifts are in Manila time (UTC+8), and each one runs for two hours.</p>
      <p class="said" id="so" aria-live="polite"></p>
    </div>
    <div class="tx-field">
      <span class="tx-label" id="lt">Arrival time</span>
      <div id="tf" aria-labelledby="lt" aria-describedby="ht"></div>
      <p class="tx-hint" id="ht">Type a time or choose one from the list, and keep it in Manila time (UTC+8).</p>
      <p class="said" id="to" aria-live="polite"></p>
    </div>
  </div>
</div>
<script>
var S = window.TEDxStage;
function end(v) { var h = +v.slice(0, 2) + 2; return ((h % 12) || 12) + ':00 ' + (h >= 12 ? 'PM' : 'AM'); }
function say(v, btn) { document.getElementById('so').innerHTML = 'You are registered for the <b>' + btn.querySelector('.tx-pk-slot__t').textContent + '</b> shift, which ends at ' + end(v) + '.'; }
var slots = S.timeSlots('#slots', { onChange: say });
say('09:00', document.querySelector('[data-value="09:00"]'));
S.timeField('#tf', { step: 15, onChange: function (mins, label) {
  document.getElementById('to').innerHTML = mins < 13 * 60 ? 'You will arrive at <b>' + label + '</b>, before the doors open at 1:00 PM.' : 'You will arrive at <b>' + label + '</b>, after the doors open at 1:00 PM.';
} });
</script>
```

## TitleSequence

The title sequence is the opener the portal plays while it loads, and the public site should play it on the first visit to the home page. It reads as a stage at curtain-up. Letterbox bars part like a shutter, a spotlight strikes from above with one flicker and a warm floor pool grows. The logo then comes into focus from a blur while a soft mask wipes it on left to right, and finally a red bloom breathes behind the x as a glint crosses the logo every 4.8 seconds.

**What you provide:** a container with a height, which the sequence fills, and optionally a `mode`. Call `TEDxStage.boot(el, { mode: 'full' | 'short' })`.

**Beats (full):** first, the bars part over 1000ms on `ease-shutter`, starting at 250ms. The beam strikes at 400ms and lasts 1100ms, and the pool of light follows at 550ms over 1200ms. At the same moment, the logo comes into focus over 1000ms while its wipe runs 950ms, and the bloom starts at 770ms and lasts 900ms. After that, three loops keep the stage alive: breathe (5.2s), push (9s, scale 1.03) and glint (4.8s).

**When**
- Play `full` on the first visit only. Store a flag (`localStorage['tedx-intro-seen']`) and play `short` after that, which skips the bars and uses a 520ms focus.
- Never play it on every route change, and never block content for longer than 1.7s. Fade the whole stage out over 420ms (`cubic-bezier(0.4,0,0.2,1)`) while the mark scales to 1.06.
- Pause on `visibilitychange`, and wait for the logo to decode before starting, so it never plays on a blank image.

**Reduced motion:** a still frame fades up, and only the beam breathes. There are no bars, wipe, push or glint.

```html
<div style="display:grid;gap:12px;padding:16px">
  <div class="tx-row"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-mode="full">Full (1.7s)</button><button class="tx-btn tx-btn--quiet tx-btn--sm" type="button" data-mode="short">Short (0.8s)</button></div>
  <div id="boot" style="height:240px;border-radius:var(--r-xl);overflow:hidden"></div>
</div>
<script>
var S = window.TEDxStage, host = document.getElementById('boot');
function run(mode) { host.className = ''; S.boot(host, { mode: mode }); }
run('full');
document.querySelectorAll('[data-mode]').forEach(function (b) { b.onclick = function () { run(b.dataset.mode); }; });
</script>
```

## Toast

The toast is a dark bar with 12px corners (`toast-bg`, dark in both themes, `e4`) that springs up 14px from the bottom on `spring-snappy`, stays 4 seconds and then slips away. It sits at the bottom of the screen on phones and at the bottom right (400px) on laptops.

**What you provide:** one sentence that confirms what just happened and, optionally, one action ("Undo", "View"). Call `TEDxStage.toast(message, { action, onAction })`.

**Rules:** use toasts only for confirmations, since errors that need a fix stay next to what caused them. Never show a toast on page load. One at a time is best, and there should never be more than three.

For typed toasts (success, info, warning, loading and promise) and a stack of up to three that you can swipe away, see Toaster, which this call now runs through.

```html
<div class="tx-frame"><div class="tx-row">
  <button class="tx-btn tx-btn--secondary" type="button" id="t1">Copy the event link</button>
  <button class="tx-btn tx-btn--quiet" type="button" id="t2">Add to calendar</button>
</div></div>
<script>
var S = window.TEDxStage;
document.getElementById('t1').onclick = function () { S.toast('The link is copied, so you can share it anywhere.'); };
document.getElementById('t2').onclick = function () { S.toast('Added to your calendar.', { action: 'Undo' }); };
</script>
```

## Toaster

The toaster shows short, typed messages that stack at the bottom of the screen and confirm what just happened.

Each toast carries an icon and a word for its type, so the meaning never rests on colour alone. A new toast rises 28px out of a soft blur on `spring-snappy`, and up to three stay visible, with older ones tucked behind and scaled down. When you hover or focus the stack, it spreads out and every timer pauses, and you can drag any toast sideways, by touch or with a mouse, to send it away. A loading toast keeps its place and morphs into its result, so the spinner gives way to a drawn tick or an amber mark.

**What you provide:** one full sentence that says what is now true, plus an optional action ("View ticket", "Undo"). Call `TEDxStage.toaster.success(message, { action, onAction, close, ms })`, or use `.info`, `.warn` and `.error` in the same way. For work in progress, `const t = TEDxStage.toaster.loading(message)` returns `t.done(message)` and `t.fail(message)`, and `TEDxStage.toaster.promise(promise, { loading, success, error })` does the same for a promise. The older `TEDxStage.toast(message, { action, onAction, ms })` still works, and it now joins the same stack.

**Rules**
- Use toasts for confirmations and light notes. An error that needs a fix stays next to the field that caused it.
- Success says "Done" in green, info says "Information" in blue, a warning says "Check this" in amber, and a failure says "Not completed" in amber, because errors are never red.
- A toast stays 4 seconds, or 6 seconds when it has an action or a warning. Warnings and failures also get a close button.
- Never show a toast on page load, and never stack more than three, since older ones wait behind the third.
- The stack sits full width at the bottom on phones and at the bottom right (380px) on laptops, and it lives in the top layer so a dialog never hides it.

**Reduced motion:** toasts fade in and out in place, the spinner becomes a still ring, and the stack spreads without sliding.

_Intentional addition: the portal has no typed or stacking toaster, so we designed this for the public site._

```html
<div class="tx-frame">
  <p class="tx-cap">Try each type, then hover the stack to spread it out, or drag a toast sideways to dismiss it.</p>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="ok">Save a seat</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="info">Show a note</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="warn">Show a warning</button>
  </div>
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="load">Save a shift</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="prom">Check the waitlist</button>
    <button class="tx-btn tx-btn--quiet" type="button" id="plain">Copy the event link</button>
  </div>
</div>
<script>
var S = window.TEDxStage, T = S.toaster, n = 0;
document.getElementById('ok').onclick = function () {
  T.success('Your seat is reserved, and your ticket has been sent by email.', { action: 'View ticket', onAction: function () { T.info('Your ticket opens in a new tab on the real site.'); } });
};
document.getElementById('info').onclick = function () { T.info('Doors open at 1:00 PM, so you have time to find a seat before the first talk.'); };
document.getElementById('warn').onclick = function () { T.warn('Only 12 seats are left in Leong Hall, so we hold each one for 15 minutes.'); };
document.getElementById('load').onclick = function () {
  var t = T.loading('Saving your volunteer shift now.');
  setTimeout(function () { t.done('Your shift is confirmed for 1:00 PM to 4:00 PM.'); }, 1600);
};
document.getElementById('prom').onclick = function () {
  var ok = n++ % 2 === 0;
  T.promise(new Promise(function (res, rej) { setTimeout(ok ? res : rej, 1500); }), {
    loading: 'Checking the waitlist.',
    success: 'A seat has become available and will be held for you for 15 minutes.',
    error: 'The waitlist could not be reached. Please try again in one minute.'
  }).catch(function () {});
};
document.getElementById('plain').onclick = function () { S.toast('Link copied, so you can share it anywhere.'); };
</script>
```
