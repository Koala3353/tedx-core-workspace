# Choosing a component

Several components do similar work, so this page says which one suits each situation. When two would work, take the first one listed, because it is the simpler choice.

## Telling people something

| Situation | Use | Avoid |
|---|---|---|
| Every visitor must know it, such as a change of time | **Notice banner** | A toast, because it disappears |
| It confirms what the person has just done | **Toaster** | A dialog, because it interrupts |
| Something is wrong with an answer | The error line under that field | A toast, because it is far from the problem |
| A decision cannot be undone | **Dialog** | A popover, because it closes too easily |
| Extra detail about one item | **Popover** | A tooltip, because it cannot hold a link |
| Whether registration is open, full or closed | **Registration status** | A notice banner, because it is far from the button |
| Whether visits may be measured | **Privacy choice** | A dialog, because it blocks the page |
| That a long form has kept the answers | **Saved line** | A toast after every change |
| The name of an icon button | A tooltip (see **Popover**) | A popover |

## Asking for an action

| Situation | Use | Avoid |
|---|---|---|
| The one thing the page is for | **Button**, primary | A second red button in the same view |
| The next step of a form | **Button**, inverse, with "Continue" | Red, because the form is not finished |
| The last step of a form | **Button**, primary, with the result as its label | "Submit" |
| Saving the date | `addToCalendar()`, in **Button** | A link to only one calendar |
| Something that is hard to undo | Hold to confirm, in **Button motion** | A quiet button with no question |
| Several actions for one item | A menu, in **Popover** | Four small buttons in a row |
| A choice between views | **Tabs** | Buttons that look pressed |

## Asking for an answer

| Situation | Use |
|---|---|
| Two to four options with a description or a price | Radio cards (see **Choices**) |
| Two or three short options | The segmented control (see **Choices**) |
| Five to seven options | **Select** |
| A long list, such as schools | The combobox (see **Select**) |
| Several answers from a list | Checkboxes up to about six, and tags beyond that |
| Yes or no, saved with the form | A checkbox for consent, and the switch for a preference |
| A small number | The stepper (see **Number input**) |
| Several people in one registration | **Guest rows** |
| A last look at every answer | **Check your answers** |
| An approximate value | The slider (see **Number input**) |

## Asking for a date or a time

| Situation | Use |
|---|---|
| One day | **Date picker** |
| A date that people know by heart, such as a birthday | The typed date (see **Date picker**) |
| A first and a last day that belong together | **Date range picker** |
| A few fixed times, some of which may be full | Time slots (see **Time picker**) |
| Any time, mostly on laptops | The time field (see **Time picker**) |
| Any time, mostly on phones | **Time wheel** |

## Showing people and the programme

| Situation | Use |
|---|---|
| All speakers, with links to their pages | **Speaker card** in a grid |
| All speakers, with a biography that opens in place | **Speaker profile** |
| Photographs of an event | **Gallery** |
| Four to seven speakers as a feature | **Speaker line-up** |
| The full programme | **Agenda** |
| The programme told session by session | **Session stack** |
| What is on stage now | **Programme board** |
| A talk to watch or to read | **Talk video** |
| A speaker whose name is not public yet | The open place (see **Speaker card**) |
| A new time or a cancelled session | The changes in **Agenda** |
| The day itself, and the days after it | The phases in **Countdown** |
| The theme of the event | **Theme statement**, or **Lit text** for a longer passage |
| Two or three ticket types | **Comparison table** |
| More than about nine entries | **Show more** |
| An archive of several years | **Search** |

## Waiting

| Situation | Use |
|---|---|
| A button is working | The busy state of **Button** |
| The page or a section is loading, and its layout is known | **Skeleton** |
| The layout is not known | **Loaders** |
| The length of the wait is known | **Progress** |
| The first visit, or a wait of more than two seconds | **Loading logo** |

## How many at once

- One red button, one stage and one large scroll effect in each view.
- Use **Lit text** and **Wide picture** once each on a page at most.
- Never combine two entrances on the same element.
