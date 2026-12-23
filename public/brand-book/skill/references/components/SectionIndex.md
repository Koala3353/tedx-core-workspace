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

## Working markup

```html
<style>
  .demo { height: 320px; overflow-y: auto; border: 1px solid var(--line); border-radius: var(--r-lg); background: var(--app-bg); }
  .demo:focus-visible { outline: 2px solid var(--focus); outline-offset: 3px; }
  .cols { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 20px 40px; align-items: center; }
  .demo { scroll-behavior: smooth; }
  .demo section { padding: 24px 24px 90px; }
  .demo section:last-child { padding-bottom: 170px; }
  @media (max-width: 600px) { .cols { grid-template-columns: minmax(0, 1fr); } .demo { height: 220px; } }
  @media (prefers-reduced-motion: reduce) { .demo { scroll-behavior: auto; } }
</style>
<div class="tx-frame">
  <div class="cols">
    <nav class="tx-index" id="ix" aria-label="On this page"><ol>
      <li><a href="#about">About the event</a></li>
      <li><a href="#speakers">Speakers</a></li>
      <li><a href="#programme">Programme</a></li>
      <li><a href="#venue">Venue</a></li>
      <li><a href="#questions">Questions</a></li>
    </ol></nav>
    <div class="demo" id="box" tabindex="0" role="region" aria-label="Example page">
    <section id="about"><h3 class="h2" style="margin:0 0 8px">About the event</h3><p style="margin:0;color:var(--ink-2)">The event brings together speakers from different fields for one afternoon of short talks.</p></section>
    <section id="speakers"><h3 class="h2" style="margin:0 0 8px">Speakers</h3><p style="margin:0;color:var(--ink-2)">Each speaker presents one idea in eighteen minutes or less.</p></section>
    <section id="programme"><h3 class="h2" style="margin:0 0 8px">Programme</h3><p style="margin:0;color:var(--ink-2)">The afternoon has three sessions, with a break after the first.</p></section>
    <section id="venue"><h3 class="h2" style="margin:0 0 8px">Venue</h3><p style="margin:0;color:var(--ink-2)">The event takes place at Leong Hall, Ateneo de Manila University.</p></section>
    <section id="questions"><h3 class="h2" style="margin:0 0 8px">Questions</h3><p style="margin:0;color:var(--ink-2)">Answers to the most frequent questions are provided here.</p></section>
    </div>
  </div>
</div>
<script>
TEDxStage.sectionIndex('#ix');
</script>
```
