# List

A list shows items of one kind, one to a row. It is the main way the dashboard shows tasks, requests, people and files.

**What you provide:** a `ul.tx-list`. In each row, `.tx-item` holds a person (`.tx-av`) or an icon (`.tx-item__ic`), a title with one line of detail, and an optional status in `.tx-item__v`. When the row opens something, make the whole `.tx-item` a link and end it with the chevron.

**Rules**
- A row either opens or has one button, placed in `.tx-list__act`. It never holds two competing links.
- The title is what the item is, and the line below says who and when.
- Initials take a hue from `--h`, which only tells people apart and carries no meaning. Use a photograph when there is one.
- On phones the status moves below the title, so long titles keep their width.
- When a list is empty, show **Empty state** instead of an empty box.
