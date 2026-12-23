# SiteHeader

The site header holds the event logo, the main links and one button, and on phones the links open from a menu button.

The bar is always solid black, whatever the theme, because TED allows the logo only on black or white. A white underline draws in under the current page on laptops, while on phones the current page carries a white dot. The phone menu unrolls downward and its links rise in one after another. Without JavaScript the links simply stay visible.

**What you provide:** the markup with your real links, `aria-current="page"` on the current one, and `TEDxStage.siteHeader(el)`. Add `tx-hd--sticky` to keep the bar at the top while the page scrolls.

**Rules**
- Include a link to the Sponsors page, because TED requires sponsors to have their own page in the main navigation. Never show a sponsor's name or logo in the header.
- Keep the button `tx-btn--inverse`, since the one red button belongs to the page itself.
- Keep the logo at 168px wide or more, with nothing placed against it.
- Use five or six links at most, so that they fit on one line from 832px.

**Keyboard:** Tab moves through the logo, the links and the button. Enter or Space opens the phone menu, Escape closes it and returns to the menu button, and moving past the last link closes it as well.

**Reduced motion:** the menu fades in without unrolling, and the links do not rise.

_Intentional addition: the portal has its own navigation, so we designed this for the public site._

## Working markup

```html
<div>
<header class="tx-hd tx-hd--sticky" id="hd">
  <div class="tx-hd__in">
    <a class="tx-hd__logo" href="#home"><img src="tedx-logo-on-dark.png" width="2087" height="322" alt="TEDxAteneodeManilaU, home"></a>
    <button class="tx-hd__btn" type="button" aria-label="Menu"><i></i><i></i></button>
    <nav class="tx-hd__nav" aria-label="Main">
      <ul>
        <li><a href="#speakers">Speakers</a></li>
        <li><a href="#programme" aria-current="page">Programme</a></li>
        <li><a href="#venue">Venue</a></li>
        <li><a href="#about">About</a></li>
        <li><a href="#sponsors">Sponsors</a></li>
        <li class="tx-hd__only"><a class="tx-btn tx-btn--inverse" href="#register">Register</a></li>
      </ul>
    </nav>
    <a class="tx-btn tx-btn--inverse tx-btn--sm" href="#register">Register</a>
  </div>
</header>
<main class="tx-frame" style="min-height:300px;align-content:start"><h1 class="tx-h" style="font-size:1.75rem">Programme</h1><p style="margin:0;max-width:56ch;color:var(--ink-2)">Doors open at 1:00 PM, and the first talk begins at 2:00 PM. On a phone, the links move into the menu button.</p></main>
</div>
<script>
TEDxStage.siteHeader('#hd');
document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */
</script>
```
