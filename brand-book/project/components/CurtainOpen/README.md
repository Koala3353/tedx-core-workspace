# CurtainOpen

The curtain opens a wide picture from the centre outward as it is scrolled into view. It begins at about half its width with rounded corners, and it reaches full width, with square corners, at the centre of the screen. The picture itself settles from 1.1 to its true scale.

**What you provide:** a `.tx-curtain` with a title in `.tx-curtain__head`, a `figure` holding the picture in `.tx-curtain__photo`, and a `figcaption`. Then call `TEDxStage.curtainOpen(el)`. Give the section the full width of the page, and supply a photograph at least 2000px wide.

**Rules**
- The title is placed above the picture and never on it, because TED does not permit text on photographs. The caption credits the photographer.
- Use our own event or venue photographs, never images from TED conferences. The drawing in the example is only a placeholder.
- Use it once on a page, since a second curtain weakens the first.

**Reduced motion:** the picture is shown at full width from the start. The same applies when scripts are unavailable.

_Intentional addition: the portal has no public-site equivalent, so we designed this for the event site from the portal's tokens and motion._
