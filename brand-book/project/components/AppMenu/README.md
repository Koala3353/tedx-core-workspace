# App menu

The menu names every main page in the same words and the same order on each screen. Laptops show it as a column on the left (`.tx-side`), and phones show four pages and "More" along the bottom (`.tx-tabbar`).

**What you provide:** links in short groups, each with an icon from the SVG library and one or two words. Mark the current page with `aria-current="page"`. Add `tx-tabbar--fixed` to hold the bar at the foot of the screen, and leave 72px of space below the page.

**Rules**
- Group the links by whose they are, such as "You" and "Your committee", and keep each group to about six.
- Show a number only when something waits for the reader, and write what it counts for screen readers.
- The red icon marks the current page. No other icon in the menu is red.
- "More" opens a sheet (see **Dialog**) with the remaining pages, so nothing is missing on a phone.
