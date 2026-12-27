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
