# Tabs

Tabs switch between views of the same page. A 2px line marks the chosen tab and grows from its centre.

**What you provide:** a `.tx-utabs` with `role="tablist"`, and buttons with `role="tab"`, `aria-selected` and `aria-controls` that point at `role="tabpanel"` elements. Call `TEDxStage.tabs(el)`, which wires up clicks, the keyboard and the panels.

**Rules:** labels are one to three words, and there are never more than five tabs. Past that, use a **Select** instead. On narrow phones the row scrolls sideways.

**Keyboard:** the arrow keys, Home and End move between tabs, and Tab moves on to the panel.
