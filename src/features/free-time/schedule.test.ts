import { test } from 'node:test'
import assert from 'node:assert/strict'
import { clean, daysOf, readText, readWords, shortLabel, type Word } from './schedule.ts'

const at = (b: { day: number; start: number; end: number }[]) => b.map(x => `${x.day} ${x.start}-${x.end}`)
test('days as AISIS writes them', () => {
  assert.deepEqual(daysOf('M-TH'), [1, 4]); assert.deepEqual(daysOf('T-F'), [2, 5]); assert.deepEqual(daysOf('TTH'), [2, 4])
  assert.deepEqual(daysOf('MWF'), [1, 3, 5]); assert.deepEqual(daysOf('SAT'), [6]); assert.deepEqual(daysOf('SEC'), []); assert.deepEqual(daysOf('ROOM'), [])
})
test('pasted lines', () => {
  assert.deepEqual(at(readText('CSCI 30 A\tM-TH 0800-0930\tSEC-A210\nPE 1 T 2:00-4:00 PM\nWed 11-1 pm\nNothing here')), ['1 480-570', '2 840-960', '3 660-780', '4 480-570'])
  assert.equal(readText('M-TH 0800-0930').length, 2); assert.equal(readText('hello there 2027').length, 0)
})
test('pasted grid, with a class name that wraps', () => {
  const t = 'Time\tMon\tTue\tWed\tThur\tFri\tSat\n0800-0830\tMATH 31.1 A\nSEC-A210\t\t\tMATH 31.1 A SEC-A210\t\t\n0830-0900\tMATH 31.1 A SEC-A210\t\t\tMATH 31.1 A SEC-A210\t\t\n0900-0930\tENLIT 12 B\t\t\t\t\t\n1000-1030\t\tPHILO 11 C\t\t\t\t'
  assert.deepEqual(at(readText(t)), ['1 480-540', '1 540-570', '2 600-630', '4 480-540'])
  assert.equal(readText(t)[0].label, 'MATH 31.1 A')
})
test('room and mode are left out of the label', () => { assert.equal(shortLabel('ITMGT 25.03 N SEC-A210A (FULLY ONSITE)'), 'ITMGT 25.03 N'); assert.equal(shortLabel('MATH 31.1 A'), 'MATH 31.1 A') })
test('words from a picture: missed day name, misread digits, tall rows that spill over', () => {
  const w = (text: string, x: number, y: number): Word => ({ text, x0: x - 20, x1: x + 20, y0: y - 6, y1: y + 6 })
  const words = [w('Time', 40, 10), w('Mon', 140, 10), w('Tue', 240, 10), w('Thu', 440, 10), w('Fri', 540, 10), w('Sat', 640, 10),
    w('0800-0830', 40, 40), w('O830-0900', 40, 80), w('0900-0930', 40, 110), w('1000-1030', 40, 170),
    w('MATH', 130, 28), w('31', 130, 40), w('SEC-A', 130, 52), w('MATH', 130, 68), w('31', 130, 80), w('SEC-A', 130, 92), w('PE', 340, 170)]
  const r = readWords({ words, width: 700, lines: [] })
  assert.deepEqual(at(r.blocks), ['1 480-540', '3 600-630'])
  assert.deepEqual(at(readWords({ words: words.filter(x => x.y0 > 20), width: 700, lines: [] }, r.columns!).blocks), ['1 480-540', '3 600-630'])
  assert.equal(readWords({ words: words.filter(x => x.y0 > 20), width: 700, lines: [] }).blocks.length, 0)
})
test('day columns from the table lines when the day names are missing, and a missed time in the middle', () => {
  const w = (text: string, x: number, y: number): Word => ({ text, x0: x - 20, x1: x + 20, y0: y - 6, y1: y + 6 })
  const words = [w('0800-0830', 40, 40), w('0830-0900', 40, 70), w('0930-1000', 40, 130), w('1000-1030', 40, 160), ...[40, 70, 100, 130].map(y => w('PE1', 330, y))]
  const lines = [5, 80, 180, 280, 380, 480, 580, 680]
  assert.deepEqual(at(readWords({ words, width: 700, lines }).blocks), ['3 480-600'])
})
test('overlaps join', () => assert.deepEqual(at(clean([{ day: 1, start: 60, end: 120 }, { day: 1, start: 90, end: 150 }])), ['1 60-150']))
import { bestTimes, clash, mondayOf, weekSlots, weekday } from './team.ts'
test('finding a time', () => {
  const p = (name: string, blocks: object[], away: object[] = []) => ({ memberId: name, name, blocks, away }) as never
  assert.equal(weekday('2026-12-28'), 1); assert.equal(mondayOf('2027-01-03'), '2026-12-28')
  const a = p('A', [{ day: 1, start: 960, end: 1050 }]), b = p('B', [], [{ from: '2026-12-29', to: '2026-12-30', kind: 'exams' }])
  assert.equal(clash(a, '2026-12-28', 1050, 1110), null); assert.equal(clash(a, '2026-12-28', 1020, 1080), 'class'); assert.equal(clash(b, '2026-12-30', 600, 660), 'exams')
  const best = bestTimes(weekSlots([a, b], '2026-12-28', 60, 420, 1260), 60, '2026-12-27')
  assert.deepEqual(best.map(s => [s.date, s.free]), [['2026-12-31', 2], ['2027-01-01', 2], ['2026-12-28', 2]])
})
