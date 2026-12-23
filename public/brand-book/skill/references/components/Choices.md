# Choices

Checkbox rows, selectable radio cards, a segmented control and a switch row for the choices people make while signing up.

Every group sits in a `fieldset` with a `legend`, so a screen reader hears the question before the options. Checking a box draws the tick and softly highlights the whole row. A radio card takes an `inverse` ring when chosen, and its check pops in on `spring-pop`. The segmented control is a pair of real radios with a marker that slides on `spring-snappy`, and the switch row reuses `.tx-switch`. Because the cards and segments are native radios, the arrow keys move between them with no extra script.

**What you provide:** a `fieldset.tx-fs` with a `legend`, then `.tx-checks` holding `.tx-check` labels, `.tx-rcards` holding `label.tx-rcard` with a radio inside, or a `.tx-seg` of labelled radios. Call `TEDxStage.segmented(el)` for the sliding marker. A switch row is a `.tx-switchrow` with a text block and a `.tx-switch` that you toggle with `aria-checked`.

**Rules**
- Chosen states use `inverse` or `ok`, never a red fill, because the one red thing on the form is the submit button.
- The legend asks the question in sentence case, and each option is a short label with one line of detail under it.
- Use radio cards for two to four options that need a price or a sentence each, and a segmented control for two or three short words.
- Never preselect a choice that costs money or shares data. The switch for emails starts off.
- Keep each row and card at least 48px tall, so they are easy to tap.

**In a form:** checkboxes and radio cards are native inputs, so give them a `name`. For the switch, call `TEDxStage.toggle(button, { name })`, which sends `yes` when it is on and nothing when it is off.

**Keyboard:** Tab moves between groups, the arrow keys move within radio cards and the segmented control, and Space ticks a checkbox or flips the switch.

**Reduced motion:** the tick and ring still appear, but the pop and slide are instant.

_Intentional addition: the portal has no radio cards or segmented radios, so we designed these for the public site._

## Working markup

```html
<div class="tx-frame" style="max-width:560px;gap:28px">
  <fieldset class="tx-fs">
    <legend>Talks of interest</legend>
    <p class="tx-hint">You may select more than one, and every choice is submitted with the form.</p>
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
      <label class="tx-rcard"><input type="radio" name="ticket" value="Guest"><span class="tx-rcard__t">Guest</span><span class="tx-rcard__p">₱000</span><span class="tx-rcard__d">For guests from outside the university.</span><span class="tx-rcard__tick" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span></label>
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
S.toggle('.tx-switch', { name: 'notify' });
</script>
```
