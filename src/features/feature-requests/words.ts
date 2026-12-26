import type { FeatureRequestSummary } from './api'

/** Best guess of the part of the workspace from a page path. Empty when unknown. */
export function areaFromPath(path: string | null): string {
  if (!path) return ''
  const p = path.toLowerCase()
  const rules: Array<[RegExp, string]> = [[/^\/(today)?\/?(\?|$)/, 'Today'], [/^\/(tasks|work|deliverables)/, 'Tasks and work'], [/^\/calendar/, 'Calendar'],
    [/^\/(event|inventory|speakers|my-part)/, 'Event'], [/^\/(team|committee|people|overview)/, 'Team and committees'], [/^\/(desk|reviews|approve)/, 'Desk and reviews'],
    [/^\/(requests|working-together|help)/, 'Requests'], [/^\/finance/, 'Finance'], [/^\/publicity/, 'Publicity'], [/^\/announcements/, 'Announcements'],
    [/^\/(files|resources)/, 'Files'], [/^\/(admin|settings|reports)/, 'Admin and settings'], [/^\/(account|login)/, 'Sign-in and account'], [/^\/notifications/, 'Notifications']]
  return rules.find(([re]) => re.test(p))?.[1] ?? ''
}

/** A short title from the first sentence, because the form only asks one question (the server needs 3 to 140 characters). */
export function reportTitle(details: string, given?: string | null): string {
  if (given && given.trim().length >= 3) return given.trim().slice(0, 140)
  const text = details.trim().replace(/\s+/g, ' ')
  const line = details.trim().split('\n')[0].trim().replace(/\s+/g, ' ')
  const sentence = /^(.{3,90}?)[.!?](\s|$)/.exec(line)?.[1] ?? (line.length >= 3 ? line : text)
  if (sentence.length <= 90) return sentence
  const cut = sentence.slice(0, 86)
  return `${cut.slice(0, Math.max(40, cut.lastIndexOf(' '))).trimEnd()}...`
}

const common = new Set(['about', 'after', 'again', 'because', 'cannot', 'could', 'does', 'doesn', 'every', 'from', 'have', 'into', 'just', 'like', 'need', 'nothing', 'page', 'please', 'should', 'some', 'something', 'that', 'the', 'them', 'then', 'there', 'they', 'this', 'when', 'where', 'which', 'will', 'with', 'would', 'your'])
const terms = (text: string) => new Set((text.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? []).filter(w => !common.has(w)).map(w => w.replace(/(ing|ed|es|s)$/, '')))

/** The person's own earlier reports that share enough words with what they are typing. */
export function similarReports(text: string, mine: FeatureRequestSummary[]): FeatureRequestSummary[] {
  const typed = terms(text)
  if (typed.size < 2) return []
  return mine.map(item => { const t = terms(item.title); const shared = [...t].filter(w => typed.has(w)).length; return { item, shared, share: shared / Math.max(1, t.size) } })
    .filter(x => x.shared >= 2 && x.share >= .4).sort((a, b) => b.share - a.share).slice(0, 2).map(x => x.item)
}
