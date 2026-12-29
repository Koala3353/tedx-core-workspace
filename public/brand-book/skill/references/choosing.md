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
| The name of an icon button | A tooltip (see **Popover**) | A popover |

## Asking for an action

| Situation | Use | Avoid |
|---|---|---|
| The one thing the page is for | **Button**, primary | A second red button in the same view |
| The next step of a form | **Button**, inverse, with "Continue" | Red, because the form is not finished |
| The last step of a form | **Button**, primary, with the result as its label | "Submit" |
| Saving the date | `addToCalendar()`, in **Button** | A link to only one calendar |
| Several settings on one page | **Save bar** | A Save button beside each setting |
| A final step, such as finishing or approving | A button that opens a dialog with **Slide to confirm** | A slider left on the page |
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
| Several answers that change often, such as where an alert goes | The dropdown of checkboxes (see **Select**) |
| Several answers from a list | Checkboxes up to about six, and tags beyond that |
| Yes or no, saved with the form | A checkbox for consent, and the switch for a preference |
| A small number | The stepper (see **Number input**) |
| An approximate value | The slider (see **Number input**) |

## Asking for a date or a time

| Situation | Use |
|---|---|
| One day | **Date picker** |
| A date that people know by heart, such as a birthday | The typed date (see **Date picker**) |
| A first and a last day that belong together | **Date range picker** |
| A few fixed times, some of which may be full | Time slots (see **Time picker**) |
| Any other time | The time field (see **Time picker**) |

## Showing work and information

| Situation | Use |
|---|---|
| What the reader should do now | **Next step** |
| Items of one kind, with one detail each | **List** |
| Several facts about each item | **Table** |
| Work by stage | **Board** |
| Small steps inside one task | **Checklist** |
| Three to six figures | **Stats** |
| A comparison, a trend or a busy period | **Charts** |
| Detail that few people need | **Accordion** |
| One idea that stands apart | **Card** |
| Views of the same page | **Tabs** |
| Pages of the site | **App menu** |

## Waiting

| Situation | Use |
|---|---|
| A button is working | The busy state of **Button** |
| A list or a section is loading | **Particle loader**, with `sectionLoader()` |
| An article or a form is loading, and its exact layout matters | **Skeleton** |
| The length of the wait is known | **Progress** |
| Another page is opening | **Particle loader**, with `pageLoader()` |
| A welcome step, the end of a process or the main empty page | **Dot pictures** |
| The first visit, when the whole site is loading | **Loading logo** |

## How many at once

- One red button in each view, and usually the **Next step** holds it.
- One amber figure in a row of **Stats**.
- Two charts side by side at most.
