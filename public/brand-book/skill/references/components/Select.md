# Select

The select family covers three ways to choose from a list: a custom select, a searchable combobox and a multi-select tag input.

The custom select is built over a real `<select>`, so the form still submits the value. It opens a list that springs out of the field, each option can carry a one-line description, and the chosen option gets a check that pops in. Typing a letter jumps to the first option that starts with it. The combobox filters as you type, shows the matching part of each name in `ink` while the rest goes `muted`, and says so in a full sentence when nothing matches. The tag input turns each pick into a chip that pops in on `spring-pop` and shrinks away when removed, and Backspace in the empty input removes the last chip. A counter, such as "2 of 3 selected", sits under the field, and a polite live message reads out each change.

**What you provide:** for the select, a `div` around a `<select>` with a `<label for>`, then `TEDxStage.select(div, { onChange })`. Put descriptions in `data-desc` on each `<option>`, and use an empty first option as the placeholder. For the combobox, a `div` around a `.tx-input` with a `<label for>`, then `TEDxStage.combobox(div, { options, noun, strict })`, where `strict` accepts only names in the list. For tags, the same markup with `TEDxStage.tags(div, { options, max, noun, text })`, where `noun` is the singular and plural word used in the messages.

**Rules**
- Use the plain select for up to about seven options, the combobox when the list is long, and tags only when people may pick more than one.
- Keep descriptions to one sentence that helps someone choose, such as what to bring to the door.
- When a limit is reached, say what to do next ("remove one before you add another"), and never just grey everything out.
- Focus stays in the field while the list is open, and `aria-activedescendant` points to the highlighted option. Escape closes the list, and pressing it again in the combobox clears the text.

**In a form:** pass `name` and the answer is submitted with the form. Pass `required`, `disabled`, `emptyMessage` or `validate(value)` as well when you need them. A form reset restores the first value, and the helper returns `value`, `set()`, `reset()`, `disable()`, `validate()` and `destroy()`. The plain select and the combobox submit through their own native field, while tags send one entry for each choice. The select also follows its native field, so changing its value, options or disabled state in your own code is enough.

**Keyboard:** the up and down arrow keys open the list and move through it, Enter selects, and Escape closes it. In the plain select, typing jumps to a match. In the tag input, Backspace removes the last chip.

**Reduced motion:** the lists fade in without scaling, and chips and checks appear without the spring.

_Intentional addition: the portal has no custom select, combobox or tag input, so we designed this for the public site._

**A dropdown of checkboxes** (`.tx-multi`) suits two to six answers that people change often, such as where an alert goes. Place real checkboxes in `.tx-multi__list` and call `TEDxStage.multiChoice(el, { empty, all, onChange })`. The closed button states what is chosen, and the list stays open while people choose.

## Working markup

```html
<div class="tx-frame" style="max-width:460px">
  <div class="tx-field">
    <label for="tt">Ticket type</label>
    <div id="sel">
      <select id="tt" name="ticket">
        <option value="">Choose a ticket type</option>
        <option value="student" data-desc="Please bring your school ID, because it is checked on entry.">Student</option>
        <option value="staff" data-desc="Please register with your Ateneo email address.">Ateneo staff</option>
        <option value="guest" data-desc="For guests from outside the university.">Guest</option>
      </select>
    </div>
  </div>
  <div class="tx-field">
    <label for="sc">School or organisation</label>
    <div id="cbx"><input class="tx-input" id="sc" placeholder="Start typing the name" aria-describedby="sch"></div>
    <p class="tx-hint" id="sch">If your institution is not listed, please enter its full name.</p>
  </div>
  <div class="tx-field">
    <label for="tg">Preferred talks</label>
    <div id="tags"><input class="tx-input" id="tg" aria-describedby="tgh"></div>
    <p class="tx-hint" id="tgh">Select up to three talks, and a reminder will be sent before each one begins.</p>
  </div>
  <div class="tx-field">
    <span class="tx-label" id="mcl">Send deadlines to</span>
    <div class="tx-multi" id="mc"><button class="tx-pk-trigger" type="button" aria-labelledby="mcl mcv"><span class="tx-pk-trigger__val" id="mcv"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
      <div class="tx-float tx-multi__list" aria-labelledby="mcl"><label class="tx-check"><input type="checkbox" name="send" value="email" checked><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span>Email</label><label class="tx-check"><input type="checkbox" name="send" value="telegram"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span>Telegram</label><label class="tx-check"><input type="checkbox" name="send" value="device" checked><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span>Device</label></div></div>
  </div>
</div>
<script>
var S = window.TEDxStage;
S.select('#sel');
S.multiChoice('#mc', { empty: 'Only in the app', all: 'Everywhere' });
S.combobox('#cbx', { name: 'school', noun: ['school', 'schools'], options: [
  'Ateneo de Manila University', 'University of the Philippines Diliman', 'De La Salle University', 'University of Santo Tomas',
  'Mapúa University', 'Far Eastern University', 'Polytechnic University of the Philippines', 'University of Asia and the Pacific',
  'Adamson University', 'Miriam College', 'Pamantasan ng Lungsod ng Maynila', 'Ateneo de Davao University',
  'Silliman University', 'University of San Carlos', 'Xavier University', 'Lyceum of the Philippines University'
] });
S.tags('#tags', { name: 'talks', max: 3, noun: ['talk', 'talks'], listLabel: 'Selected talks', options: [
  'Designing calmer cities', 'What rice farmers know about risk', 'The quiet power of public libraries', 'Learning to code at 60',
  'Why Manila floods, and what helps', 'Music as memory', 'Small kitchens, big ideas', 'Reading the jeepney map'
] });
</script>
```
