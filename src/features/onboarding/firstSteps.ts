import { useEffect, useRef, useState } from 'react'
import type { AuthGateway } from '../auth/gateway'
import { useAlertChannels } from '../notifications/channels'
import { useTelegramStatus } from '../reach/useTelegramStatus'
import { readUndated } from '../tasks/NoDueDate'
import type { Progress, ResourcesApi } from '../resources/api'
import { onPageReturn } from '../../lib/pageReturn'
import type { LearnerRole } from './role'
import { useVisits, type Visit } from './visits'

/**
 * The short list on Start here. Nobody ticks it by hand: every item is read from the real thing
 * (a finished task, a linked Telegram, no task without a date) or from opening the page it is about.
 */
export type FirstStepId = 'reminders' | 'work' | 'files' | 'ask' | 'profile' | 'schedule' | 'approve' | 'assign' | 'dates' | 'links' | 'committees' | 'people' | 'setup'
export type FirstStep = { id: FirstStepId; title: string; why: string; to: string; done: boolean }

const copy: Record<FirstStepId, { title: string; why: string; to: string }> = {
  reminders: { title: 'Turn on a reminder', why: 'A deadline then finds you while the portal is closed.', to: '/account#alerts' },
  work: { title: 'Finish your first task', why: 'Open it, do it, and press Mark done.', to: '/tasks' },
  files: { title: 'Open your committee\'s files', why: 'The Drive folder, trackers and group chat are there.', to: '/files' },
  ask: { title: 'See who to ask for what', why: 'Pick what you need, and it shows who handles it.', to: '/help' },
  profile: { title: 'Add how people can reach you', why: 'Your Messenger or Telegram name is enough.', to: '/account#profile' },
  schedule: { title: 'Add your class schedule', why: 'A screenshot from AISIS is enough, and meetings then avoid your classes.', to: '/calendar?view=free' },
  approve: { title: 'Look at what waits for your OK', why: 'Finished work and requests land in To approve.', to: '/approve' },
  assign: { title: 'Give someone a task', why: 'It shows up on their Today right away.', to: '/tasks?new=1' },
  dates: { title: 'Put a date on every task', why: 'Tasks without one never remind anyone.', to: '/committee' },
  links: { title: 'Add your committee\'s folder', why: 'Members then find it under Files and links.', to: '/files' },
  committees: { title: 'See how every committee is doing', why: 'The ones that need you are at the top.', to: '/committees' },
  people: { title: 'Check who has signed in', why: 'You can nudge anyone who hasn\'t yet.', to: '/team/setup' },
  setup: { title: 'See what is still missing in Setup', why: 'Each line opens the place that fixes it.', to: '/admin' },
}
const lists: Record<Exclude<LearnerRole, 'guest'>, FirstStepId[]> = {
  member: ['work', 'reminders', 'schedule', 'files', 'ask', 'profile'],
  checker: ['approve', 'reminders', 'schedule', 'work', 'ask', 'profile'],
  head: ['assign', 'dates', 'approve', 'links', 'reminders'],
  pm: ['committees', 'approve', 'people', 'setup', 'reminders'],
}

/**
 * Where a tick is kept on the server, so it stays on every device. The server accepts a fixed set of
 * item names (set_onboarding_progress), older than this list, so each one is reused for the closest
 * thing. Items missing here are read live every time. 'tour' holds the whole list: done or hidden.
 */
const slot: Partial<Record<FirstStepId, string>> = { work: 'work', ask: 'contacts', profile: 'profile', approve: 'gates', files: 'practice', committees: 'work', people: 'contacts', setup: 'practice' }
const visited: Partial<Record<FirstStepId, Visit>> = { files: 'files', ask: 'ask', approve: 'approve', committees: 'committees', people: 'people', setup: 'setup' }
const listItem = 'tour'
const saved = (progress: readonly Progress[], item: string) => progress.find(p => p.item === item && p.revision === 1)

type Facts = { profile?: boolean; work?: boolean; assign?: boolean | 'none'; dates?: boolean; links?: boolean; schedule?: boolean }

