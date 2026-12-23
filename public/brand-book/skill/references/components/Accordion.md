# Accordion

The accordion holds FAQs and other content that people can open when they want more detail. The body opens by animating `grid-template-rows` from 0fr to 1fr on `spring-soft`. The text then fades and rises 4px after a 60ms delay, and the chevron turns 180 degrees on `spring-snappy`. The **numbered** variant puts a tabular 01, 02, 03 in the gutter, and each number turns red when its row is open.

**What you provide:** a set of `.tx-acc__item` blocks, each made of a `<button class="tx-acc__btn" aria-expanded>` followed by `.tx-acc__body > .tx-acc__inner > div`. Call `TEDxStage.accordion(el, { single })`, and it makes closed bodies `inert`.

**Rules:** write questions the way people ask them ("Are refunds available?"). Answers run one to three sentences and lead with the answer, and rows are at least 56px tall.

**Keyboard:** Tab moves between the questions, and Enter or Space opens or closes the one in focus.

**Reduced motion:** the body opens instantly, with no movement.

## Working markup

```html
<div class="tx-frame">
  <div class="tx-acc" id="a1">
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="true"><span class="tx-acc__q">Who can attend?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>The event is open to all ticket holders, including students and guests from outside the university. Seating is limited to 100.</div></div></div></div>
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="false"><span class="tx-acc__q">Will the talks be recorded?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>All talks will be recorded and published on the TEDx YouTube channel several weeks after the event.</div></div></div></div>
  </div>
  <div class="tx-acc tx-acc--numbered" id="a2">
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="false"><span class="tx-acc__q">How do I reach the venue?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>Take the LRT-2 to Katipunan Station, and then walk approximately ten minutes to Gate 3.</div></div></div></div>
    <div class="tx-acc__item"><button class="tx-acc__btn" aria-expanded="false"><span class="tx-acc__q">Are refunds available?</span><svg class="tx-acc__chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button><div class="tx-acc__body"><div class="tx-acc__inner"><div>Refunds are available until 10 April 2027. After that date, you may transfer your ticket to another person instead.</div></div></div></div>
  </div>
</div>
<script>
TEDxStage.accordion('#a1'); TEDxStage.accordion('#a2', { single: true });
</script>
```
