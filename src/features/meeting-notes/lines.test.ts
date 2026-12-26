import { test } from 'node:test'
import assert from 'node:assert/strict'
import { relabel, suggest } from './lines.ts'
import { stepDates, shape } from '../templates/starters.ts'
const people = [{ id: 'b', name: 'Bea Navarro' }, { id: 'k', name: 'Ken Alvarado' }, { id: 'k2', name: 'Ken Cruz' }]
const now = new Date('2026-12-26T04:00:00Z') // a Saturday
const s = (text: string) => { const r = suggest({ id: 'x', text }, people, now); return r && [r.title, r.dueOn, r.personId] }
test('lines that are tasks', () => {
  assert.deepEqual(s('Bea to book the sound check by Friday'), ['Book the sound check', '2027-01-01', 'b'])
  assert.deepEqual(s('- Bea Navarro will email the venue'), ['Email the venue', null, 'b'])
  assert.deepEqual(s('Bea: call the caterer before 5 Jan'), ['Call the caterer', '2027-01-05', 'b'])
  assert.deepEqual(s('Send the floor plan by 3 Jan @bea'), ['Send the floor plan', '2027-01-03', 'b'])
  assert.deepEqual(s('[ ] Order extension cords'), ['Order extension cords', null, null])
  assert.deepEqual(s('Ken to print badges by tomorrow'), ['Ken to print badges', '2026-12-27', null])
  assert.deepEqual(s('Ken Cruz to print badges'), ['Print badges', null, 'k2'])
})
test('lines that are only notes', () => { for (const t of ['We agreed on the venue', 'Venue: Areté is free on Friday', 'Who will bring cords?', '', 'Budget is fine']) assert.equal(s(t), null, t) })
test('line ids stay put through edits', () => {
  let n = 0; const id = () => 'n' + ++n
  const a = relabel([], 'one thing\ntwo things\nthree things', id)
  const b = relabel(a, 'one thing\nnew line\ntwo things!\nthree things', id)
  assert.deepEqual(b.map(l => l.id), ['n1', 'n4', 'n2', 'n3'])
  assert.deepEqual(relabel(b, 'two things!\nthree things', id).map(l => l.id), ['n2', 'n3'])
})
test('template dates', () => {
  const steps = [{ day: 0 }, { day: 3 }, { day: 10 }]
  assert.deepEqual(stepDates(steps, 'start', '2027-01-04'), ['2027-01-04', '2027-01-07', '2027-01-14'])
  assert.deepEqual(stepDates(steps, 'end', '2027-01-14'), ['2027-01-04', '2027-01-07', '2027-01-14'])
  assert.deepEqual(stepDates(steps, 'end', ''), [null, null, null]); assert.equal(shape(steps), '3 tasks over 11 days')
})
