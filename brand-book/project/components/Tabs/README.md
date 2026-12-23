# Tabs

Tabs come in two kinds. The **segmented** kind (`.tx-tabs`) is a track on `fill-2` with a raised marker (`s4`, `e2`) that slides to the chosen tab on `spring-snappy`, and it suits two to four views of the same content (Session one / Session two). The **underline** kind (`.tx-utabs`) is a 2px red rule that grows from the centre, and it suits page sections.

**What you provide:** buttons with `role="tab"`, `aria-selected` and `aria-controls` pointing at `role="tabpanel"` elements. Call `TEDxStage.tabs(el)`, which wires up clicks, the Arrow, Home and End keys, panel visibility and the marker.

**Rules:** labels are one or two words, and there are never more than five tabs. Past that, use a select instead. The marker is placed without animation on first paint, which means nothing slides on load, and panels enter with a 6px rise.

**Keyboard:** the left and right arrow keys move between tabs, and Tab moves on to the panel.
