# Board

A board shows work by stage, so a committee can see at a glance what is stuck. Each card carries the task, the person and the date.

**What you provide:** a `.tx-lanes` with one section for each stage. Every task is a `li.tx-tcard` with a link that covers the card, a menu button and one line of detail. Open the menu with `TEDxStage.menu()`, and move the card once your own request succeeds.

**Rules**
- Moving uses a menu, because dragging is hard on a phone and impossible with a keyboard. Dragging may be added, but never as the only way.
- Keep to three or four stages, and name them in plain words.
- A late date is amber and says how late it is.
- On phones the stages stack, with "To do" first.
- When a stage is empty, say so with `.tx-lanes__none`.

## Working markup

```html
<div class="tx-frame" style="width:100%;max-width:960px;box-sizing:border-box"><div class="tx-lanes" id="board">
  <section aria-labelledby="l1"><div class="tx-sect"><h3 id="l1">To do<small></small></h3></div><ul data-lane="todo"><li class="tx-tcard" data-t="a"><a href="#">Label the prop crates</a><button class="tx-btn tx-btn--quiet tx-btn--icon tx-btn--sm" type="button" aria-label="Move Label the prop crates"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg></button><p><span><span class="tx-av tx-av--sm" style="--h:20" aria-hidden="true">PT</span>Pia Tuazon</span><span>9 Jan</span></p></li><li class="tx-tcard" data-t="b"><a href="#">Confirm who calls the cues</a><button class="tx-btn tx-btn--quiet tx-btn--icon tx-btn--sm" type="button" aria-label="Move Confirm who calls the cues"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg></button><p><span><span class="tx-av tx-av--sm" style="--h:265" aria-hidden="true">RS</span>Rico Salvador</span><span>12 Jan</span></p></li></ul></section>
  <section aria-labelledby="l2"><div class="tx-sect"><h3 id="l2">In progress<small></small></h3></div><ul data-lane="doing"><li class="tx-tcard" data-t="c"><a href="#">Venue floor plan</a><button class="tx-btn tx-btn--quiet tx-btn--icon tx-btn--sm" type="button" aria-label="Move Venue floor plan"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg></button><p><span><span class="tx-av tx-av--sm" style="--h:200" aria-hidden="true">BN</span>Bea Navarro</span><span class="tx-late">2 days late</span></p></li><li class="tx-tcard" data-t="d"><a href="#">Book a second stage rehearsal</a><button class="tx-btn tx-btn--quiet tx-btn--icon tx-btn--sm" type="button" aria-label="Move Book a second stage rehearsal"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg></button><p><span><span class="tx-av tx-av--sm" style="--h:150" aria-hidden="true">MA</span>Migs Alcantara</span><span>15 Jan</span></p></li></ul></section>
  <section aria-labelledby="l3"><div class="tx-sect"><h3 id="l3">Being checked<small></small></h3></div><ul data-lane="check"><li class="tx-tcard" data-t="e"><a href="#">Cue sheet for the first half</a><button class="tx-btn tx-btn--quiet tx-btn--icon tx-btn--sm" type="button" aria-label="Move Cue sheet for the first half"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg></button><p><span><span class="tx-av tx-av--sm" style="--h:20" aria-hidden="true">PT</span>Pia Tuazon</span><span>8 Jan</span></p></li></ul></section>
</div></div>
<script>
var S = window.TEDxStage, board = document.getElementById('board'), lanes = [].slice.call(board.querySelectorAll('ul'));
function names(u) { return u.closest('section').querySelector('h3').firstChild.textContent; }
function count() { lanes.forEach(function (u) { u.closest('section').querySelector('small').textContent = u.children.length; }); }
board.querySelectorAll('.tx-tcard').forEach(function (card) {
  var btn = card.querySelector('button'), m = document.createElement('div');
  m.className = 'tx-float tx-menu'; m.setAttribute('aria-label', 'Move this task');
  lanes.forEach(function (u) { m.insertAdjacentHTML('beforeend', '<button class="tx-menu__item" type="button" role="menuitem" data-value="' + u.dataset.lane + '">Move to ' + names(u).toLowerCase() + '</button>'); });
  card.appendChild(m);
  S.menu(btn, m, { placement: 'bottom-end', onSelect: function (v) {
    var to = board.querySelector('[data-lane="' + v + '"]'); if (card.parentNode === to) return;
    to.prepend(card); card.classList.remove('is-moved'); void card.offsetWidth; card.classList.add('is-moved'); count(); btn.focus(); S.toast('Moved to ' + names(to).toLowerCase());
  } });
});
count();
</script>
<script>document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */</script>
```
