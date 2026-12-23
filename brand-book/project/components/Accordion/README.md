# Accordion

The accordion holds FAQs and other content that people can open when they want more detail. The body opens by animating `grid-template-rows` from 0fr to 1fr on `spring-soft`. The text then fades and rises 4px after a 60ms delay, and the chevron turns 180 degrees on `spring-snappy`. The **numbered** variant puts a tabular 01, 02, 03 in the gutter, and each number turns red when its row is open.

**What you provide:** a set of `.tx-acc__item` blocks, each made of a `<button class="tx-acc__btn" aria-expanded>` followed by `.tx-acc__body > .tx-acc__inner > div`. Call `TEDxStage.accordion(el, { single })`, and it makes closed bodies `inert`.

**Rules:** write questions the way people ask them ("Are refunds available?"). Answers run one to three sentences and lead with the answer, and rows are at least 56px tall.

**Keyboard:** Tab moves between the questions, and Enter or Space opens or closes the one in focus.

**Reduced motion:** the body opens instantly, with no movement.
