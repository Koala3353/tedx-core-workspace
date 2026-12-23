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
