import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate, useRouteLoaderData } from 'react-router'
import { ArrowUp, ArrowDown, ArrowRight, Bell, CalendarClock, CalendarPlus, CornerDownLeft, History, Link2, RotateCcw, Search, Send, SquarePlus, UserRoundSearch, Sparkles, X } from 'lucide-react'
import { useShellServices } from '../../app/shellServices'
import { navIcon } from '../../app/navIcons'
import { openAskTedx } from '../tedx-assist/store'
import { getMenu, type NavigationContext, type NavigationItem } from '../../app/navigation'
import { formatDayLabel } from '../../lib/format'
import { Button } from '../../components/stage'
import { StageEmptyState } from '../../components/stage/states'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { FindRow } from '../search/api'
import {
  Highlight, fallbackIcon, isLate, kindGroup, kindIcon, kindLabel, localScore, metaLine, personalize, readRecents,
  reasonLabel, rememberItem, rememberQuery, useFind, type RecentItem,
} from '../search/engine'
import { replayTour } from '../tutorial/events'
import { whoToAskEntries } from '../who-to-ask/entries'
import { findPersonMention, parseQuickAdd, type Committee, type Person, type QuickAdd } from './parse'
import { PersonPicker, personOptions } from '../../components/list'
import { labelPeople, usePeopleOptions } from '../people/peopleOptions'
import './palette.css'

import { paletteEvent, paletteListens, type PaletteMode } from './events'
export { openPalette, paletteEvent } from './events'

type Option = {
  id: string; group: string; label: string; detail?: string; hint?: string; late?: boolean
  icon: ReactNode; run: () => void; highlight?: boolean
}

const icon = (Icon: typeof Search) => <Icon size={18} strokeWidth={1.75} aria-hidden="true" />

/** Team and Event pages that live under a hub rather than in the navigation. Members only. */
const hubPages: { id: string; label: string; description: string; href: string; icon: string; keywords?: string; anyOf?: readonly string[] }[] = [
  { id: 'war-room', label: 'War room', description: 'Every deliverable at risk, by committee and week', href: '/event?view=war-room', icon: 'event.warRoom', keywords: 'risk late overdue', anyOf: ['committee.manage', 'admin.configure', 'roles.manage'] },
  { id: 'guest-preview', label: 'Preview as guest', description: 'See what an invited speaker sees, with sample data', href: '/guest-preview', icon: 'visibility', keywords: 'speaker guest my part view as', anyOf: ['roles.manage', 'admin.configure'] },
  { id: 'borrow', label: 'Borrow equipment', description: 'Inventory: equipment and borrowed items, run by Logistics', href: '/event?view=inventory', icon: 'inventory', keywords: 'inventory equipment loan logistics mic' },
  { id: 'online-contest', label: 'Online contest', description: 'What is due, who runs it and the run checklist', href: '/event/online-contest', icon: 'event.contestBoard' },
  { id: 'tedify', label: 'TEDify', description: 'Breakout sessions, what is due and the run checklist', href: '/event/tedify', icon: 'event.tedifyBoard', keywords: 'breakout' },
  { id: 'nominations', label: 'Speaker nominations', description: 'The public nomination form and what people have sent', href: '/speakers?view=nominations', icon: 'speakers', keywords: 'nominate nominee nomination form responses submissions speaker' },
  { id: 'run-of-show', label: 'Run of show', description: 'The event-day running order and live stage view', href: '/event?view=run-of-show', icon: 'event.runOfShow', keywords: 'cues schedule program' },
  { id: 'visibility', label: 'Visibility and security', description: 'What members can see, and your devices', href: '/admin/visibility', icon: 'visibility', keywords: 'privacy hide calendar contacts sign out devices', anyOf: ['committee.manage', 'admin.configure'] },
  { id: 'agenda', label: 'Agenda', description: 'Committee work as a dated list', href: '/calendar?view=agenda', icon: 'agenda', keywords: 'list timeline schedule' },
  { id: 'gantt', label: 'Gantt chart', description: 'Committee work laid out over the weeks', href: '/calendar?view=gantt', icon: 'timeline', keywords: 'planning chart timeline plan weeks' },
  { id: 'free-time', label: 'Free time', description: 'Your class schedule, and when people can meet', href: '/calendar?view=free', icon: 'calendar', keywords: 'aisis class schedule screenshot when are you free available exams away meet' },
  { id: 'templates', label: 'Task templates', description: 'Sets of tasks to give out again', href: '/committee/tasks?view=templates', icon: 'committee.tasks', keywords: 'template checklist set repeat', anyOf: ['committee.manage', 'admin.configure'] },
  { id: 'my-requests', label: 'My requests', description: 'What you asked other committees for', href: '/requests/mine', icon: 'requests' },
  { id: 'who-to-ask', label: 'Who do I ask', description: 'Who to ask about a poster, a room, money or anything else', href: '/team/ask', icon: 'team.whoToAsk', keywords: 'help contact' },
  { id: 'committee-list', label: 'What each committee does', description: 'Every committee, who leads it and how to reach them', href: '/people?view=committees', icon: 'team.committeePages', keywords: 'committees teams departments heads' },
  { id: 'my-deliverables', label: 'Deliverables', description: 'Event outputs and who owns them', href: '/deliverables', icon: 'deliverables' },
  { id: 'roles', label: 'Roles and access', description: 'Give someone a role, or change what a role can do', href: '/admin/access', icon: 'admin', keywords: 'permissions', anyOf: ['roles.manage', 'admin.configure'] },
  { id: 'imports', label: 'Imports', description: 'Bring in tasks or people from a spreadsheet', href: '/admin/imports', icon: 'resources', keywords: 'csv', anyOf: ['roles.manage', 'admin.configure'] },
  { id: 'phases', label: 'Phases and statuses', description: 'The project phases, and what each status means', href: '/admin/process', icon: 'timeline', anyOf: ['admin.configure'] },
  // Views inside the round 10 pages (src/app/views): findable by name even though they are not in the sidebar.
  { id: 'event-qr', label: 'Event QR codes', description: 'Print item labels and the crew check-in code', href: '/event?view=qr', icon: 'qr', keywords: 'labels check-in' },
]
const askEntries = whoToAskEntries()
const LIMIT_PER_GROUP = 5

