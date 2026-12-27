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
