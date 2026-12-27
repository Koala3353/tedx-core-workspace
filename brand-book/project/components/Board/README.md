# Board

A board shows work by stage, so a committee can see at a glance what is stuck. Each card carries the task, the person and the date.

**What you provide:** a `.tx-lanes` with one section for each stage. Every task is a `li.tx-tcard` with a link that covers the card, a menu button and one line of detail. Open the menu with `TEDxStage.menu()`, and move the card once your own request succeeds.

**Rules**
- Moving uses a menu, because dragging is hard on a phone and impossible with a keyboard. Dragging may be added, but never as the only way.
- Keep to three or four stages, and name them in plain words.
- A late date is amber and says how late it is.
- On phones the stages stack, with "To do" first.
- When a stage is empty, say so with `.tx-lanes__none`.
