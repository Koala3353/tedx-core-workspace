# Stage kit

The shared components for the round 10 "Stage" redesign. Import from `src/components/stage` (the
index also re-exports kit B's states from `./states`). Look and motion follow
`email-previews/round10/proposal/index.html`; the live gallery is
`/email-previews/round10/kit.html` (`?theme=light`, `?pane=dark|light`).

Rules the kit already enforces: one red fill per view (`Button` primary), never red for checked or
selected states, 44px targets, 12px minimum text, polite announcements, reduced-motion fallbacks
(movement off, short fades stay). Do not fork these into feature folders.

## Tokens (`src/styles/tokens.css`)

| Group | Names |
|---|---|
| Surfaces | `--app-bg` (page), `--s1` card, `--s2` raised/hero, `--s3` sheet/menu, `--s4` toast/save bar; `--fill-1..3` translucent fills |
| Lines, ink | `--line`, `--line-strong`; `--ink`, `--ink-2`, `--muted` |
| Spotlight | `--accent` (the one red fill), `--accent-hover`, `--accent-ink` (red text), `--on-accent`, `--accent-glow`, `--accent-soft` |
| Status | `--ok`, `--ok-ink`, `--ok-soft`, `--on-ok`; `--warn`, `--warn-soft`; `--info`, `--info-soft`; `--done-bg` |
| Other colour | `--inverse`, `--on-inverse`, `--focus`, `--scrim`, `--toast-*` |
| Elevation | `--e1` card, `--e2` raised, `--e3` overlay, `--e4` floating |
| Type | `--font-display` (Inter), `--font-body` (Karla), `--fs-display`, `--fs-h1`, `--fs-h2`, `--fs-h3`, `--fs-body`, `--fs-sm`, `--fs-xs`, `--fs-tab` (13px), `--fs-min` (12px), `--track-display`, `--track-head` |
| Radii | `--r-xs` 8, `--r-sm` 12, `--r-md` 16, `--r-lg` 22, `--r-xl` 28, `--r-pill` |
| Spacing | `--sp-1..9` (4, 8, 12, 16, 20, 24, 32, 48, 64), `--gutter`, `--stack`, `--card-pad`, `--tap` (44px) |
| Safe area | `--safe-t/r/b/l` |
| Bottom of screen | `--tabbar-h` (bar height without safe area, kit B owns it), `--bottom-bar-h` (0 on desktop), `--dock-h` (set while a SaveBar shows), `--bottom-inset` = bar + safe area |
| Motion | `--ease-out`, `--ease-in-out`, `--ease-drawer`; springs `--spring-snappy`, `--spring-settle`, `--spring-soft`, `--spring-pop` with `--d-snappy`, `--d-settle`, `--d-soft`, `--d-pop`; `--d-press` 110, `--d-fast` 160, `--d-base` 220. Under reduced motion the spring durations are 0. |

Old names (`--color-*`, `--space-*`, `--radius-*`, `--shadow-*`, `--control-min-size`, `--mobile-nav-height`)
and DESIGN.md names (`--house`, `--surface-1..3`, `--spot*`, `--ink-3`, `--danger-ink`) are aliases.
New code uses the Stage names.

Global classes (`global.css`): `.button` (red, flat) `.button--primary` (adds the glow) `--secondary`
`--quiet` `--danger-quiet` `--inverse` `--sm` `--block`; `.card` `.card--raised` `.card--flush`;
`.press` / `.press--row` (press scale); `.safe-pad-t/b/x`; `.clear-bottom` (room for bar + dock);
`.tnum`; `.status` pills. Every `details > summary` gets a turning chevron (opt out: `.disclosure-plain`).
Native inputs, selects, dates, textareas, checkboxes and radios are themed by `controls.css`, and a
`<label>` wrapping a checkbox or radio is a 44px row.

## Button / PendingButton

```tsx
<Button onClick={() => api.sendForReview(id)} pendingLabel="Sending…" successLabel="Sent for review">I'm done, send for review</Button>
<Button variant="secondary" icon={<Pencil />} onClick={openEditor}>Edit task</Button>
<Button block successLabel="Started" onClick={start}>Start work</Button>
<PendingButton className="button button--secondary" onClick={save}>Save</PendingButton>   // old API, same morph
```

Props: `variant` `'primary' | 'secondary' | 'quiet' | 'danger' | 'inverse'` (default primary), `size` `'md' | 'sm'`,
`block`, `icon`, `onClick` (return a promise for pending; resolve `false` to skip success; a rejection
nudges the button and is rethrown), `pending` (controlled), `pendingLabel`, `successLabel`,
`successHold` (ms, 1100), `ref`, plus any button attribute. Return a promise only for the work itself,
not for a confirm sheet (wrap that in `void (async () => …)()`). While busy it uses `aria-busy` and
`aria-disabled` (keeps focus), never `disabled`. `usePending()` and `<Pending>` are unchanged.

## Choice controls

```tsx
<SwitchRow title="Daily summary" checked={on} onChange={setOn} onText="On, at 8:00 AM" />
<Switch checked={on} onChange={setOn} label="Task reminders" />
<Checkbox name="share" label="Share my phone number" hint="Only heads see it" defaultChecked />
<Checklist label="Venue prep" items={items} onToggle={(id, done) => …} />           // "2 of 5 done" + bar
<ChecklistRow item={{ id, label, sub, done }} onToggle={…} />  <ChecklistProgress done={2} total={5} />
<RadioGroup label="Remind me" value={v} onChange={setV} options={[{ value: 'day', label: 'The day before', hint }]} />
<ChoiceCards label="How you get alerts" value={v} onChange={setV} options={[…]} />  // 2 to 4 options
<ProgressBar value={2} max={3} label="2 of 3 steps done" tone="ok|ink|warn" />
```

## Sheet and confirmSheet

```tsx
<Sheet open={open} onClose={() => setOpen(false)} title="What's in the way?" description="Tell Ivo what you need."
  footer={<SheetActions><Button block onClick={send} successLabel="Sent">Tell Ivo</Button><Button block variant="quiet" onClick={close}>Cancel</Button></SheetActions>}>
  <TextAreaField id="stuck" label="What's in the way?" />
</Sheet>

if (!await confirmSheet({ title: 'Remove Dana Velasco?', body: 'Dana loses access today. You can restore Dana later.', confirmLabel: 'Remove Dana', cancelLabel: 'Cancel', tone: 'danger' })) return
```

Sheet props: `open`, `onClose`, `title`, `description`, `children`, `footer`, `dismissible` (default true),
`initialFocus` (ref), `wide`, `role`. Bottom sheet under 40rem (swipe down on the grabber or title
closes), centred dialog above. Focus is trapped and returns to the opener; Esc and the scrim close;
the page behind is inert and does not scroll. `confirmSheet` resolves `true`/`false`, mounts its own
host if needed; `<ConfirmHost/>` can also be mounted once in AppShell. Use it instead of `window.confirm`.

## Unsaved changes: EditSafety and SaveBar

`<EditSafety>` (already wraps the app in `features/auth/pages.tsx`) keeps its contract: mark an editor
`data-edit-form`, or set `data-unsaved-changes="true"` / `data-pending-command="true"`; dispatch a bubbling
`workspace-edit-saved` event from the form after a save; buttons with `data-discard-edits` now ask in a
sheet. Leaving with unsaved work opens a sheet: **Save and go** (shown when exactly one dirty `<form>` can be
submitted: it calls `requestSubmit()` and leaves once `workspace-edit-saved` fires, or focuses the first
invalid field), **Discard changes**, **Keep editing**.

```tsx
<SaveBar dirty={dirty} onSave={save} onDiscard={reset} />            // or form="task-form" to submit a form
<SaveBar dirty={dirty} saving={busy} message="2 fields need a look" onDiscard={reset} form="task-form" />
```

Props: `dirty`, `onSave` (async), `onDiscard`, `saving`, `message`, `saveLabel`, `successLabel`, `discardLabel`, `form`.

## Toast

```tsx
toast('Saved')
toast('Marked done', { action: { label: 'Undo', run: () => api.reopen(id) } })   // stays until dismissed or next page
toast('Could not save. Try again.', { tone: 'error' })                            // 8s
toast('Link sent to Kat', { tone: 'info', persist: true })
```

Options: `tone` `'success' | 'error' | 'info'`, `action` `{ label, run }`, `persist`, `duration` (never under 6000ms).
Also `dismissToast(id)`, `clearStickyToasts()`. `<Toaster/>` once (AppShell has it); it clears sticky toasts on
navigation. Toasts sit at `--bottom-inset + --dock-h + 12px` on phones, bottom-right on desktop.

## Cards and content

```tsx
<Card raised flush>…</Card>
<HeroCard label={<><Clock size={14} /> Next up</>} title="Confirm the sound system quote" subtitle="Logistics · due tomorrow" actions={<Button …>Start work</Button>}>…</HeroCard>
<RowList title="Coming up" count={2} action={<Link to="/calendar">See all</Link>}>
  <Row icon={<CalendarDays />} title="Venue walk-through" meta="Tue 1 Dec, 4:30 PM" to="/calendar/123" label="Open Venue walk-through, Tuesday" />
  <Row icon={<Moon />} title="Appearance" value="Dark" onClick={openAppearance} />
</RowList>
<StatusPill state="blocked" />   <StatusPill state="in_review" label="Due 4 Dec" tone="info" />
<Avatar name="Kat Reyes" size="sm|md|lg" src={photo} />
<Disclosure title="History" icon={<Clock />} meta="3">…</Disclosure>        // stays mounted, aria-expanded
<CopyButton value={url} ariaLabel="Copy task link" />   <CopyLine value={url} />
<SegmentedTabs label="Work views" value={v} onChange={setV} options={[{ value: 'mine', label: 'Mine' }]} idPrefix="work" />
<SegmentedTabs as="radio" size="sm" label="Filter" … />
```

Row props: `title`, `meta`, `icon`, `value`, `to` | `href` | `onClick`, `chevron`, `label`, `disabled`. `RowList`: `title`,
`count`, `action`, `plain` (hairlines full width), `headingLevel`, `label`. `StatusPill` is `Status` (blocked now reads "Stuck").

## Fields

```tsx
<TextField id="title" label="Title" value={v} onChange={…} hint="Shown to your committee" error={err} required />
<TextAreaField id="note" label="Note" />   <SelectField id="c" label="Committee">…</SelectField>
focusFirstInvalid(formElement)   // scrolls to, focuses and nudges the first aria-invalid / :invalid field
```

## Motion helpers

`announce(text)` (shared polite live region), `useReducedMotion()`, `prefersReducedMotion()`, and the small
spring engine (`spring`, `kick`, `stop`) for measured, interruptible motion. Prefer CSS transitions on the
spring tokens for everything else.

---

## States (kit B)

`src/components/stage/states` (import from `components/stage/states`). Loading, empty, error, 404, offline
and no-access, from the prototype sections "Loading, three ways", "Empty states" and "When something goes
wrong". The older `components/FeedbackState` (`EmptyState`, `ErrorState`, `LoadingState`) now renders these,
so pages that use it already look right; use the kit directly when you need more.

**Loading**
- `<SectionLoader rows={3} label="Loading Today" />` the ring in the space the rows will fill, with the label under it.
  Draws nothing for the first 300ms. Three rows or more get the large ring.
- `<DotRing mood="turning|broken|lost" />` the ring itself. Use `<span className="dot-ring" />` next to text or inside a button.
- `<DotShape picture={Icon | 'ring' | 'done'} motion="swing|float|breathe|none" nudge={n} />` the same dots forming any lucide icon. Change `picture`
  and they fly into the next one; raise `nudge` for a ripple. Pass `rest` when it only sits on a page.
- `<Button pending={busy}>`: buttons may share one `busy` flag. Only the pressed one shows the loader (oneSpinner.ts).
- `<RefreshChip updating={refreshing} />` background refresh: "Updating", then "Up to date", then fades.

**Empty**
- `<StageEmptyState title description? action? art? icon? level={2|3} framed? compact? />`. `art` is a scene name:
  `nothingAssigned`, `allDone`, `noRequests`, `nothingOnDay`, `noAnnouncements`, `noMatches`, `offline`,
  `noOneMatches`, `noAccess`, all drawn with `<DotShape>`, or your own drawing. No art gives a quiet one-line state.
  `icon={<LucideIcon />}` is the compact section variant (a line icon in a round tile, centred); use it with
  `framed compact` for an empty section card. `framed` without art or icon still keeps card padding.
  One next step; never a red button here unless it is the page's only action.
- Scenes are also exported as components (`AllDoneArt`, `NoRequestsArt`, …). They draw in once when seen.
  The 16 legacy `components/illustrations` keep their names and now draw in the same style.

**Errors**
- `<ErrorPage error code doing onRetry title? body? />` a whole page failed. Render it inside the shell.
  Try again (the one red button), Go to Today, Message the developer (prefilled).
  The router already does this for every workspace route (`ShellRouteError`).
- `<NotFoundPage address onSearch? />` the 404 stage (route `*` in the workspace). Wide screens put the
  words on the stage.
- `<InlineError title description? onRetry? action? details? noDeveloper? />` one section failed; the rest of
  the page works. Adds "Message the developer" unless `noDeveloper`.
- `<OfflineState savedAt waiting onRetry />`, `<NoAccessState description contact={{ name, href }} />`.
- `<MessageDeveloperButton details={…} />` the tertiary button on its own.

**Message the developer**
`openDeveloperMessage({ details: { error, doing, code, title, route } })` opens Request a feature
(`/feature-requests`), the one place to contact the developer. With `details` it opens as "Something is broken"
with the summary, what happened (error text and code) and the page address filled in; without, as "A question
or message". The prefill travels in the navigation state, never the address. The signed-in shell registers the
navigation for core members; guests, the start-up error page, signed-out pages and offline get an email to the
developer with the same details. Source: `features/developer-message/request.ts`.

Dev only: `/__error-preview` always throws, to look at the error page in the real shell.

## SlideConfirm

Slide to finish, for moments that are final: marking a task done, approving, accepting. A page never
shows the slider by itself: it shows a `Button`, and pressing that opens the slider in a pop-up. The Today page has none.

```tsx
import { SlideSheet } from '../../components/stage/SlideSheet'
<Button onClick={() => setOpen(true)}>Mark done</Button>
<SlideSheet open={open} onClose={() => setOpen(false)} title="Mark this done?" description="It can't be reopened after that."
  action="mark done" onConfirm={save} onDone={reload} />
```

- Use `SlideConfirm` directly only inside a pop-up that already has its own fields.
- `onConfirm` saves and resolves `false` when it didn't work; the knob then slides back.
- `onDone` runs after the finish has played. Close, move on or reload there, not in `onConfirm`.
- The finish covers the pop-up the slider is in, or the closest `data-finish-stage`, or else the page.
- A tap, Enter or a screen reader's click asks for a second one, so nobody has to drag.
