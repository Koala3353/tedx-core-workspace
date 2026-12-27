# SponsorList

The sponsor list shows sponsors' logos in even white cells, and it belongs on the sponsors page only.

White cells suit most logos in their original colours, so nobody has to recolour them for the dark theme. The cells are the same size within every group, and a logo stops at 128 by 28 pixels, which keeps it smaller than the event logo in the header. A cell rises 2px when it is hovered over.

**What you provide:** a heading for each group and one `li` for each sponsor, with the logo as an `img` whose `alt` is the sponsor's name. Link to the sponsor's website with `rel="sponsored noopener"`, or use a `span` instead of a link.

**Rules**
- Never use this component, or any sponsor's name or logo, on the homepage. TED does not allow it.
- Never raise the logo size limit, because a sponsor's logo must be smaller than ours wherever it appears.
- Never place a sponsor's logo next to the event logo as if they were joined.
- Keep the note about the programme, and confirm every name with the organising team before you publish the page.
- Check TED's list of excluded industries in the TEDx rules first.

**Keyboard:** Tab moves through the linked logos in order.

**Reduced motion:** the cells do not rise.

_Intentional addition: the portal has no sponsors page, so we designed this for the public site._

## Working markup

```html
<div class="tx-frame" style="width:100%;max-width:820px;box-sizing:border-box">
  <div class="tx-sponsors">
    <section aria-labelledby="sp1"><h3 id="sp1">Event sponsors</h3>
      <ul>
        <li><a href="#sponsor"><svg viewBox="0 0 132 28" width="132" height="28" role="img" aria-label="Sponsor A" fill="currentColor"><circle cx="12" cy="14" r="9"/><path d="M12 5a9 9 0 0 0 0 18z" fill="var(--s1,#0c0c0c)" opacity=".55"/><text x="30" y="19.5" font-family="Inter Variable, sans-serif" font-size="16" font-weight="800" letter-spacing="-0.6">Sponsor A</text></svg></a></li>
        <li><a href="#sponsor"><svg viewBox="0 0 132 28" width="132" height="28" role="img" aria-label="Sponsor B" fill="currentColor"><path d="M3 23V5h7v18zM13 23V12h7v11z"/><text x="30" y="19.5" font-family="Inter Variable, sans-serif" font-size="16" font-weight="600" letter-spacing="0">Sponsor B</text></svg></a></li>
        <li><a href="#sponsor"><svg viewBox="0 0 132 28" width="132" height="28" role="img" aria-label="Sponsor C" fill="currentColor"><path d="M12 4l9 18H3z"/><text x="30" y="19.5" font-family="Inter Variable, sans-serif" font-size="16" font-weight="700" letter-spacing="-0.3">Sponsor C</text></svg></a></li>
      </ul></section>
    <section aria-labelledby="sp2"><h3 id="sp2">In-kind sponsors</h3>
      <ul>
        <li><a href="#sponsor"><svg viewBox="0 0 132 28" width="132" height="28" role="img" aria-label="Sponsor D" fill="currentColor"><path d="M3 14a9 9 0 0 1 18 0h-5a4 4 0 0 0-8 0z"/><circle cx="12" cy="20" r="3"/><text x="30" y="19.5" font-family="Inter Variable, sans-serif" font-size="16" font-weight="500" letter-spacing="0.2">Sponsor D</text></svg></a></li>
        <li><a href="#sponsor"><svg viewBox="0 0 132 28" width="132" height="28" role="img" aria-label="Sponsor E" fill="currentColor"><path d="M4 6h16v4H4zM4 12h11v4H4zM4 18h16v4H4z"/><text x="30" y="19.5" font-family="Inter Variable, sans-serif" font-size="16" font-weight="800" letter-spacing="-0.2">Sponsor E</text></svg></a></li>
        <li><a href="#sponsor"><svg viewBox="0 0 132 28" width="132" height="28" role="img" aria-label="Sponsor F" fill="currentColor"><path d="M12 4l8 10-8 10-8-10z"/><text x="30" y="19.5" font-family="Inter Variable, sans-serif" font-size="16" font-weight="600" letter-spacing="0.6">Sponsor F</text></svg></a></li>
        <li><a href="#sponsor"><svg viewBox="0 0 132 28" width="132" height="28" role="img" aria-label="Sponsor G" fill="currentColor"><circle cx="8" cy="14" r="5"/><circle cx="17" cy="14" r="5" opacity=".6"/><text x="30" y="19.5" font-family="Inter Variable, sans-serif" font-size="16" font-weight="700" letter-spacing="-0.4">Sponsor G</text></svg></a></li>
      </ul></section>
    <p class="tx-sponsors__note">Our sponsors support the event, and they do not influence the programme or the choice of speakers.</p>
  </div>
</div>
<script>document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */</script>
```
