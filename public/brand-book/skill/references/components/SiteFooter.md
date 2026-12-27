# Site footer

The site footer carries the wording and links that TED requires on the homepage of every TEDx event, so it should be used as it stands.

**What it includes**
- The "What is TEDx?" text, with our event name filled in.
- A visible link to the TEDx program at `https://www.ted.com/tedx`.
- The licence line: "This independent TEDx event is operated under license from TED."
- The logo on solid black, together with the site navigation.

**What you provide:** the links in the navigation. "About" must lead to the page with TED's "About TED" and "About TEDx" text, and "Sponsors" must lead to a separate page.

**Social links:** when the event has accounts to show, write their names as links in the bar beside the footer navigation. Company logos are not used.

**Rules**
- Do not rewrite TED's text, even where its spelling or style differs from ours.
- The homepage shows the whole footer. Other pages may leave out the "What is TEDx?" section, but they keep the logo and the licence line together.
- Never add a sponsor's name or logo to the footer, because the footer appears on the homepage.

**Keyboard:** Tab moves through the links in order.

_Intentional addition: the portal has no public footer, so we designed this one to meet TED's requirements._

## Working markup

```html
<footer class="tx-foot"><div class="tx-foot__in">
  <section class="tx-foot__about" aria-labelledby="what-tedx">
    <h2 id="what-tedx">What is TEDx?</h2>
    <div style="display:grid;gap:14px">
      <p>In the spirit of ideas worth spreading, TED has created a program called TEDx. TEDx is a program of local, self-organized events that bring people together to share a TED-like experience. Our event is called TEDxAteneodeManilaU, where x = independently organized TED event. At our TEDxAteneodeManilaU event, TEDTalks video and live speakers will combine to spark deep discussion and connection in a small group. The TED Conference provides general guidance for the TEDx program, but individual TEDx events, including ours, are self-organized.</p>
      <p><a href="https://www.ted.com/tedx" target="_blank" rel="noopener">Visit the TEDx program</a></p>
    </div>
  </section>
  <div class="tx-foot__bar">
    <img class="tx-foot__logo" src="tedx-logo-on-dark.png" width="2087" height="322" alt="TEDxAteneodeManilaU, x = independently organized TED event">
    <nav aria-label="Footer"><a href="#">Speakers</a><a href="#">Programme</a><a href="#">Venue</a><a href="#">About</a><a href="#">Sponsors</a><a href="#">Privacy</a></nav>
    <p class="tx-foot__line">This independent TEDx event is operated under license from TED.</p>
  </div>
</div></footer>
```
