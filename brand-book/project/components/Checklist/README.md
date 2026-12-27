# Checklist

A checklist breaks one task into steps that take minutes. Ticking a step draws a line through it, and the count and the bar follow.

**What you provide:** real checkboxes in a `.tx-todo`, an element with `data-count` and the bar. Call `TEDxStage.checklist(el, { onChange })`, and save each change in `onChange(box, { done, total })`.

**Rules**
- Each step starts with a verb and fits on one line where possible.
- Keep to about eight steps. Longer work deserves tasks of its own.
- Finished steps stay in place, so nobody loses track of what was done.

**Reduced motion:** the bar and the line change without sliding.