/**
 * Cmd+K / Ctrl+K: find pages, actions, tasks, people, committees, events, announcements, guides,
 * files and links, or quick-add a task ("Logistics: venue floorplan by Fri"). Results are ranked for
 * the person: their own work and committee first, then what they open often, then the best match.
 * Opens without animation: it is used many times a day. Full screen on phones.
 */
export function CommandPalette({ items }: { items: NavigationItem[] }) {
  const [open, setOpen] = useState(false)
  const [seed, setSeed] = useState<{ text: string; mode: PaletteMode; at: number }>({ text: '', mode: 'find', at: 0 })
  useEffect(() => {
    const keys = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') {
        event.preventDefault(); setSeed({ text: '', mode: 'find', at: Date.now() }); setOpen(value => !value)
      } else if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !typing(event.target)) {
        // "/" opens find too, like most search-first tools, unless the person is typing somewhere.
        event.preventDefault(); setSeed({ text: '', mode: 'find', at: Date.now() }); setOpen(true)
      }
    }
    const request = (event: Event) => {
      const detail = (event as CustomEvent<{ text?: unknown; mode?: unknown }>).detail
      setSeed({ text: typeof detail?.text === 'string' ? detail.text : '', mode: detail?.mode === 'add' ? 'add' : 'find', at: Date.now() })
      setOpen(true)
    }
    window.addEventListener('keydown', keys)
    window.addEventListener(paletteEvent, request)
    paletteListens(true)
    return () => { paletteListens(false); window.removeEventListener('keydown', keys); window.removeEventListener(paletteEvent, request) }
  }, [])
  return open ? <PaletteDialog key={seed.at} items={items} seed={seed.text} initialMode={seed.mode} onClose={() => setOpen(false)} /> : null
}

function typing(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
}

