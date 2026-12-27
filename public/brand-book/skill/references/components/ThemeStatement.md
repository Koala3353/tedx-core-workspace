# ThemeStatement

The theme statement gives the theme of the event a screen of its own, in the largest type on the website.

The longest line reaches from one margin to the other on every screen, and the other lines share its size. If that would be taller than the screen, the size follows the height instead. The lines rise into place one after another when the section comes into view, and the sentence below follows them.

**What you provide:** a heading in which each line is a `.tx-theme__line`, one or two sentences in a paragraph, and `TEDxStage.themeStatement(el)`. Break the lines where someone would pause when reading aloud, and keep a space between the spans.

**Rules**
- Use two to four lines of similar length, because one long line keeps the others small.
- Use it once on the website, and place no button inside it.
- Use the exact theme that the team approved. Never write a theme to fill the space.
- Keep the ground black and leave out photographs, since TEDx does not allow text over them.
- Choose either this or **Lit text** for the theme, and not both on the same page.

**Keyboard:** there is nothing to reach, because the section holds only text.

**Reduced motion:** the type is complete from the start.

_Intentional addition: the portal has no display type of this size, so we designed this for the event site._

## Working markup

```html
<style>body { padding: 0 !important; } .tx-theme { min-height: 100vh; }
</style>
<section class="tx-theme" id="theme">
  <h2 class="tx-theme__type"><span class="tx-theme__line">Your <em>theme</em></span> <span class="tx-theme__line">set in two</span> <span class="tx-theme__line">or three lines</span></h2>
  <p>One or two sentences explain what the theme asks of the audience.</p>
</section>
<script>
TEDxStage.themeStatement('#theme');
</script>
```
