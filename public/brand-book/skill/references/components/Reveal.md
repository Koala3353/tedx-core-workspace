# Reveal

Reveals control how things arrive as the visitor scrolls. All of them use `ease-stage` (`cubic-bezier(0.16, 1, 0.3, 1)`) over 700 to 900ms, staggered 75ms by `--i`.

| Attribute | What it does | Use for |
|---|---|---|
| `data-tx-reveal="rise"` | fades in and rises 18px | cards, list items (the default) |
| `data-tx-reveal="focus"` | sharpens from a 10px blur and 1.04 scale | photos and big numbers, never the logo |
| `data-tx-reveal="wipe"` | uncovers left to right | headlines and quotes |
| `data-tx-reveal="down"` | uncovers top down while rising | section openers |
| `data-tx-reveal="brighten"` | goes from dark to full brightness | the one thing a section is about |
| `TEDxStage.words(el)` | each word rises from behind a mask | one hero headline per page |

**What you provide:** the attribute, plus `--i` for order, and then one call to `TEDxStage.reveal(root)` after render. It uses one IntersectionObserver and stops observing each element once it has entered.

**Rules:** content above the fold must not wait for a reveal, so keep reveals for what is below it. Never reveal body paragraphs word by word. Nothing re-animates when scrolled back unless `{ once: false }` is passed, and that is only for the hero.

**Reduced motion:** everything fades in over 160ms with no movement.

## Working markup

```html
<style>.demo{margin:0;border-top:1px solid var(--line-strong)}.demo>div{display:grid;grid-template-columns:112px 1fr;gap:16px;align-items:baseline;padding:14px 0;border-bottom:1px solid var(--line)}.demo dt{font-weight:600}.demo dd{margin:0;color:var(--ink-2)}
</style>
<div class="tx-frame" style="gap:24px;max-width:720px;width:100%;box-sizing:border-box">
  <h2 class="tx-h" id="hl" style="font-size:clamp(30px,6vw,52px);line-height:1.05">Ideas worth spreading, from our own community</h2>
  <dl class="demo">
    <div data-tx-reveal="rise" style="--i:0"><dt>Rise</dt><dd>It moves up 18px as it appears, and suits most content.</dd></div>
    <div data-tx-reveal="focus" style="--i:1"><dt>Focus</dt><dd>It sharpens from a blur, and suits one picture or a title.</dd></div>
    <div data-tx-reveal="wipe" style="--i:2"><dt>Wipe</dt><dd>It is uncovered from left to right, in the direction of reading.</dd></div>
    <div data-tx-reveal="down" style="--i:3"><dt>Down</dt><dd>It is uncovered from the top down, and suits a photograph.</dd></div>
    <div data-tx-reveal="brighten" style="--i:4"><dt>Brighten</dt><dd>It goes from dark to full brightness, and suits a row of speakers.</dd></div>
  </dl>
  <button class="tx-btn tx-btn--secondary tx-btn--sm" type="button" data-replay>Play the entrances again</button>
</div>
<style>.demo{margin:0;border-top:1px solid var(--line-strong)}.demo>div{display:grid;grid-template-columns:112px 1fr;gap:16px;align-items:baseline;padding:14px 0;border-bottom:1px solid var(--line)}.demo dt{font-weight:600}.demo dd{margin:0;color:var(--ink-2)}</style>
<script>
var S = window.TEDxStage; S.words('#hl'); S.reveal(document.body);
document.querySelector('[data-replay]').onclick = function () { document.querySelectorAll('.is-in').forEach(function (e) { e.classList.remove('is-in'); }); setTimeout(function () { S.reveal(document.body); }, 80); };
</script>
```