function PaletteDialog({ items, seed, initialMode, onClose }: { items: NavigationItem[]; seed: string; initialMode: PaletteMode; onClose: () => void }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const { gateway } = useShellServices()
  const navigate = useNavigate()
  const listId = useId(), titleId = useId(), statusId = useId()
  const input = useRef<HTMLInputElement>(null)
  const returnFocus = useRef<Element | null>(null)
  const [query, setQuery] = useState(seed)
  const [mode, setMode] = useState<PaletteMode>(initialMode)
  const [active, setActive] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [committees, setCommittees] = useState<Committee[]>([])
  const [actor, setActor] = useState<string | null>(null)
  const [managed, setManaged] = useState<string[]>([])
  const [people, setPeople] = useState<Person[]>([])
  const [draft, setDraft] = useState<QuickAdd | null>(null)
  const member = context && !isGuest(context) ? context : null
  const memberId = member?.memberId ?? null
  const termId = member?.termId
  const tasks = gateway?.tasks, search = gateway?.search
  const [recents] = useState(() => readRecents(memberId))

  useEffect(() => {
    returnFocus.current = document.activeElement
    input.current?.focus()
    // The page behind does not scroll while the palette is open (it is full screen on phones).
    const overflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.documentElement.style.overflow = overflow
      if (returnFocus.current instanceof HTMLElement) returnFocus.current.focus()
    }
  }, [])

  // Committee names for quick add come from the task form's own options.
  useEffect(() => {
    if (!termId || !tasks?.options) return
    let live = true
    void tasks.options(termId).then(options => { if (live && options) { setCommittees(options.units.map(unit => ({ id: unit.id, name: unit.name }))); setActor(options.actorId)
      setManaged(options.units.filter(unit => unit.canManage).map(unit => unit.id)); setPeople(options.members) } }, () => undefined)
    return () => { live = false }
  }, [termId, tasks])

  const trimmed = query.trim()
  const found = useFind(search, termId, mode === 'add' ? '' : trimmed, { zeroState: true, limit: trimmed ? 24 : 8, enabled: !!member && mode === 'find', attempt })
  const rows = useMemo(() => personalize(found.rows, recents.items), [found.rows, recents.items])
  const fresh = found.query === (mode === 'add' ? '' : trimmed.slice(0, 120))
  const searching = found.status === 'loading'

  const go = (to: string, remember?: Omit<RecentItem, 'at'>) => {
    if (remember) rememberItem(memberId, remember)
    if (trimmed.length >= 2) rememberQuery(memberId, trimmed)
    onClose(); void navigate(to)
  }
  const parsed = useMemo(() => trimmed.length >= 3 ? parseQuickAdd(trimmed, committees) : null, [trimmed, committees])
  const canCreate = !!member

  const pages = useMemo(() => {
    const extra = member ? hubPages.filter(page => !page.anyOf || page.anyOf.some(capability => member.capabilities.includes(capability))) : []
    // The menu first, in its own words, then the views inside pages, then anything left over.
    const nav: NavigationContext | null = member ? { audience: 'core', capabilities: member.capabilities as NavigationContext['capabilities'] } : null
    const groups = nav ? getMenu(nav) : []
    // Two groups have an "Overview", so a menu name gets its group's name where it would be unclear on its own.
    const places = groups.flatMap(group => group.entries.map(entry => ({ ...entry, label: entry.label === 'Overview' ? (group.id === 'all' ? 'All committees' : 'Committee overview') : group.id === 'setup' && entry.id !== 'setup-people' ? `Setup: ${entry.label}` : entry.label, keywords: entry.keywords ?? '' })))
    return [...places, ...extra, ...items.map(item => ({ ...item, icon: item.id, keywords: '' }))]
      .filter((item, index, all) => all.findIndex(other => other.href === item.href) === index)
  }, [items, member])

  const options = useMemo<Option[]>(() => {
    const list: Option[] = []
    const rowOption = (row: FindRow & { familiar?: boolean }, group = kindGroup[row.kind]): Option => {
      const Icon = kindIcon[row.kind] ?? fallbackIcon
      return {
        id: 'row:' + row.kind + row.id, group, label: row.title, detail: metaLine(row) || kindLabel[row.kind],
        hint: reasonLabel[row.reason] ?? (row.familiar ? 'You opened this' : undefined), late: isLate(row), highlight: true,
        icon: icon(Icon), run: () => go(row.href, { kind: row.kind, id: row.id, title: row.title, href: row.href, meta: metaLine(row) || kindLabel[row.kind] }),
      }
    }
    const actions: (Option & { keywords: string })[] = [
      ...(canCreate ? [{ id: 'new-task', group: 'Actions', label: 'New task', detail: 'Type a title, then a committee or date', icon: icon(SquarePlus), run: () => { setMode('add'); setQuery(''); setActive(0); input.current?.focus() }, keywords: 'add create todo to do' }] : []),
      ...(member?.capabilities.some(c => c === 'committee.manage' || c === 'admin.configure') ? [
        { id: 'add-link', group: 'Actions', label: 'Add a committee link', detail: 'A Drive folder, tracker or group chat', icon: icon(Link2), run: () => go('/files?add=1'), keywords: 'quick link drive folder gdrive google url new' },
        { id: 'add-event', group: 'Actions', label: 'Add an event or meeting', detail: 'It goes on the shared schedule', icon: icon(CalendarClock), run: () => go('/calendar?compose=1'), keywords: 'new calendar meeting schedule create' }] : []),
      ...(member ? [{ id: 'ask', group: 'Actions', label: 'Ask another committee', detail: 'Send a request for a room, budget, poster or a hand', icon: icon(Send), run: () => go('/requests'), keywords: 'new request help room budget poster equipment' }] : []),
      ...(member ? [{ id: 'my-asks', group: 'Actions', label: 'My requests', detail: 'What you asked other committees for', icon: icon(Send), run: () => go('/requests/mine'), keywords: 'ask help request room budget poster' }] : []),
      ...(member ? [{ id: 'ask-tedx', group: 'Actions', label: 'Ask TEDx a question', detail: 'An outside AI that knows the TEDx rules', icon: icon(Sparkles), run: () => { onClose(); openAskTedx() }, keywords: 'ai assistant rules help question' }] : []),
      { id: 'reminders', group: 'Actions', label: 'Turn on reminders', detail: 'Alerts', icon: icon(Bell), run: () => go('/account#alerts'), keywords: 'notifications email alerts push' },
      ...(member ? [{ id: 'telegram', group: 'Actions', label: 'Connect Telegram', detail: 'Get deadlines as Telegram messages', icon: icon(Send), run: () => go('/account#telegram'), keywords: 'telegram reminders alerts chat' },
        { id: 'team-calendar', group: 'Actions', label: 'Add the team calendar', detail: 'Meetings and deadlines in your Google Calendar', icon: icon(CalendarPlus), run: () => go('/account#calendar'), keywords: 'google calendar subscribe schedule' }] : []),
      { id: 'tour', group: 'Actions', label: 'Replay the tour', detail: 'A two-minute walk through the app', icon: icon(ArrowRight), run: () => { onClose(); replayTour() }, keywords: 'help tutorial guide' },
    ]
    const pageOption = (item: typeof pages[number]): Option => {
      const Icon = navIcon(item.icon)
      return { id: 'page:' + item.id + item.href, group: 'Pages', label: item.label, detail: item.description, icon: icon(Icon), highlight: true,
        run: () => go(item.href, { kind: 'page', id: item.id, title: item.label, href: item.href, meta: item.description }) }
    }

    // ---------- quick add ----------
    if (mode === 'add' || (parsed && canCreate && (parsed.committee || parsed.dueOn))) {
      if (parsed && canCreate && parsed.title.length >= 2) {
        list.push({ id: 'quick-add', group: 'Add a task', label: `Add task "${parsed.title}"`, detail: [parsed.committee?.name, parsed.dueOn ? 'due ' + formatDayLabel(parsed.dueOn) : null].filter(Boolean).join(' · ') || 'No committee or date yet', icon: icon(SquarePlus), run: () => setDraft(parsed) })
      }
      if (mode === 'add') return list
    }

    // ---------- nothing typed: your work, what you opened, recent searches ----------
    if (!trimmed) {
      if (member && fresh) list.push(...rows.slice(0, 3).map(row => rowOption(row, 'Your open work')))
      const shown = new Set(list.map(o => o.id))
      list.push(...recents.items.slice(0, 3).filter(item => !shown.has('row:' + item.kind + item.id)).map(item => {
        const Icon = item.kind === 'page' ? navIcon(item.id) : kindIcon[item.kind] ?? fallbackIcon
        return { id: 'recent:' + item.href, group: 'Opened recently', label: item.title, detail: item.meta, icon: icon(Icon), run: () => go(item.href, { kind: item.kind, id: item.id, title: item.title, href: item.href, meta: item.meta }) }
      }))
      list.push(...recents.queries.slice(0, 3).map(q => ({ id: 'q:' + q, group: 'Recent searches', label: q, icon: icon(History), run: () => { setQuery(q); setActive(0); input.current?.focus() } })))
      list.push(...actions.filter(a => ['new-task', 'ask-tedx', 'add-link', 'add-event', 'ask'].includes(a.id)))
      // Everything there is, so people can look through it when they don't know the name.
      list.push(...pages.map(pageOption).map(option => ({ ...option, group: 'All pages' })))
      return list
    }

    // ---------- typed: local matches and server results, best first ----------
    const scoredPages = pages.map(item => ({ item, score: localScore(trimmed, item.label, item.description + ' ' + item.keywords) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score)
    const scoredActions = actions.map(a => ({ a, score: localScore(trimmed, a.label, (a.detail ?? '') + ' ' + a.keywords) })).filter(x => x.score > 0).sort((a, b) => b.score - a.score)
    const strongPage = (scoredPages[0]?.score ?? 0) >= 600 || (scoredActions[0]?.score ?? 0) >= 600

    const serverRows = fresh || searching ? rows : []
    // Groups appear in the order of their best row, each capped so one kind cannot crowd the rest.
    const groups = new Map<string, Option[]>()
    for (const row of serverRows) {
      const group = kindGroup[row.kind]
      const bucket = groups.get(group) ?? []
      if (bucket.length < LIMIT_PER_GROUP) bucket.push(rowOption(row))
      groups.set(group, bucket)
    }
    const local: Option[] = [...scoredActions.slice(0, 3).map(x => x.a), ...scoredPages.slice(0, 5).map(x => pageOption(x.item))]
    if (strongPage) list.push(...local)
    // The single best server hit leads when it is an exact reference or the person's own work.
    for (const bucket of groups.values()) list.push(...bucket)
    if (!strongPage) list.push(...local)
    if (member) {
      list.push(...askEntries.map(entry => ({ entry, score: localScore(trimmed, entry.label, entry.keywords) })).filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score).slice(0, 3)
        .map(({ entry }) => ({ id: entry.id, group: entry.group, label: entry.label, detail: entry.detail, icon: icon(navIcon('team.whoToAsk')), run: () => go(entry.href) })))
    }
    if (member && trimmed.length >= 4) list.push({ id: 'ask-tedx-now', group: 'More', label: `Ask TEDx: "${trimmed}"`, detail: 'An outside AI that knows the TEDx rules answers', icon: icon(Sparkles), run: () => { onClose(); openAskTedx({ ask: trimmed }) } })
    if (member && trimmed.length >= 2) list.push({ id: 'find', group: 'More', label: `See all results for "${trimmed}"`, detail: 'Filter by tasks, people, calendar and more', icon: icon(Search), run: () => go('/search?q=' + encodeURIComponent(trimmed)) })
    if (parsed && canCreate && !parsed.committee && !parsed.dueOn && parsed.title.length >= 3) {
      list.push({ id: 'quick-add-plain', group: 'More', label: `Add task "${parsed.title}"`, detail: 'No committee or date yet', icon: icon(SquarePlus), run: () => setDraft(parsed) })
    }
    return list
    // `go` is recreated each render but only remembers, closes and navigates; options follow the inputs.
  }, [trimmed, parsed, canCreate, rows, fresh, searching, pages, mode, member, recents])

  const current = Math.min(active, Math.max(options.length - 1, 0))
  const realMatches = options.filter(o => o.id !== 'find' && o.id !== 'ask-tedx-now' && o.id !== 'quick-add-plain' && o.id !== 'quick-add').length
  const noMatches = !!trimmed && mode === 'find' && !searching && (found.status !== 'loading') && realMatches === 0 && !options.some(o => o.id === 'quick-add')
  const failed = found.status === 'error'

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopPropagation()
      if (draft) { setDraft(null); input.current?.focus() } else if (mode === 'add') { setMode('find'); setQuery('') } else onClose()
      return
    }
    if (event.key === 'Tab') {
      // Keep focus inside the palette.
      const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input, select, button:not(:disabled), [href]'))
      const first = focusable[0], last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      return
    }
    if (draft || event.target !== input.current) return
    const count = Math.max(options.length, 1)
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive((current + 1) % count) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive((current - 1 + count) % count) }
    else if (event.key === 'PageDown') { event.preventDefault(); setActive(Math.min(current + 5, count - 1)) }
    else if (event.key === 'PageUp') { event.preventDefault(); setActive(Math.max(current - 5, 0)) }
    else if (event.key === 'Enter' && options[current]) { event.preventDefault(); options[current].run() }
  }

  useEffect(() => { document.getElementById(`${listId}-${current}`)?.scrollIntoView({ block: 'nearest' }) }, [current, listId])

  const statusText = mode === 'add' ? '' : searching ? 'Searching…' : failed
    ? (found.denied ? 'Search needs you to sign in again, but pages and actions still work.' : 'Search isn\'t working right now, but pages and actions still are.')
    : noMatches ? `No matches for "${trimmed}".` : trimmed && fresh ? `${realMatches} ${realMatches === 1 ? 'result' : 'results'}.` : ''

  const grouped: { group: string; items: { option: Option; index: number }[] }[] = []
  options.forEach((option, index) => {
    const last = grouped[grouped.length - 1]
    if (last && last.group === option.group) last.items.push({ option, index })
    else grouped.push({ group: option.group, items: [{ option, index }] })
  })

  return <div className="palette" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) onClose() }}>
    <div className="palette__panel" role="dialog" aria-modal="true" aria-labelledby={titleId} onKeyDown={keys}>
      <h2 className="visually-hidden" id={titleId}>{mode === 'add' ? 'Add a task' : 'Find or add'}</h2>
      {draft ? <QuickAddConfirm draft={draft} committees={committees} actor={actor} termId={termId!} people={people}
        managed={member?.capabilities.includes('committee.manage') || member?.capabilities.includes('roles.manage') ? managed : []} onBack={() => { setDraft(null); input.current?.focus() }} onDone={to => go(to)} /> : <>
        <div className="palette__search">
          {mode === 'add' ? <SquarePlus className="icon" size={20} strokeWidth={1.75} aria-hidden="true" /> : <Search className="icon" size={20} strokeWidth={1.75} aria-hidden="true" />}
          <input ref={input} className="palette__input" value={query} enterKeyHint="go" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
            placeholder={mode === 'add' ? 'Task title, like "Logistics: floor plan by Fri"' : member ? 'Search, or ask TEDx a question' : 'Search pages…'}
            role="combobox" aria-expanded={options.length > 0} aria-controls={listId} aria-activedescendant={options.length ? `${listId}-${current}` : undefined}
            aria-autocomplete="list" aria-label={mode === 'add' ? 'New task title' : 'Search the workspace'} aria-describedby={statusId}
            maxLength={200} onChange={event => { setQuery(event.target.value); setActive(0) }} />
          {searching ? <span className="dot-ring" aria-hidden="true" /> : null}
          {query ? <button className="icon-button palette__clear" type="button" aria-label="Clear the search" onClick={() => { setQuery(''); setActive(0); input.current?.focus() }}><RotateCcw className="icon" size={16} strokeWidth={1.75} aria-hidden="true" /></button> : null}
          <button className="icon-button palette__close" type="button" aria-label="Close" onClick={onClose}><X className="icon" size={20} strokeWidth={1.75} aria-hidden="true" /><span className="palette__close-text">Cancel</span></button>
        </div>
        {mode === 'add' ? <p className="palette__mode">You are adding a task. Name a committee with "Logistics:" or "#FIN", and a date like "by Fri" or "3 Dec". <button type="button" className="palette__link" onClick={() => { setMode('find'); setQuery(''); input.current?.focus() }}>Search instead</button></p> : null}
        <div className={`palette__results${searching && !fresh ? ' is-stale' : ''}`} id={listId} role="listbox" aria-label="Results" aria-busy={searching || undefined}>
          {noMatches ? <div className="palette__empty">
            <StageEmptyState level={3} compact art="noMatches" title={`No matches for "${trimmed.length > 40 ? trimmed.slice(0, 40) + '…' : trimmed}"`}
              description={member ? 'Check the spelling, try fewer words, or search by reference, like TASK-012.' : 'Check the spelling, or try fewer words.'} />
            {member ? <div className="palette__suggest">
              <button type="button" className="button button--secondary button--sm" onClick={() => go('/team/ask?q=' + encodeURIComponent(trimmed))}><UserRoundSearch size={16} strokeWidth={1.75} aria-hidden="true" />Who do I ask?</button>
              <button type="button" className="button button--quiet button--sm" onClick={() => { setQuery(''); setActive(0); input.current?.focus() }}>Clear the search</button>
            </div> : null}
          </div> : null}
          {grouped.map(({ group, items: entries }) => <div key={group} role="group" aria-label={group} className="palette__section">
            <div className="palette__group" aria-hidden="true">{group}</div>
            {entries.map(({ option, index }) => <div key={option.id} id={`${listId}-${index}`} role="option" aria-selected={index === current}
              className={`palette__option${index === current ? ' is-active' : ''}`}
              onMouseMove={() => { if (index !== current) setActive(index) }} onClick={option.run}>
              <span className="palette__icon">{option.icon}</span>
              <span className="palette__label">
                <span className="palette__title">{option.highlight ? <Highlight text={option.label} query={trimmed} /> : option.label}</span>
                {option.detail || option.hint ? <span className={`palette__detail${option.late ? ' is-late' : ''}`}>{option.hint ? <span className="palette__hint-chip">{option.hint}</span> : null}{option.detail}</span> : null}
              </span>
              {index === current ? <CornerDownLeft className="palette__enter" size={16} strokeWidth={1.75} aria-hidden="true" /> : null}
            </div>)}
          </div>)}
          {!trimmed && member && fresh && !rows.length && mode === 'find' ? <p className="palette__note">Nothing open is assigned to you. Type to search everything you can see.</p> : null}
          {failed ? <div className="palette__note palette__note--error">
            <span>{found.denied ? 'Search needs you to sign in again.' : 'Search isn\'t working right now.'} Pages and actions still work.</span>
            {!found.denied ? <button type="button" className="button button--quiet button--sm" onClick={() => setAttempt(n => n + 1)}>Try again</button> : null}
          </div> : null}
        </div>
        <p className="visually-hidden" id={statusId} role="status" aria-live="polite">{statusText}</p>
        <div className="palette__footer" aria-hidden="true">
          <span><kbd><ArrowUp size={12} strokeWidth={2} /></kbd><kbd><ArrowDown size={12} strokeWidth={2} /></kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span>
          {mode === 'find' && canCreate ? <span className="palette__footer-tip">Tip: type "Logistics: floor plan by Fri" to add a task</span> : null}
        </div>
      </>}
    </div>
  </div>
}

