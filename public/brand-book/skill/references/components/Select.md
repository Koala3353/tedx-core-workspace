# Select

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

## Working markup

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
