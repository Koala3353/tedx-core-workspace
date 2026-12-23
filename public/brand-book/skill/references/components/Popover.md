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

## Working markup

```html
<div class="tx-frame">
  <div class="tx-row">
    <button class="tx-btn tx-btn--secondary" type="button" id="pt">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Filter the programme</button>
    <button class="tx-btn tx-btn--secondary" type="button" id="mt">
      <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>Talk options</button>
  </div>
  <p class="tx-cap">Hover across the icons, and the tooltip glides from one to the next.</p>
  <div class="tx-row" id="tips">
    <button class="tx-tipbtn" type="button" data-tip="Save talk"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg></button>
    <button class="tx-tipbtn" type="button" data-tip="Share with a friend"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg></button>
    <button class="tx-tipbtn" type="button" data-tip="Add to calendar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg></button>
    <button class="tx-tipbtn" type="button" data-tip="Directions to Leong Hall"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-6-5.4-6-10.5a6 6 0 0 1 12 0C18 15.6 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/></svg></button>
  </div>
</div>

<div class="tx-float tx-pop" id="pp" aria-labelledby="ppt">
  <p class="tx-pop__title" id="ppt">Show talks about</p>
  <p class="tx-pop__text">Select one or more topics. The full programme remains available at any time.</p>
  <div style="display:grid;margin:8px 0 12px">
    <label class="tx-check"><input type="checkbox" checked><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Science and health</span></label>
    <label class="tx-check"><input type="checkbox"><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Arts and culture</span></label>
    <label class="tx-check"><input type="checkbox" checked><span class="tx-check__box" aria-hidden="true"><svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path pathLength="18" d="M3.5 9.5l3.5 3.5 7.5-8"/></svg></span><span>Work and the city</span></label>
  </div>
  <button class="tx-btn tx-btn--inverse tx-btn--block" type="button" data-close>Show these talks</button>
</div>

<div class="tx-float tx-menu" id="mm" aria-label="Talk options">
  <button class="tx-menu__item" role="menuitem" type="button" data-value="save"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 4h12v16l-6-4-6 4z"/></svg>Add to programme</button>
  <button class="tx-menu__item" role="menuitem" type="button" data-value="share"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="19" r="2.5"/><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4"/></svg>Share this talk</button>
  <button class="tx-menu__item" role="menuitem" type="button" data-value="cal"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>Add to calendar</button>
  <button class="tx-menu__item" role="menuitem" type="button" data-value="copy"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></svg>Copy the talk link</button>
  <div class="tx-menu__sep" role="separator"></div>
  <button class="tx-menu__item tx-menu__item--warn" role="menuitem" type="button" data-value="report"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 21V4h11l-1.5 4L16 12H5"/></svg>Report a problem</button>
</div>

<script>
var S = window.TEDxStage;
S.popover('#pt', '#pp', { placement: 'bottom-start' });
S.tooltip(document.getElementById('tips'));
var said = { save: 'The talk has been added to your programme.', share: 'On the live site, the sharing options open here.', cal: 'The talk has been added to your calendar at 2:30 PM, Manila time.', copy: 'The link has been copied.', report: 'Your report has been received and will be reviewed today.' };
S.menu('#mt', '#mm', { onSelect: function (v) { (v === 'report' ? S.toaster.info : S.toaster.success)(said[v]); } });
</script>
```