function QuickAddConfirm({ draft, committees, actor, termId, people, managed, onBack, onDone }: {
  draft: QuickAdd; committees: Committee[]; actor: string | null; termId: string; people: Person[]
  /** Committees this person can hand work out in (heads and PMs). Empty for members. */
  managed: string[]; onBack: () => void; onDone: (to: string) => void
}) {
  const { gateway } = useShellServices()
  const canAssign = managed.length > 0
  // "for Pia" / "@Pia": only heads can give work out, so only they get the name parsed into the picker.
  const [mention] = useState(() => findPersonMention(draft.title, people))
  const picked = canAssign && mention?.person ? mention.person : null
  const [title, setTitle] = useState(picked && mention ? mention.rest : draft.title)
  // Heads default to their own committee, not Personal: handing out work is why they are here.
  const [unit, setUnit] = useState(draft.committee?.id ?? (canAssign ? managed[0] : ''))
  const [assignee, setAssignee] = useState(picked?.id ?? actor ?? '')
  const [dueOn, setDueOn] = useState(draft.dueOn ?? '')
  const [error, setError] = useState('')
  const key = useRef(crypto.randomUUID())
  const first = useRef<HTMLInputElement>(null)
  useEffect(() => { first.current?.focus() }, [])
  useEffect(() => { if (!assignee && actor) setAssignee(actor) }, [actor, assignee])
  const directory = usePeopleOptions(canAssign ? termId : null).people
  const tasks = gateway?.tasks
  const showPicker = canAssign && !!unit && managed.includes(unit)
  const assigneeId = showPicker ? assignee || actor : actor
  const assigneeName = assigneeId && assigneeId !== actor ? people.find(p => p.id === assigneeId)?.name ?? null : null
  const formLink = '/tasks?' + new URLSearchParams({ compose: '1', title, ...(dueOn ? { due: dueOn } : {}), ...(unit ? { committee: unit } : {}) }).toString()

  async function create(): Promise<boolean> {
    if (!tasks?.execute || !title.trim()) return false
    setError('')
    const result = await tasks.execute({ command: 'create', termId, data: {
      title: title.trim(), summary: '', body: '', leadUnitId: unit || null, parentId: null, dueOn: dueOn || null, dueAt: null,
      classification: 'restricted', taskType: 'ordinary', assigneeId, assignedUnitId: unit || null, collaborators: [], checklist: [], reason: 'Quick add',
    } }, key.current)
    if (result.ok) { window.setTimeout(() => onDone('/tasks/' + result.value.workItemId), 500); return true }
    if (!result.error.retryable) key.current = crypto.randomUUID()
    setError(result.error.message || 'Could not add the task. Please try again.')
    return false
  }

  const mentionNote = !mention ? null
    : !canAssign ? `Only a committee head can give tasks to someone else, so this one is yours. "${mention.text}" stays in the title.`
    : picked ? `Set to ${picked.name} from "${mention.text}". Change it below if that's wrong.`
    : `No one here is called "${mention.name}", so pick who it's for below.`
  const hint = !unit ? 'This task is only for you, and it starts as To do.'
    : showPicker ? (assigneeName ? `It starts as To do and goes to ${assigneeName}.` : 'It starts as To do. Pick who does it or keep it yourself.')
    : 'It starts as To do and is assigned to you.'

  return <form className="palette__confirm" onSubmit={event => { event.preventDefault() }}>
    <p className="palette__confirm-title">New task</p>
    <label className="palette__field"><span>Title</span><input placeholder="Example: Book the sound check" ref={first} value={title} maxLength={240} required onChange={event => setTitle(event.target.value)} /></label>
    {mentionNote ? <p className={`palette__hint palette__hint--note${mention && canAssign && !picked ? ' is-warn' : ''}`} role="status">{mentionNote}</p> : null}
    <div className="palette__chips">
      <label className="palette__field"><span>Committee</span>
        <select value={unit} onChange={event => { setUnit(event.target.value); if (!managed.includes(event.target.value) && actor) setAssignee(actor) }}>
          <option value="">Personal</option>
          {committees.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <label className="palette__field"><span>Due</span><input type="date" value={dueOn} onChange={event => setDueOn(event.target.value)} /></label>
    </div>
    {showPicker ? <div className="palette__field"><label htmlFor="quick-assignee">Who's doing it?</label>
      <PersonPicker id="quick-assignee" value={assigneeId ?? ''} onChange={setAssignee}
        options={personOptions(labelPeople(people, directory, 'memberId'), { selfId: actor ?? undefined })} /></div> : null}
    <p className="palette__hint">{hint} Add details and a checklist on the task page.</p>
    {error ? <p className="palette__error" role="alert">{error}</p> : null}
    <div className="palette__actions">
      <Button variant="quiet" type="button" onClick={onBack}>Back</Button>
      <Button variant="secondary" type="button" onClick={() => onDone(formLink)}>Open task form</Button>
      {tasks?.execute ? <Button type="button" disabled={!title.trim() || !actor} pendingLabel="Adding…" successLabel="Added" onClick={() => create()}>Add task</Button> : null}
    </div>
  </form>
}
