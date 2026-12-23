# Changes

Version numbers have three parts. The first changes when existing code may need an edit, the second when something is added, and the third when something is fixed. `TEDxStage.version` returns the version in use.

## 2.0.0 (23 December 2026)

**Added**
- Five components: **Site header**, **Notice banner**, **Talk video**, **Sponsor list** and **Venue**.
- Every picker, the stepper, the one-time code, the switch and the file upload can now submit an answer, and they share the same required, disabled, error and reset behaviour.
- Every helper that keeps running can be undone with `destroy()`, and `TEDxStage.destroy(root)` undoes everything inside an element.
- Smaller files: `core`, `forms` and `scenes`, each with a minified copy, together with types in `stage.d.ts`.
- `TEDxStage.timeLeft()`, `TEDxStage.toggle()`, and the guides **Choosing a component** and **Forms**.
- Styles for high contrast modes, 44px targets on touch screens, text that follows the browser's text size, and the peso sign.

**Changed: please check your code**
- `fileDrop()` no longer imitates an upload. Pass your own `upload` function, or leave it out and the files are sent with the form.
- `dateRangePicker()` returns `{ from, to }` as its value rather than `{ s, e }`. It counts days unless you change `text.unit`, and "Event week" is no longer a built-in quick pick.
- `combobox()` and `tags()` use the words "option" and "options" unless you pass `noun`.
- A busy button is marked `aria-disabled` rather than `disabled`, so it keeps the keyboard focus.
- Entrances are hidden only while the script is running, so the page is readable without it.

**Fixed**
- A disabled select no longer opens, and a form reset updates what it shows.
- `validateForm()` accepts every picker.
- Calendars and lists open above everything else, so a scrolling or clipped parent no longer cuts them off.
- Countdowns on the same page always agree.

**Merged**
- **Toast** is now part of **Toaster**. `TEDxStage.toast()` works as before.

## 1.0.0 (22 December 2026)

- The first complete version, with 44 components.
