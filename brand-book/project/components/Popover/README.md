# Popover

Popovers float small panels next to the control that opened them, and this set covers an anchored popover, a tooltip and a dropdown menu.

Each one scales from 0.96 and moves 6px away from its anchor into focus on `spring-snappy`, with its transform origin on the anchor. Positioning flips to the other side when the panel would leave the screen, and it is clamped 8px from every edge, so it never overflows a phone. The tooltip waits about half a second before it appears, but once it is showing it glides and resizes from one icon to the next. The menu has a highlight that slides between items, and it supports arrow keys, Home, End and type-ahead.

**What you provide:** a trigger button and a `.tx-float` panel. Call `TEDxStage.popover(trigger, panel, { placement })` for a panel with its own content, where placement is `bottom-start`, `top`, `right-end` and so on. Give icon buttons `data-tip="Save talk"` and call `TEDxStage.tooltip(root)` once for the group. For a menu, fill a `.tx-float.tx-menu` with `<button class="tx-menu__item" role="menuitem" data-value>` items and call `TEDxStage.menu(trigger, menuEl, { onSelect })`.

**Rules**
- A tooltip only names or explains a control in a few words. Anything people need to act on belongs in a popover.
- A popover closes on Escape, on a click outside and when focus leaves it, and focus then returns to the trigger.
- Menu items start with a verb, and a destructive or reporting item sits last, after a separator, in amber.
- Tooltips never appear on touch, because the icon buttons already carry an accessible name.
- Panels live in the top layer, so a dialog, sheet or clipped card never cuts them off.

**Keyboard:** Enter opens a popover or a menu, and Escape closes it and returns to its button. In a menu, the arrow keys, Home, End and the first letter move between items. A tooltip appears on focus as well as on hover.

**Reduced motion:** every panel fades in place, and the menu highlight jumps rather than slides.

_Intentional addition: the portal has no popover, tooltip or dropdown menu, so we designed these for the public site._
