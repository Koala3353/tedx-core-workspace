# Next step

This panel opens a page about a piece of work. It shows the stage the work has reached and names the one thing that this reader can do now.

**What you provide:** the step tracker from **Progress**, a short instruction, one sentence of explanation and one button. Call `TEDxStage.steps(el).go(index)` when the stage changes.

**Rules**
- The button here is the red one, so nothing else on the page is red.
- Write for the person who is reading. The owner sees "Send for checking", while the head sees "Accept it".
- When there is nothing for this person to do, say who the work is waiting for and leave out the button.
- Keep to four stages with plain names.

## Working markup

```html
<div class="tx-frame" style="width:100%;max-width:760px;box-sizing:border-box"><section class="tx-next" aria-labelledby="nt">
  <div class="tx-steps" id="ns"><p class="tx-steps__cap tx-sr" aria-live="polite"></p><ol class="tx-steps__list"><li class="tx-steps__item"><span class="tx-steps__dot"><span class="tx-steps__n">1</span></span><span class="tx-steps__lab">Plan it</span></li><li class="tx-steps__item" aria-current="step"><span class="tx-steps__dot"><span class="tx-steps__n">2</span></span><span class="tx-steps__lab">Do the work</span></li><li class="tx-steps__item"><span class="tx-steps__dot"><span class="tx-steps__n">3</span></span><span class="tx-steps__lab">Get it checked</span></li><li class="tx-steps__item"><span class="tx-steps__dot"><span class="tx-steps__n">4</span></span><span class="tx-steps__lab">Done</span></li></ol></div>
  <div class="tx-next__do"><div><h3 id="nt"></h3><p id="np"></p></div><button class="tx-btn tx-btn--primary" type="button" id="nb"></button></div>
</section></div>
<script>
var S = window.TEDxStage, st = S.steps('#ns'), at = 1, btn = document.getElementById('nb');
var says = [
  ['Plan the work', 'Say what counts as done, and choose who will do it.', 'Start the work'],
  ['Finish the last two tasks', 'Once they are done, send the plan to your head for checking.', 'Send for checking'],
  ['Check the work', 'Read what was sent, and then accept it or send it back with a note.', 'Accept it'],
  ['This is finished', 'The plan was accepted, and everyone who needs it can open it.', 'See it from the start']
];
function paint() { st.go(at === 3 ? 4 : at); document.getElementById('nt').textContent = says[at][0]; document.getElementById('np').textContent = says[at][1]; btn.textContent = says[at][2]; btn.className = 'tx-btn ' + (at === 3 ? 'tx-btn--secondary' : 'tx-btn--primary'); }
btn.onclick = function () { if (btn.dataset.state) return; if (at === 3) { at = 0; paint(); return; } S.morph(btn, new Promise(function (r) { setTimeout(r, 700); }), { doneLabel: 'Done' }).then(function () { at++; paint(); }); };
paint();
</script>
```
