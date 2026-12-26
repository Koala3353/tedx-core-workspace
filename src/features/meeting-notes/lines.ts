import { findDate } from '../palette/parse.ts'

export type Line = { id: string; text: string }
type Person = { id: string; name: string }
/** A line that reads like something to do. `personId` is null when the name is unclear or missing. */
export type Suggestion = { lineId: string; title: string; dueOn: string | null; personId: string | null }

/** Splits what was typed into lines, and keeps the id of every line that stayed the same or was only edited. */
export function relabel(before: Line[], text: string, id: () => string): Line[] {
  const typed = text.replace(/\r/g, '').split('\n'), used = new Set<string>()
  const out = typed.map(t => {
    const match = t.trim() ? before.find(l => !used.has(l.id) && l.text === t) : undefined
    if (match) used.add(match.id)
    return { id: match?.id ?? '', text: t }
  })
  // An edited line keeps its place between its neighbours, so it keeps its id too.
  const offset = typed.length - before.length
  out.forEach((line, i) => {
    if (line.id) return
    const old = [before[i], before[i - offset]].find(l => l && !used.has(l.id) && l.text.trim() && line.text.trim() && near(l.text, line.text))
    if (old) used.add(old.id)
    line.id = old?.id ?? id()
  })
  return out
}
function near(a: string, b: string) {
  let same = 0
  while (same < a.length && same < b.length && a[same] === b[same]) same++
  let tail = 0
  while (tail < a.length - same && tail < b.length - same && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++
  return same + tail >= Math.min(a.length, b.length) * .6
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const sentence = (s: string) => { const t = s.replace(/\s{2,}/g, ' ').replace(/^[\s:,.;-]+|[\s:,.;-]+$/g, '').replace(/\s+(?:by|due|on|before|until)$/i, '').trim(); return t ? t[0].toUpperCase() + t.slice(1) : '' }

function findPerson(name: string, people: readonly Person[]): Person | null {
  const wanted = plain(name).split(/\s+/)
  const hits = people.filter(p => { const have = plain(p.name).split(/\s+/); return wanted.every((w, i) => i === 0 ? have[0] === w : have.slice(1).some(h => h.startsWith(w))) })
  return hits.length === 1 ? hits[0] : null
}

/** "Bea to book the sound check by Friday" becomes a task for Bea, due Friday. Null when a line is only a note. */
export function suggest(line: Line, people: readonly Person[], now: Date = new Date()): Suggestion | null {
  let text = line.text.trim().replace(/^(?:[-*\u2022]|\d+[.)])\s+/, '')
  const box = /^(?:\[\s?\]|to ?do\b:?|action(?: item)?\b:?|task\b:?)\s*/i.exec(text)
  if (box) text = text.slice(box[0].length)
  if (text.length < 4 || /\?$/.test(text)) return null
  let person: Person | null = null, asked = !!box
  // "Bea to book", "Bea Navarro will book", "Bea: book", "@Bea book", "Bea needs to book"
  const lead = /^@?([\p{L}][\p{L}'.-]*(?:\s+[\p{Lu}][\p{L}'.-]*){0,2})\s*(?::|\s(?:to|will|should|needs? to|has to|must)\s)\s*(?=\S)/u.exec(text)
  if (lead) {
    person = findPerson(lead[1], people)
    if (person) { text = text.slice(lead[0].length); asked = true }
  }
  if (!person) {
    const at = /(?:^|\s)@([\p{L}][\p{L}'.-]*)/u.exec(text), found = at ? findPerson(at[1], people) : null
    if (at && found) { person = found; asked = true; text = text.slice(0, at.index) + ' ' + text.slice(at.index + at[0].length) }
  }
  const date = findDate(text, now)
  if (date && /^(?:by|due|before|until)\b/i.test(date.text)) asked = true
  if (!asked) return null
  if (date) text = text.slice(0, date.index) + ' ' + text.slice(date.index + date.text.length)
  const title = sentence(text).slice(0, 200)
  return title.length < 3 ? null : { lineId: line.id, title, dueOn: date?.dueOn ?? null, personId: person?.id ?? null }
}
