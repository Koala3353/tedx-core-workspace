# Charts

A chart answers one question, and its title is that question. The sentence below the title states the answer, so nobody has to work it out from the bars.

| Question | Form |
|---|---|
| Which one has the most? | Ranked bars, `.tx-bars` |
| How did it change by week? | Columns, `TEDxStage.columns(el, { label, series, points })` |
| When and where does it pile up? | Heat map, `.tx-heat` |

**What you provide:** a `figure.tx-chart` with a title and a sentence, the picture in `.tx-chart__plot`, and the same figures in a `.tx-table` with `hidden`. Call `TEDxStage.chart(el)`, and the "Table" button swaps the two. A heat map is already a table, so it needs no button.

**Rules**
- Use the three series colours in order: `--c1` blue, `--c2` orange, `--c3` green. They were chosen to stay apart for colour-blind readers, and a fourth series becomes a second chart.
- Words and figures use the text colours, never a series colour.
- Start every bar at zero, and never use two scales in one chart.
- Name the series above the chart, even when the colours seem obvious.
- Never use a pie, a gauge or a chart without data. The figures in this preview are samples.

**Reduced motion:** the bars appear at full length.

## Working markup

```html
<style>.demo{gap:16px;width:100%;max-width:960px;box-sizing:border-box;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr))}.demo-wide{grid-column:1/-1}
</style>
<div class="tx-frame demo">
  <figure class="tx-chart" id="c1"><div class="tx-chart__head"><div><h3>Which committees are falling behind</h3><p class="tx-chart__say">Logistics is the furthest behind, with 9 of its open tasks late.</p></div><button class="tx-chart__swap" type="button">Table</button></div>
    <div class="tx-chart__plot" style="display:grid;gap:14px"><ul class="tx-legend"><li><i style="--c:var(--c2)"></i>Late</li><li><i style="--c:var(--c1)"></i>Open</li><li><i style="--c:var(--c3)"></i>Done</li></ul><ul class="tx-bars"><li><span>Logistics</span><span class="tx-bars__t" aria-hidden="true"><i style="--c:var(--c2);--w:27.3%"></i><i style="--c:var(--c1);--w:48.5%"></i><i style="--c:var(--c3);--w:24.2%"></i></span><span class="tx-bars__v">9 late</span></li><li><span>Marketing</span><span class="tx-bars__t" aria-hidden="true"><i style="--c:var(--c2);--w:18.2%"></i><i style="--c:var(--c1);--w:54.5%"></i><i style="--c:var(--c3);--w:36.4%"></i></span><span class="tx-bars__v">6 late</span></li><li><span>Stage</span><span class="tx-bars__t" aria-hidden="true"><i style="--c:var(--c2);--w:6.1%"></i><i style="--c:var(--c1);--w:42.4%"></i><i style="--c:var(--c3);--w:51.5%"></i></span><span class="tx-bars__v">2 late</span></li><li><span>Finance</span><span class="tx-bars__t" aria-hidden="true"><i style="--c:var(--c1);--w:27.3%"></i><i style="--c:var(--c3);--w:60.6%"></i></span><span class="tx-bars__v">None late</span></li></ul></div>
    <div class="tx-table" hidden><table><thead><tr><th scope="col">Committee</th><th scope="col" class="is-num">Late</th><th scope="col" class="is-num">Open</th><th scope="col" class="is-num">Done</th></tr></thead><tbody><tr><th scope="row">Logistics</th><td class="is-num">9</td><td class="is-num">16</td><td class="is-num">8</td></tr><tr><th scope="row">Marketing</th><td class="is-num">6</td><td class="is-num">18</td><td class="is-num">12</td></tr><tr><th scope="row">Stage</th><td class="is-num">2</td><td class="is-num">14</td><td class="is-num">17</td></tr><tr><th scope="row">Finance</th><td class="is-num">0</td><td class="is-num">9</td><td class="is-num">20</td></tr></tbody></table></div></figure>
  <figure class="tx-chart" id="c2"><div class="tx-chart__head"><div><h3>Is work finished faster than it is added</h3><p class="tx-chart__say">In the last six weeks, 57 tasks were added and 56 were finished.</p></div><button class="tx-chart__swap" type="button">Table</button></div>
    <div class="tx-chart__plot" style="display:grid;gap:18px"><ul class="tx-legend"><li><i style="--c:var(--c1)"></i>Added</li><li><i style="--c:var(--c2)"></i>Finished</li></ul><div id="cols"></div></div>
    <div class="tx-table" hidden><table><thead><tr><th scope="col">Week of</th><th scope="col" class="is-num">Added</th><th scope="col" class="is-num">Finished</th></tr></thead><tbody><tr><th scope="row">16 Nov</th><td class="is-num">9</td><td class="is-num">4</td></tr><tr><th scope="row">23 Nov</th><td class="is-num">11</td><td class="is-num">8</td></tr><tr><th scope="row">30 Nov</th><td class="is-num">7</td><td class="is-num">10</td></tr><tr><th scope="row">7 Dec</th><td class="is-num">14</td><td class="is-num">9</td></tr><tr><th scope="row">14 Dec</th><td class="is-num">10</td><td class="is-num">13</td></tr><tr><th scope="row">21 Dec</th><td class="is-num">6</td><td class="is-num">12</td></tr></tbody></table></div></figure>
  <figure class="tx-chart demo-wide" id="c3"><div class="tx-chart__head"><div><h3>When deadlines pile up</h3><p class="tx-chart__say">The busiest week for one committee starts on 25 January, when Logistics has 9 deadlines.</p></div></div>
    <div class="tx-heat" tabindex="0" role="region" aria-label="Deadlines by committee and week"><table><thead><tr><td style="background:none"></td><th scope="col">4 Jan</th><th scope="col">11 Jan</th><th scope="col">18 Jan</th><th scope="col">25 Jan</th><th scope="col">1 Feb</th><th scope="col">8 Feb</th></tr></thead><tbody><tr><th scope="row">Logistics</th><td style="--v:0.20">2</td><td style="--v:0.40">4</td><td style="--v:0.70">7</td><td style="--v:0.90" data-strong>9</td><td style="--v:0.30">3</td><td style="--v:0.10">1</td></tr><tr><th scope="row">Marketing</th><td style="--v:0.50">5</td><td style="--v:0.60">6</td><td style="--v:0.30">3</td><td style="--v:0.20">2</td><td style="--v:0.40">4</td><td style="--v:0.00" data-zero>0</td></tr><tr><th scope="row">Stage</th><td style="--v:0.00" data-zero>0</td><td style="--v:0.10">1</td><td style="--v:0.20">2</td><td style="--v:0.50">5</td><td style="--v:0.80" data-strong>8</td><td style="--v:0.60">6</td></tr><tr><th scope="row">Finance</th><td style="--v:0.10">1</td><td style="--v:0.00" data-zero>0</td><td style="--v:0.20">2</td><td style="--v:0.10">1</td><td style="--v:0.00" data-zero>0</td><td style="--v:0.30">3</td></tr></tbody></table></div></figure>
</div>
<style>.demo{gap:16px;width:100%;max-width:960px;box-sizing:border-box;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr))}.demo-wide{grid-column:1/-1}</style>
<script>
var S = window.TEDxStage;
S.columns('#cols', { label: 'Tasks added and finished each week', series: ['Added', 'Finished'], points: [{ label: '16 Nov', values: [9, 4] }, { label: '23 Nov', values: [11, 8] }, { label: '30 Nov', values: [7, 10] }, { label: '7 Dec', values: [14, 9] }, { label: '14 Dec', values: [10, 13] }, { label: '21 Dec', values: [6, 12] }] });
['#c1', '#c2', '#c3'].forEach(function (c) { S.chart(c); });
</script>
```
