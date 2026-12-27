# Search

The search field finds speakers and talks while someone types, and groups the results under plain headings.

Every word must match, in any order, and accents are ignored, so "Pena" also finds "Peña". The matching letters are underlined in each result, and the line below the field counts the results or explains that nothing was found.

**What you provide:** the markup, and `TEDxStage.search(el, { items, onSelect, empty })`. Each item has a `title` and an `href`, and may have a `note`, a `group` and extra `words` that people might type. Call `set(items)` when the list changes.

**Rules**
- Add it once there are more than about 20 speakers and talks. A single event rarely needs it, although an archive of several years does.
- Keep the label visible, because a magnifying glass alone does not say what will be searched.
- Send no searches to another company. The helper works entirely on the page.
- When nothing is found, suggest a next step, as the default sentence does.

**Keyboard:** the down arrow moves into the results and the up arrow returns to the field. Escape clears the search, and the number of results is announced.

**Reduced motion:** there is no motion to remove.

_Intentional addition: the portal searches private work, so we designed this for public pages._

## Working markup

```html
<div class="tx-frame" style="width:100%;box-sizing:border-box;max-width:560px">
  <form class="tx-search" id="s" role="search">
    <label class="tx-label" for="q">Search the speakers and talks</label>
    <div class="tx-search__box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/></svg><input id="q" type="search" autocomplete="off" spellcheck="false" enterkeyhint="search"><button class="tx-search__clear" type="button" aria-label="Clear the search" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg></button></div>
    <p class="tx-search__count">Try "speaker" or "talk two" in this preview.</p>
    <div class="tx-search__out"></div>
  </form>
</div>
<script>
TEDxStage.search('#s', {
  items: [
    { group: 'Speakers', title: 'Speaker one', note: 'Role, organisation', href: '#speaker-1' },
    { group: 'Speakers', title: 'Speaker two', note: 'Role, organisation', href: '#speaker-2' },
    { group: 'Talks', title: 'Talk one', note: 'Speaker one, session one', href: '#talk-1' },
    { group: 'Talks', title: 'Talk two', note: 'Speaker two, session two', href: '#talk-2' }
  ],
  onSelect: function () { return false; } /* preview only */
}).find('speaker two');
</script>
```
