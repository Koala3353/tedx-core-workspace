# SectionIndex

The section index lists the parts of a long page as numbered lines. The lines near the pointer lengthen, and the section being read is marked with a full red line and stronger text, so it never relies on colour alone.

**What you provide:** a `nav` with the class `.tx-index` and an accessible name, holding an ordered list of links to the `id` of each section. Then call `TEDxStage.sectionIndex(nav)`. The numbers are added by the stylesheet.

**Rules**
- Use it on pages with four to eight sections, and give each link the same words as its heading.
- Add `.tx-index--page` to fix it to the left edge of the page. It is hidden below 1280px, where there is no room beside the text, so the page must also work without it.
- Give each section a `scroll-margin-top` equal to the height of a fixed header.
- The red line is a hairline, so it may appear in the same view as the red button.

**Keyboard:** Tab moves through the links, and Enter goes to the section.

**Reduced motion:** the lines keep their length, and only the current section is marked.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
