# Gallery

The gallery shows event photographs with the first one leading, and each opens into a full-screen viewer. The picture grows from its place in the grid over 620ms, and the next one slides in from the side it was asked for.

**What you provide:** a `.tx-gallery` with one `figure` for each photograph. Inside it, a `.tx-gallery__open` link points to the large file and holds the smaller picture with its alternative text, followed by a `figcaption`. Then call `TEDxStage.gallery(el)`.

**Rules**
- Captions and the photographer's credit stay below the picture, both in the grid and in the viewer.
- Use photographs from our own events. Never present a stock photograph or a computer rendering as one of them.
- Four to twelve photographs suit one gallery. Beyond that, divide them by session.
- The large file is at most 2000px wide, saved as WebP or JPEG.

**Keyboard:** Enter opens a photograph and the arrow keys move between them. Escape closes the viewer and returns to the photograph last seen. On a phone, a swipe does the same.

**Reduced motion:** the viewer and each photograph appear at once.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
