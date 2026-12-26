import type { AuthoringContext } from './commands'
import type { Deliverable, DeliverableTasks } from './api'
import type { Readiness } from './readiness-api'

/** The four steps every deliverable goes through, in the words people see. */
export const steps = ['Plan it', 'Do the work', 'Get it checked', 'Done'] as const
/** Parts of the page a missing item can point to. */
export type Place = 'tasks' | 'edit' | 'help' | 'approvals' | 'checks'
export type FlowAction = 'open_task' | 'approve_proposal' | 'start' | 'submit' | 'review' | 'take_back' | 'reopen' | Place
export type Missing = { key: string; label: string; hint: string; place: Place | null }
export type Flow = {
  /** 0 to 3, or null when it was cancelled. */
  step: number | null
  title: string
  text: string
  /** `to`: the page the button opens, when it is a link. */
  action: { kind: FlowAction; label: string; main: boolean; to?: string } | null
  second: { kind: FlowAction; label: string } | null
  missing: Missing[]
}

/** The server fills this in whenever any check is open, so it says nothing about being stuck. */
const generic = 'Required scope or review checks are pending.'
/** Open tasks are normal work. Only a written reason counts as stuck. */
export const stuckReason = (item: Pick<Deliverable, 'blocked' | 'blocker'>) => item.blocked && item.blocker && item.blocker !== generic ? item.blocker : null

export function stateWords(item: Pick<Deliverable, 'workflowState' | 'readiness' | 'reviewRequired'>): { state: string; label: string } {
  const state = item.workflowState ?? item.readiness
  if (item.reviewRequired && (state === 'accepted' || state === 'submitted')) return { state: 'pending', label: 'Needs another check' }
  const label: Record<string, string> = { proposed: 'Waiting for approval', draft: 'Planned', not_started: 'Planned', in_progress: 'In progress', blocked: 'In progress', blocked_provisional: 'In progress',
    pending_gate_verification: 'In progress', submitted: 'Being checked', ready_for_acceptance: 'Being checked', accepted: 'Done', cancelled: 'Cancelled' }
  const tone: Record<string, string> = { proposed: 'pending', blocked: 'in_progress', blocked_provisional: 'in_progress', pending_gate_verification: 'in_progress', ready_for_acceptance: 'submitted' }
  return { state: tone[state] ?? state, label: label[state] ?? 'In progress' }
}

const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

function missingItems(item: Deliverable, readiness: Readiness | null, tasks: DeliverableTasks | null): Missing[] {
  const open = tasks ? tasks.total - tasks.done : null
  const closed = readiness ? new Set(readiness.blockers)
    : new Set([...(item.tasksComplete === false ? ['tasks'] : []), ...(item.gates.finance === 'pending' ? ['finance'] : []), ...(item.gates.publicity === 'pending' ? ['publicity'] : []), ...(!item.owner.active ? ['owner'] : [])])
  const all: Missing[] = [
    { key: 'owner', label: 'Pick a new owner', hint: `${item.owner.name} is no longer on the team.`, place: 'edit' },
    { key: 'criteria', label: 'Finish the plan', hint: 'Add the outcome, what counts as done and a due date.', place: 'edit' },
    { key: 'tasks', label: open ? `Finish ${plural(open, 'open task')}` : 'Finish its tasks', hint: 'Every task inside it needs to be done.', place: 'tasks' },
    { key: 'dependencies', label: 'Clear what its tasks wait on', hint: 'At least one task is waiting on another task.', place: 'tasks' },
    { key: 'contributions', label: 'Get the help you asked for', hint: 'Another committee still has to finish its part.', place: 'help' },
    { key: 'handoffs', label: 'Finish the handover', hint: 'Someone still has to accept work that was handed to them.', place: 'tasks' },
    { key: 'finance', label: 'Get the budget approved', hint: 'Finance signs this off.', place: 'approvals' },
    { key: 'publicity', label: 'Get the publicity approved', hint: 'Multimedia and Creative Design signs this off.', place: 'approvals' },
    { key: 'external', label: 'Save the outside approval', hint: 'For example, a permit from the school.', place: 'checks' },
    { key: 'policy', label: 'Find someone to check it', hint: 'The lead committee needs a head or a PM who isn\'t the owner.', place: null },
    { key: 'recordedBlocker', label: 'Sort out what is in the way', hint: stuckReason(item) ?? 'Ask the owner what is holding it up.', place: null },
  ]
  return all.filter(m => closed.has(m.key))
}

