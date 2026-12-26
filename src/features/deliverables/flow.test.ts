import assert from 'node:assert/strict'
import test from 'node:test'
import type { Deliverable, DeliverableTasks } from './api.ts'
import type { Readiness } from './readiness-api.ts'
import { flowOf, stateWords, stuckReason } from './flow.ts'

const item = (over: Partial<Deliverable> = {}) => ({ id: 'd', title: 'Floor plan', owner: { id: 'own', name: 'Ramon', active: true }, leadUnit: { id: 'u', name: 'Logistics' }, workflowState: 'in_progress', readiness: 'blocked', reviewRequired: false,
  blocked: true, blocker: 'Required scope or review checks are pending.', archivedAt: null, gates: { finance: 'not_required', publicity: 'not_required', acceptance: 'blocked' }, ...over }) as unknown as Deliverable
const ready = (over: Partial<Readiness> = {}) => ({ blockers: [], canSubmit: false, canAccept: false, canReopen: false, ...over }) as unknown as Readiness
const tasks = (total: number, done: number): DeliverableTasks => ({ items: [], total, done, hidden: 0 })
const auth = (...actions: string[]) => ({ actions, editable: true }) as never

test('open tasks are the next step and never count as stuck', () => {
  const f = flowOf({ item: item(), authoring: auth('cancel'), readiness: ready({ blockers: ['tasks'] }), tasks: tasks(3, 0), me: 'own' })
  assert.equal(f.title, 'Finish 3 open tasks'); assert.equal(f.action, null); assert.match(f.text, /you can send it/); assert.equal(f.step, 1)
  assert.equal(stuckReason(item()), null)
})
test('your own open task becomes the button', () => {
  const list = { ...tasks(2, 0), items: [{ id: 't1', state: 'todo', assigneeId: 'bea' }, { id: 't2', state: 'done', assigneeId: 'dane' }] } as unknown as DeliverableTasks
  const see = (me: string) => flowOf({ item: item(), authoring: null, readiness: ready({ blockers: ['tasks'] }), tasks: list, me }).action
  assert.equal(see('bea')?.to, '/tasks/t1'); assert.equal(see('dane'), null)
})
test('several missing things are listed', () => {
  const f = flowOf({ item: item(), authoring: auth(), readiness: ready({ blockers: ['tasks', 'finance'] }), tasks: tasks(2, 1), me: 'x' })
  assert.equal(f.title, '2 things left'); assert.deepEqual(f.missing.map(m => m.key), ['tasks', 'finance']); assert.match(f.text, /Ramon can send/)
})
test('the owner sends it, and only the owner gets the button', () => {
  assert.equal(flowOf({ item: item(), authoring: auth(), readiness: ready({ canSubmit: true }), tasks: tasks(1, 1), me: 'own' }).action?.kind, 'submit')
  assert.equal(flowOf({ item: item(), authoring: auth(), readiness: ready(), tasks: tasks(1, 1), me: 'x' }).action, null)
})
test('the checker reviews, the owner waits and can take it back', () => {
  const sent = item({ workflowState: 'submitted' })
  assert.equal(flowOf({ item: sent, authoring: auth(), readiness: ready({ canAccept: true, canReopen: true }), tasks: null, me: 'head' }).action?.kind, 'review')
  const own = flowOf({ item: sent, authoring: auth(), readiness: ready({ canReopen: true }), tasks: null, me: 'own' })
  assert.equal(own.action, null); assert.equal(own.second?.kind, 'take_back')
})
test('plan, done, changed, cancelled', () => {
  assert.equal(flowOf({ item: item({ workflowState: 'proposed' }), authoring: auth('approve_proposal'), readiness: null, tasks: null, me: 'h' }).action?.kind, 'approve_proposal')
  assert.equal(flowOf({ item: item({ workflowState: 'draft' }), authoring: auth('start'), readiness: null, tasks: null, me: 'own' }).action?.kind, 'start')
  assert.equal(flowOf({ item: item({ workflowState: 'accepted' }), authoring: null, readiness: ready(), tasks: null, me: 'x' }).step, 3)
  assert.equal(flowOf({ item: item({ workflowState: 'accepted', reviewRequired: true }), authoring: null, readiness: ready({ canReopen: true }), tasks: null, me: 'own' }).action?.kind, 'reopen')
  assert.equal(flowOf({ item: item({ workflowState: 'cancelled' }), authoring: null, readiness: null, tasks: null, me: null }).step, null)
})
test('guests without the checks still see what is open', () => {
  const f = flowOf({ item: item({ tasksComplete: false }), authoring: null, readiness: null, tasks: null, me: null })
  assert.equal(f.title, 'Finish its tasks')
  assert.equal(stateWords(item()).label, 'In progress')
})
