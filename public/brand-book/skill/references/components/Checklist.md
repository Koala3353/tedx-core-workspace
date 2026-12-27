# Checklist

A checklist breaks one task into steps that take minutes. Ticking a step draws a line through it, and the count and the bar follow.

**What you provide:** real checkboxes in a `.tx-todo`, an element with `data-count` and the bar. Call `TEDxStage.checklist(el, { onChange })`, and save each change in `onChange(box, { done, total })`.

**Rules**
- Each step starts with a verb and fits on one line where possible.
- Keep to about eight steps. Longer work deserves tasks of its own.
- Finished steps stay in place, so nobody loses track of what was done.

**Reduced motion:** the bar and the line change without sliding.

## Working markup

```html
<div class="tx-frame" style="width:100%;max-width:520px;box-sizing:border-box"><div class="tx-todo" id="todo">
  <div class="tx-todo__head"><span data-count role="status">1 of 4 done</span><span class="tx-todo__bar" aria-hidden="true"><i></i></span></div>
  <ul><li><label class="tx-check"><input type="checkbox" checked><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span class="tx-todo__t"><span>Measure the loading dock</span></span></label></li><li><label class="tx-check"><input type="checkbox"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span class="tx-todo__t"><span>Ask the venue about side doors</span><small>The office is open until 5:00 PM.</small></span></label></li><li><label class="tx-check"><input type="checkbox"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span class="tx-todo__t"><span>Mark the wheelchair spaces</span></span></label></li><li><label class="tx-check"><input type="checkbox"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span class="tx-todo__t"><span>Send the plan to Stage Management</span></span></label></li></ul></div></div>
<script>TEDxStage.checklist('#todo');</script>
```
