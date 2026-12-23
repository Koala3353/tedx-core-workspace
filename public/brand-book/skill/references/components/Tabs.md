# Tabs

Tabs come in two kinds. The **segmented** kind (`.tx-tabs`) is a track on `fill-2` with a raised marker (`s4`, `e2`) that slides to the chosen tab on `spring-snappy`, and it suits two to four views of the same content (Session one / Session two). The **underline** kind (`.tx-utabs`) is a 2px red rule that grows from the centre, and it suits page sections.

**What you provide:** buttons with `role="tab"`, `aria-selected` and `aria-controls` pointing at `role="tabpanel"` elements. Call `TEDxStage.tabs(el)`, which wires up clicks, the Arrow, Home and End keys, panel visibility and the marker.

**Rules:** labels are one or two words, and there are never more than five tabs. Past that, use a select instead. The marker is placed without animation on first paint, which means nothing slides on load, and panels enter with a 6px rise.

**Keyboard:** the left and right arrow keys move between tabs, and Tab moves on to the panel.

## Working markup

```html
<div class="tx-frame">
  <div class="tx-tabs" role="tablist" aria-label="Part of the programme" id="t1"><span class="tx-tabs__pill" aria-hidden="true"></span>
    <button class="tx-tabs__tab" role="tab" aria-selected="true">Session one</button><button class="tx-tabs__tab" role="tab" aria-selected="false">Session two</button><button class="tx-tabs__tab" role="tab" aria-selected="false">Reception</button></div>
  <div class="tx-utabs" role="tablist" aria-label="Section" id="t2">
    <button class="tx-utabs__tab" role="tab" aria-selected="true" aria-controls="p1">Speakers</button><button class="tx-utabs__tab" role="tab" aria-selected="false" aria-controls="p2">Programme</button><button class="tx-utabs__tab" role="tab" aria-selected="false" aria-controls="p3">Venue</button></div>
  <div id="p1" role="tabpanel"><p style="margin:0;color:var(--ink-2)">The speakers present in a single afternoon.</p></div>
  <div id="p2" role="tabpanel" hidden><p style="margin:0;color:var(--ink-2)">Doors open at 1:00 PM, and the first talk begins at 2:00 PM.</p></div>
  <div id="p3" role="tabpanel" hidden><p style="margin:0;color:var(--ink-2)">Leong Hall, Ateneo de Manila University.</p></div>
</div>
<script>
TEDxStage.tabs('#t1'); TEDxStage.tabs('#t2');
</script>
```