/** What happens next, who does it, and the one button for the person looking at the page. */
export function flowOf({ item, authoring, readiness, tasks, me }: {
  item: Deliverable; authoring: Pick<AuthoringContext, 'actions' | 'editable'> | null; readiness: Readiness | null; tasks: DeliverableTasks | null; me: string | null
}): Flow {
  const mine = me !== null && item.owner.id === me
  const owner = item.owner.name
  const committee = item.leadUnit?.name
  const checker = committee ? `A head of ${committee} or a PM` : 'A head or a PM'
  const can = (a: string) => !item.archivedAt && !!authoring?.actions.some(x => x === a)
  const state = item.workflowState ?? (item.readiness === 'accepted' ? 'accepted' : item.readiness === 'cancelled' ? 'cancelled' : item.readiness === 'ready_for_acceptance' ? 'submitted' : item.readiness === 'not_started' ? 'draft' : 'in_progress')
  const base = { second: null, missing: [] as Missing[], action: null }

  if (state === 'cancelled') return { ...base, step: null, title: 'This was cancelled', text: 'Nothing more needs to happen, but the record stays here.' }
  if (item.archivedAt) return { ...base, step: state === 'accepted' ? 3 : null, title: 'This is archived', text: 'You can still read it, but it can\'t be changed.' }

  if ((state === 'accepted' || state === 'submitted') && item.reviewRequired) return { ...base, step: 2, title: 'It needs another check', text: `Something changed after it was sent, so ${mine ? 'reopen it and send it again' : `${owner} needs to send it again`}.`,
    action: readiness?.canReopen ? { kind: 'reopen', label: 'Reopen it', main: mine } : null }
  if (state === 'accepted') return { ...base, step: 3, title: 'This is done', text: 'It was checked and accepted.', second: readiness?.canReopen ? { kind: 'reopen', label: 'Reopen it' } : null }

  if (state === 'proposed') return can('approve_proposal')
    ? { ...base, step: 0, title: 'Should the team do this?', text: `${owner} suggested it. Read the plan, then approve it if it makes sense.`, action: { kind: 'approve_proposal', label: 'Approve it', main: true } }
    : { ...base, step: 0, title: 'Waiting for approval', text: `${checker} needs to approve this idea before work starts.` }

  const missing = missingItems(item, readiness, tasks)

  if (state === 'submitted') {
    if (missing.length) return { ...base, step: 2, missing, title: 'It can\'t be accepted yet', text: 'It was sent for checking, but something is still open.', second: readiness?.canReopen && mine ? { kind: 'take_back', label: 'Take it back' } : null }
    if (readiness?.canAccept) return { ...base, step: 2, title: 'Ready for you to check', text: `${owner} says this is finished. Look at the work, then accept it or send it back.`, action: { kind: 'review', label: 'Check the work', main: true } }
    return { ...base, step: 2, title: 'Waiting to be checked', text: `${checker} looks at it next.`, second: readiness?.canReopen && mine ? { kind: 'take_back', label: 'Take it back' } : null }
  }

  if (state === 'draft') {
    if (can('start')) return { ...base, step: 0, title: 'Ready to start?', text: 'Check that the plan is right, then start the work.', action: { kind: 'start', label: 'Start the work', main: true } }
    return { ...base, step: 0, title: 'Not started yet', text: `${owner} or a committee head starts it.` }
  }

  if (missing.length) {
    const only = missing.length === 1 ? missing[0] : null
    const then = `${mine ? 'you' : owner} can send it for checking`
    const canEdit = !!authoring?.editable
    // The tasks are right under this card, so a button only helps when one of them is yours.
    const yours = me === null ? undefined : tasks?.items.find(t => t.assigneeId === me && !['done', 'cancelled', 'ready_for_review'].includes(t.state))
    return { ...base, step: 1, missing: only ? [] : missing,
      title: only ? only.label : `${missing.length} things left`,
      text: only ? only.key === 'tasks' ? `After that, ${then}.` : `${only.hint} After that, ${then}.` : `Once these are sorted, ${then}.`,
      action: yours && (!only || only.key === 'tasks') ? { kind: 'open_task', label: 'Open your task', main: true, to: '/tasks/' + yours.id } : only?.place && only.place !== 'tasks' && (only.place !== 'edit' || canEdit) ? { kind: only.place, label: { edit: 'Edit the plan', help: 'See who is helping', approvals: 'See the approval', checks: 'Open the checks' }[only.place as Exclude<Place, 'tasks'>], main: false } : null }
  }
  if (readiness?.canSubmit) return { ...base, step: 1, title: 'Is it finished?', text: tasks && !tasks.total ? 'Send it for checking once the work is done. You can also split it into tasks below.' : 'Everything is in place, so you can send it for checking.', action: { kind: 'submit', label: 'Send for checking', main: true } }
  return { ...base, step: 1, title: 'Work is under way', text: mine ? 'You can send it for checking once it is finished.' : `${owner} sends it for checking once it is finished.` }
}
