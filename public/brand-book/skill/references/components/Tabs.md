# Tabs

Tabs come in two kinds. The **segmented** kind (`.tx-tabs`) is a track on `fill-2` with a raised marker (`s4`, `e2`) that slides to the chosen tab on `spring-snappy`, and it suits two to four views of the same content (Session one / Session two). The **underline** kind (`.tx-utabs`) is a 2px red rule that grows from the centre, and it suits page sections.

**What you provide:** buttons with `role="tab"`, `aria-selected` and `aria-controls` pointing at `role="tabpanel"` elements. Call `TEDxStage.tabs(el)`, which wires up clicks, the Arrow, Home and End keys, panel visibility and the marker.

**Rules:** labels are one or two words, and there are never more than five tabs. Past that, use a select instead. The marker is placed without animation on first paint, which means nothing slides on load, and panels enter with a 6px rise.

**Keyboard:** the left and right arrow keys move between tabs, and Tab moves on to the panel.

## Working markup

```html
<style>.demo{margin:0}.demo>div{display:grid;grid-template-columns:140px 1fr;gap:16px;padding:14px 0;border-bottom:1px solid var(--line)}.demo dt{font-weight:600}.demo dd{margin:0;color:var(--ink-2)}
</style>
<div class="tx-frame">
  <div class="tx-tabs" style="justify-self:start" role="tablist" aria-label="Part of the programme" id="t1"><span class="tx-tabs__pill" aria-hidden="true"></span>
    <button class="tx-tabs__tab" role="tab" aria-selected="true">Session one</button><button class="tx-tabs__tab" role="tab" aria-selected="false">Session two</button><button class="tx-tabs__tab" role="tab" aria-selected="false">Reception</button></div>
  <div class="tx-utabs" role="tablist" aria-label="Section" id="t2">
    <button class="tx-utabs__tab" role="tab" aria-selected="true" aria-controls="p1">Speakers</button><button class="tx-utabs__tab" role="tab" aria-selected="false" aria-controls="p2">Programme</button><button class="tx-utabs__tab" role="tab" aria-selected="false" aria-controls="p3">Venue</button></div>
  <div id="p1" role="tabpanel"><dl class="demo"><div><dt>Speaker one</dt><dd>Title of the first talk</dd></div><div><dt>Speaker two</dt><dd>Title of the second talk</dd></div><div><dt>Speaker three</dt><dd>Title of the third talk</dd></div></dl></div>
  <div id="p2" role="tabpanel" hidden><ol class="tx-agenda" aria-label="Programme"><li><span class="tx-agenda__time">1:00<small>PM</small></span><div><p class="tx-agenda__what">Doors open</p><p class="tx-agenda__who">Registration in the lobby</p></div></li><li><span class="tx-agenda__time">2:00<small>PM</small></span><div><p class="tx-agenda__what">Session one: Beginnings</p><p class="tx-agenda__who">Three talks</p></div></li></ol></div>
  <div id="p3" role="tabpanel" hidden><p style="margin:0;color:var(--ink-2)">Leong Hall, Ateneo de Manila University.</p></div>
</div>
<style>.demo{margin:0}.demo>div{display:grid;grid-template-columns:140px 1fr;gap:16px;padding:14px 0;border-bottom:1px solid var(--line)}.demo dt{font-weight:600}.demo dd{margin:0;color:var(--ink-2)}</style>
<script>
TEDxStage.tabs('#t1'); TEDxStage.tabs('#t2');
</script>
```
