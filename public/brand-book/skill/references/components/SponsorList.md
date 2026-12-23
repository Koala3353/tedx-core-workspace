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
        <li><a href="#sponsor"><svg viewBox="0 0 110 28" width="110" height="28" role="img" aria-label="Sponsor A"><path d="M2 23 11 5l9 18z" fill="currentColor"/><text x="28" y="19.5" font-family="Inter Variable, sans-serif" font-size="15" font-weight="600" fill="currentColor">Sponsor A</text></svg></a></li>
        <li><a href="#sponsor"><svg viewBox="0 0 110 28" width="110" height="28" role="img" aria-label="Sponsor B"><path d="M2 23 11 5l9 18z" fill="currentColor"/><text x="28" y="19.5" font-family="Inter Variable, sans-serif" font-size="15" font-weight="600" fill="currentColor">Sponsor B</text></svg></a></li>
        <li><a href="#sponsor"><svg viewBox="0 0 110 28" width="110" height="28" role="img" aria-label="Sponsor C"><path d="M2 23 11 5l9 18z" fill="currentColor"/><text x="28" y="19.5" font-family="Inter Variable, sans-serif" font-size="15" font-weight="600" fill="currentColor">Sponsor C</text></svg></a></li>
      </ul></section>
    <section aria-labelledby="sp2"><h3 id="sp2">In-kind sponsors</h3>
      <ul>
        <li><a href="#sponsor"><svg viewBox="0 0 110 28" width="110" height="28" role="img" aria-label="Sponsor D"><path d="M2 23 11 5l9 18z" fill="currentColor"/><text x="28" y="19.5" font-family="Inter Variable, sans-serif" font-size="15" font-weight="600" fill="currentColor">Sponsor D</text></svg></a></li>
        <li><a href="#sponsor"><svg viewBox="0 0 110 28" width="110" height="28" role="img" aria-label="Sponsor E"><path d="M2 23 11 5l9 18z" fill="currentColor"/><text x="28" y="19.5" font-family="Inter Variable, sans-serif" font-size="15" font-weight="600" fill="currentColor">Sponsor E</text></svg></a></li>
        <li><a href="#sponsor"><svg viewBox="0 0 110 28" width="110" height="28" role="img" aria-label="Sponsor F"><path d="M2 23 11 5l9 18z" fill="currentColor"/><text x="28" y="19.5" font-family="Inter Variable, sans-serif" font-size="15" font-weight="600" fill="currentColor">Sponsor F</text></svg></a></li>
        <li><a href="#sponsor"><svg viewBox="0 0 110 28" width="110" height="28" role="img" aria-label="Sponsor G"><path d="M2 23 11 5l9 18z" fill="currentColor"/><text x="28" y="19.5" font-family="Inter Variable, sans-serif" font-size="15" font-weight="600" fill="currentColor">Sponsor G</text></svg></a></li>
      </ul></section>
    <p class="tx-sponsors__note">Our sponsors support the event, and they do not influence the programme or the choice of speakers.</p>
  </div>
</div>
<script>document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */</script>
```
