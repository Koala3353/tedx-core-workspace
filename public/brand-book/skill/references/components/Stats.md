# Stats

Stats show three to six figures that answer "how are we doing?" before the reader scrolls. Each one says what it counts and adds one line of context.

**What you provide:** a `ul.tx-stats` with a `.tx-stat` in each item. Make it a link when the figure leads to the list behind it.

**Rules**
- Use `tx-stat--warn` only for a figure that needs action, and for one figure at most.
- Never add an icon, a small chart or an arrow to fill the card.
- Take every figure from real data. The ones in this preview are samples.

## Working markup

```html
<div class="tx-frame" style="width:100%;max-width:860px;box-sizing:border-box"><ul class="tx-stats"><li><a class="tx-stat tx-stat--warn" href="#"><span class="tx-stat__k">Late</span><span class="tx-stat__n">17</span><span class="tx-stat__s">In six committees</span></a></li><li><a class="tx-stat" href="#"><span class="tx-stat__k">Due in seven days</span><span class="tx-stat__n">29</span><span class="tx-stat__s">None are late yet</span></a></li><li><a class="tx-stat" href="#"><span class="tx-stat__k">Waiting for approval</span><span class="tx-stat__n">21</span><span class="tx-stat__s">The oldest is 16 days</span></a></li><li><a class="tx-stat" href="#"><span class="tx-stat__k">No one assigned</span><span class="tx-stat__n">16</span><span class="tx-stat__s">Of 159 open tasks</span></a></li></ul></div>
<script>document.addEventListener('click', function (e) { if (e.target.closest('a[href^="#"]')) e.preventDefault(); }); /* preview only */</script>
```