/** Reads only what this role's list asks about. A read that fails counts as not done. */
async function readFacts(gateway: AuthGateway, term: string, ids: FirstStepId[], known: (id: FirstStepId) => boolean): Promise<Facts> {
  const want = (id: FirstStepId) => ids.includes(id) && !known(id)
  const { profile, tasks, committeeSetup } = gateway
  const [contact, finished, undated, hours, mine] = await Promise.all([
    want('profile') && profile ? profile.read(term).then(p => !!(p.messenger || p.telegram), () => false) : false,
    want('work') && tasks?.list ? tasks.list(term, 1, 'assigned', { states: ['done'] }).then(r => r.items.some(t => t.state === 'done'), () => false) : false,
    want('dates') && tasks?.list ? readUndated(tasks.list.bind(tasks), term).then(rows => rows.length === 0, () => false) : false,
    want('schedule') && gateway.freeTime ? gateway.freeTime.mine(term).then(r => r.ok && r.value.updatedAt !== null, () => false) : false,
    // Not loadSetup(): that one also creates setup tasks.
    (want('assign') || want('links')) && committeeSetup ? committeeSetup.mine(term).catch(() => null) : null,
  ])
  const items = mine?.scope === 'head' ? mine.units.flatMap(unit => unit.items) : []
  const given = items.filter(i => i.key === 'member_tasks'), links = items.filter(i => i.key === 'links')
  return {
    profile: contact, work: finished, dates: undated, schedule: hours,
    // A head on their own has nobody to give a task to, so the item leaves the list.
    assign: given.length > 0 && given.every(i => i.total === 0) ? 'none' : given.some(i => i.done || (i.count ?? 0) > 0),
    links: links.length > 0 && links.every(i => i.done),
  }
}

export type FirstSteps = {
  /** loading: not known yet. hidden: finished earlier or put away. */
  status: 'loading' | 'hidden' | 'open' | 'finished'
  steps: FirstStep[]
  hide: () => Promise<boolean>
}

export function useFirstSteps({ gateway, api, term, who, role, progress }: {
  gateway: AuthGateway | undefined; api: ResourcesApi; term: string; who: string; role: LearnerRole
  /** The person's saved progress (read_resources), or null while it loads. */
  progress: readonly Progress[] | null
}): FirstSteps {
  const guest = role === 'guest'
  const put = progress ? saved(progress, listItem) : undefined
  // Decided once per visit, so the list says goodbye on the page where it was finished.
  const [away, setAway] = useState<boolean | null>(null)
  if (away === null && progress) setAway(!!put)
  const active = !guest && away === false
  const [facts, setFacts] = useState<Facts | null>(null)
  const [epoch, setEpoch] = useState(0)
  const visits = useVisits(who)
  const notifications = active ? gateway?.notifications : undefined
  const { channels } = useAlertChannels(notifications, notifications ? term : undefined)
  const telegram = useTelegramStatus(notifications?.telegram, notifications ? term : undefined)
  const ids = guest ? [] : lists[role]
  const ticked = (id: FirstStepId) => !!progress && !!slot[id] && saved(progress, slot[id])?.state === 'done'
  const latest = useRef(ticked)
  useEffect(() => { latest.current = ticked })

  useEffect(() => active ? onPageReturn(() => setEpoch(n => n + 1)) : undefined, [active])
  useEffect(() => {
    if (!active || !gateway) return
    let live = true
    void readFacts(gateway, term, lists[role], id => latest.current(id)).then(value => { if (live) setFacts(value) })
    return () => { live = false }
  }, [active, gateway, term, role, epoch])

  const reached = !!notifications && (channels.email === 'on' || channels.device === 'on' || telegram?.state === 'linked')
  const steps = ids.filter(id => id !== 'assign' || facts?.assign !== 'none').map(id => {
    const place = visited[id]
    return { id, ...copy[id], done: ticked(id) || (!!place && visits.includes(place)) || (id === 'reminders' ? reached : facts?.[id as keyof Facts] === true) }
  })
  const checking = !!notifications && (channels.email === 'loading' || channels.device === 'loading' || telegram === undefined)
  const known = active && !!facts && !checking
  const finished = known && steps.every(step => step.done)

  // Save new ticks one after the other. A tick that doesn't save is simply tried again next time.
  const unsaved = known && progress ? [...steps.filter(step => step.done && slot[step.id] && !ticked(step.id)).map(step => slot[step.id]!), ...(finished && !put ? [listItem] : [])].join(',') : ''
  const progressRef = useRef(progress)
  useEffect(() => { progressRef.current = progress })
  const sent = useRef(new Set<string>())
  useEffect(() => {
    void (async () => {
      for (const item of unsaved.split(',').filter(i => i && !sent.current.has(i))) {
        sent.current.add(item)
        await api.run({ kind: 'progress', term, item, revision: 1, state: 'done', version: saved(progressRef.current ?? [], item)?.version ?? 0 }, crypto.randomUUID()).catch(() => undefined)
      }
    })()
  }, [unsaved, api, term])

  async function hide(): Promise<boolean> {
    const result = await api.run({ kind: 'progress', term, item: listItem, revision: 1, state: 'skipped', version: put?.version ?? 0 }, crypto.randomUUID())
    if (result.ok) setAway(true)
    return result.ok
  }
  return { status: guest || away ? 'hidden' : !known ? 'loading' : finished ? 'finished' : 'open', steps, hide }
}
