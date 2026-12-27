# Tabs

Tabs switch between views of the same page. A 2px line marks the chosen tab and grows from its centre.

**What you provide:** a `.tx-utabs` with `role="tablist"`, and buttons with `role="tab"`, `aria-selected` and `aria-controls` that point at `role="tabpanel"` elements. Call `TEDxStage.tabs(el)`, which wires up clicks, the keyboard and the panels.

**Rules:** labels are one to three words, and there are never more than five tabs. Past that, use a **Select** instead. On narrow phones the row scrolls sideways.

**Keyboard:** the arrow keys, Home and End move between tabs, and Tab moves on to the panel.

## Working markup

```html
<div class="tx-frame" style="width:100%;max-width:560px;box-sizing:border-box">
  <div class="tx-utabs" role="tablist" aria-label="Tasks" id="t1"><button class="tx-utabs__tab" role="tab" aria-selected="true" aria-controls="p1">Everyone</button><button class="tx-utabs__tab" role="tab" aria-selected="false" aria-controls="p2">Waiting for you</button><button class="tx-utabs__tab" role="tab" aria-selected="false" aria-controls="p3">Finished</button></div>
  <div id="p1" role="tabpanel"><ul class="tx-list tx-list--plain"><li><div class="tx-item"><span class="tx-item__t"><b>Label the prop crates</b><small>Pia Tuazon, due 9 January</small></span></div></li><li><div class="tx-item"><span class="tx-item__t"><b>Confirm who calls the cues</b><small>Rico Salvador, due 12 January</small></span></div></li></ul></div>
  <div id="p2" role="tabpanel" hidden><ul class="tx-list tx-list--plain"><li><div class="tx-item"><span class="tx-item__t"><b>Rehearsal call times</b><small>Sent for checking yesterday</small></span></div></li></ul></div>
  <div id="p3" role="tabpanel" hidden><ul class="tx-list tx-list--plain"><li><div class="tx-item"><span class="tx-item__t"><b>Book the hall</b><small>Accepted on 18 December</small></span></div></li></ul></div>
</div>
<script>TEDxStage.tabs('#t1');</script>
```
