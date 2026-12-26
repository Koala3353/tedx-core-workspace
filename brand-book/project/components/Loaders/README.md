# Loaders

Loaders show that something is in progress when its length is unknown, and they come in four types and five sizes so that one always fits the space.

The **ring** is the default. The **dots** suit a short wait beside text. The **voice** bars move like someone speaking, so they belong with talks, audio and video. The **iris** (`tx-load--iris`) is a spotlight that opens and closes inside a thin ring, and it is kept for large areas and event moments.

| Size | Class | Use |
|---|---|---|
| 16px | `tx-load--xs` | beside a line of text |
| 20px | `tx-load--sm` | inside buttons and fields |
| 28px | `tx-load--md` | inside cards, and the default |
| 44px | `tx-load--lg` | in the middle of a section |
| 72px | `tx-load--xl` | on a full page or a stage |

**What you provide:** a `span` with `tx-load`, one type and one size, such as `<span class="tx-load tx-load--ring tx-load--md" aria-hidden="true"></span>`. Dots need three empty `<i>` elements inside, and voice needs five. Wrap the loader and its text in `.tx-loading` with `role="status"`, and add `tx-loading--block` to centre both in a section. For page changes, call `var bar = TEDxStage.pageBar()`, then `bar.start()` and `bar.done()`.

**Which one to use**
- Under 300ms, show nothing, because a loader that flashes is distracting.
- When the layout is known, use a skeleton instead, so nothing moves when the content arrives.
- When progress can be measured, use the progress bar.
- For the first load of the site, use the loading logo.

**Rules**
- Always say what is loading, such as "Checking seat availability", either beside the loader or in an `aria-label`.
- Show one loader per area. Several at once compete for attention.
- Loaders take the text colour. Red is reserved for the loading line, since it appears only for a moment.

**Reduced motion:** the ring turns slowly, and the other loaders fade gently in place.

_Intentional addition: the portal has the ring and the loading line, while the other types and the sizes were designed for the public site._
