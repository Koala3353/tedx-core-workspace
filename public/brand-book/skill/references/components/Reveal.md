# Reveal

Reveals control how things arrive as the visitor scrolls. All of them use `ease-stage` (`cubic-bezier(0.16, 1, 0.3, 1)`) over 700 to 900ms, staggered 75ms by `--i`.

| Attribute | What it does | Use for |
|---|---|---|
| `data-tx-reveal="rise"` | fades in and rises 18px | cards, list items (the default) |
| `data-tx-reveal="focus"` | sharpens from a 10px blur and 1.04 scale | photos, the logo, big numbers |
| `data-tx-reveal="wipe"` | uncovers left to right | headlines on the stage, quotes |
| `data-tx-reveal="curtain"` | uncovers top down while rising | section openers |
| `data-tx-reveal="spot"` | the lights come up on it | the one thing a section is about |
| `TEDxStage.words(el)` | each word rises from behind a mask | one hero headline per page |

**What you provide:** the attribute, plus `--i` for order, and then one call to `TEDxStage.reveal(root)` after render. It uses one IntersectionObserver and stops observing each element once it has entered.

**Rules:** content above the fold must not wait for a reveal, so keep reveals for what is below it. Never reveal body paragraphs word by word. Nothing re-animates when scrolled back unless `{ once: false }` is passed, and that is only for the stage hero.

**Reduced motion:** everything fades in over 160ms with no movement.

## Working markup

```html
<div class="tx-frame">
  <div class="tx-row" style="justify-content:space-between"><p class="tx-cap">Each enters once when 15% is on screen.</p><button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Replay</button></div>
  <h2 class="tx-h" id="hl" style="font-size:clamp(28px,5vw,44px);line-height:1">Ideas worth spreading, from our own community</h2>
  <div style="display:grid;gap:10px;grid-template-columns:repeat(auto-fit,minmax(140px,1fr))">
    <div class="tx-card" data-tx-reveal="rise" style="--i:0"><h3>Rise</h3><p>18px up, 800ms</p></div>
    <div class="tx-card" data-tx-reveal="focus" style="--i:1"><h3>Focus</h3><p>From a 10px blur</p></div>
    <div class="tx-card" data-tx-reveal="wipe" style="--i:2"><h3>Wipe</h3><p>Left to right</p></div>
    <div class="tx-card" data-tx-reveal="curtain" style="--i:3"><h3>Curtain</h3><p>Top down</p></div>
    <div class="tx-card" data-tx-reveal="spot" style="--i:4"><h3>Spotlight</h3><p>Lights come up</p></div>
  </div>
</div>
<script>
var S = window.TEDxStage; S.words('#hl'); S.reveal(document.body);
document.querySelector('[data-replay]').onclick = function () { document.querySelectorAll('.is-in').forEach(function (e) { e.classList.remove('is-in'); }); setTimeout(function () { S.reveal(document.body); }, 80); };
</script>
```
