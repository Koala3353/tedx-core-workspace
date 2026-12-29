# Skeleton

A skeleton shows placeholders in the shape of the content that is on its way, while a soft band sweeps across them every 1.7s.

It suits articles, cards and forms whose exact layout matters, because nothing moves when the content arrives. For most lists and sections, use the section loader in **Particle loader** instead, so that every wait looks the same.

**Rows in three sizes:** `.tx-skel__row` is 64px tall. Add `tx-skel__row--sm` for 48px and `tx-skel__row--lg` for 84px, together with the matching avatar, `tx-skel__av--sm` or `tx-skel__av--lg`.

**Shapes for any other layout:** combine `.tx-sk` blocks inside `.tx-skel`.

| Shape | Class |
|---|---|
| Line of text, or a thinner one | `tx-sk`, `tx-sk tx-sk--sm` |
| Heading | `tx-sk tx-sk--title` |
| Portrait or picture | `tx-sk tx-sk--media` |
| Form field | `tx-sk tx-sk--field` |
| Button | `tx-sk tx-sk--btn` |
| Status label | `tx-sk tx-sk--tag` |

Add `tx-skel--pad` to give the container padding, or `tx-skel--bare` to remove its background. `.tx-skel__grid` lays cards out in columns.

**What you provide:** the skeleton, followed by the real content with the `hidden` attribute. Call `var sk = TEDxStage.skeleton(el, { label: 'Loading the tasks' })`, then `sk.done(content)` once the data arrives. The helper waits 300ms before showing anything and keeps the skeleton for at least 500ms, so quick loads never flash. It also adds `role="status"` and the label.

**Rules:** match the height of the real layout, show no more than about six rows, and vary the line widths so the placeholder reads as text.

**Reduced motion:** the sweep is hidden, the shapes stay, and the content fades in.
