# Skeleton

A skeleton shows placeholders in the shape of the content that is on its way, while a soft spotlight sweeps across them every 1.7s.

It suits lists, cards, articles and forms, because people can see what is coming and nothing moves when it arrives.

**Rows in three sizes:** `.tx-skel__row` is 64px tall. Add `tx-skel__row--sm` for 48px and `tx-skel__row--lg` for 84px, together with the matching avatar, `tx-skel__av--sm` or `tx-skel__av--lg`.

**Shapes for any other layout:** combine `.tx-sk` blocks inside `.tx-skel`.

| Shape | Class |
|---|---|
| Line of text, or a thinner one | `tx-sk`, `tx-sk tx-sk--sm` |
| Heading | `tx-sk tx-sk--title` |
| Portrait or picture | `tx-sk tx-sk--media` |
| Form field | `tx-sk tx-sk--field` |
| Button | `tx-sk tx-sk--btn` |
| Status label | `tx-sk tx-sk--tag` |

Add `tx-skel--pad` to give the container padding, or `tx-skel--bare` to remove its background. `.tx-skel__grid` lays speaker cards out in columns.

**What you provide:** the skeleton, followed by the real content with the `hidden` attribute. Call `var sk = TEDxStage.skeleton(el, { label: 'Loading speakers' })`, then `sk.done(content)` once the data arrives. The helper waits 300ms before showing anything and keeps the skeleton for at least 500ms, so quick loads never flash. It also adds `role="status"` and the label.

**Rules:** match the height of the real layout, show no more than about six rows, and vary the line widths so the placeholder reads as text.

**Reduced motion:** the sweep is hidden, the shapes stay, and the content fades in.

## Working markup

```html
<style>
.demo-sk { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 24px 20px; align-items: start; }
.demo-sk .tx-cap { margin-bottom: 10px; }
.demo-wide { grid-column: 1 / -1; }
.demo-sk > * { min-width: 0; }
.demo-wide .tx-skel--bare { max-width: 640px; }
#slot { min-height: 140px; }
</style>
<div class="tx-frame">
  <div class="demo-sk">
    <div><p class="tx-cap">Small rows</p><div class="tx-skel" role="status" aria-label="Loading the list">
      <div class="tx-skel__row tx-skel__row--sm"><span class="tx-skel__av tx-skel__av--sm"></span><span class="tx-skel__lines"><i style="width:70%"></i><i></i></span></div>
      <div class="tx-skel__row tx-skel__row--sm"><span class="tx-skel__av tx-skel__av--sm"></span><span class="tx-skel__lines"><i style="width:85%"></i><i></i></span></div>
      <div class="tx-skel__row tx-skel__row--sm"><span class="tx-skel__av tx-skel__av--sm"></span><span class="tx-skel__lines"><i style="width:60%"></i><i></i></span></div>
    </div></div>
    <div><p class="tx-cap">Standard rows</p><div class="tx-skel" role="status" aria-label="Loading the list">
      <div class="tx-skel__row"><span class="tx-skel__av"></span><span class="tx-skel__lines"><i style="width:90%"></i><i></i></span></div>
      <div class="tx-skel__row"><span class="tx-skel__av"></span><span class="tx-skel__lines"><i style="width:72%"></i><i></i></span></div>
    </div></div>
    <div><p class="tx-cap">Large rows</p><div class="tx-skel" role="status" aria-label="Loading speakers">
      <div class="tx-skel__row tx-skel__row--lg"><span class="tx-skel__av tx-skel__av--lg"></span><span class="tx-skel__lines"><i style="width:75%"></i><i></i></span></div>
      <div class="tx-skel__row tx-skel__row--lg"><span class="tx-skel__av tx-skel__av--lg"></span><span class="tx-skel__lines"><i style="width:60%"></i><i></i></span></div>
    </div></div>
    <div><p class="tx-cap">Programme</p><div class="tx-skel" role="status" aria-label="Loading the programme"><div class="tx-skel__row"><span class="tx-sk" style="width:44px"></span><span class="tx-skel__lines"><i style="width:70%"></i><i></i></span><span class="tx-sk tx-sk--tag"></span></div><div class="tx-skel__row"><span class="tx-sk" style="width:44px"></span><span class="tx-skel__lines"><i style="width:85%"></i><i></i></span><span class="tx-sk tx-sk--tag"></span></div><div class="tx-skel__row"><span class="tx-sk" style="width:44px"></span><span class="tx-skel__lines"><i style="width:60%"></i><i></i></span><span class="tx-sk tx-sk--tag"></span></div></div></div>
    <div><p class="tx-cap">Article</p><div class="tx-skel tx-skel--pad" role="status" aria-label="Loading the article"><span class="tx-sk tx-sk--title"></span><span class="tx-sk"></span><span class="tx-sk" style="width:94%"></span><span class="tx-sk" style="width:98%"></span><span class="tx-sk" style="width:62%"></span></div></div>
    <div><p class="tx-cap">Form</p><div class="tx-skel tx-skel--pad" role="status" aria-label="Loading the form"><span class="tx-sk tx-sk--field"></span><span class="tx-sk tx-sk--field"></span><span class="tx-sk tx-sk--btn"></span></div></div>
    <div class="demo-wide"><p class="tx-cap">Speaker cards</p><div class="tx-skel tx-skel--bare" role="status" aria-label="Loading speakers"><div class="tx-skel__grid"><div><span class="tx-sk tx-sk--media"></span><span class="tx-sk" style="width:80%"></span><span class="tx-sk tx-sk--sm" style="width:55%"></span></div><div><span class="tx-sk tx-sk--media"></span><span class="tx-sk" style="width:80%"></span><span class="tx-sk tx-sk--sm" style="width:55%"></span></div><div><span class="tx-sk tx-sk--media"></span><span class="tx-sk" style="width:80%"></span><span class="tx-sk tx-sk--sm" style="width:55%"></span></div></div></div></div>
    <div class="demo-wide"><p class="tx-cap">From loading to loaded</p>
      <div id="slot"></div>
      <p style="margin:12px 0 0"><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" id="again">Load again</button></p>
    </div>
  </div>
</div>
<template id="tpl"><div class="tx-skel"><div class="tx-skel__row"><span class="tx-sk" style="width:44px"></span><span class="tx-skel__lines"><i style="width:40%"></i><i style="width:30%"></i></span><span class="tx-sk tx-sk--tag"></span></div><div class="tx-skel__row"><span class="tx-sk" style="width:44px"></span><span class="tx-skel__lines"><i style="width:46%"></i><i style="width:26%"></i></span><span class="tx-sk tx-sk--tag"></span></div></div>
<ul class="tx-agenda" hidden><li><span class="tx-agenda__time">2:00<small>PM</small></span><div><p class="tx-agenda__what">Session one: Beginnings</p><p class="tx-agenda__who">Three talks, 18 minutes each</p></div><span class="tx-status">Up next</span></li><li><span class="tx-agenda__time">3:15<small>PM</small></span><div><p class="tx-agenda__what">Break</p><p class="tx-agenda__who">Coffee in the lobby</p></div><span class="tx-status">20 min</span></li></ul></template>
<script>
function load() {
  var slot = document.getElementById('slot');
  slot.replaceChildren(document.getElementById('tpl').content.cloneNode(true));
  var sk = window.TEDxStage.skeleton(slot.querySelector('.tx-skel'), { label: 'Loading the programme' });
  setTimeout(function () { sk.done(slot.querySelector('.tx-agenda')); }, 2400);
}
document.getElementById('again').onclick = load; load();
</script>
```
