import type { createSupabaseClient } from '../../lib/supabase'

/** Counts for the Reports dashboard: public.read_insights (migration 20261227120000_admin_insights.sql). */
export type InsightCommittee = { unitId: string; late: number; open: number; done: number; stuck: number; unassigned: number; undated: number; soon: number; start: string | null; end: string | null }
export type InsightDeliverable = { id: string; title: string; unitId: string; start: string | null; due: string | null; state: string; late: boolean; done: number; total: number }
export type InsightWaiting = { kind: 'task' | 'deliverable' | 'ask'; fresh: number; week: number; old: number; oldestDays: number }
export type InsightAnswer = { unitId: string; quick: number; slow: number; waiting: number; medianDays: number | null }
export type InsightPerson = { id: string; name: string; open: number; late: number }
export type InsightWork = { id: string; title: string; unitId: string; reason: 'late' | 'stuck' | 'unassigned' | 'soon'; state: string; due: string | null; assignee: string | null }
export type Insights = {
  asOf: string; today: string; eventOn: string | null; weeks: number; since: string
  /** 'all' for project managers and admins, 'committee' for heads. */
  scope: 'all' | 'committee'
  units: { id: string; code: string; name: string }[]
  committees: InsightCommittee[]
  flow: { week: string; added: number; finished: number }[]
  /** Open dated work. `week` is a Monday, 'late', or 'after' for dates past the event. */
  due: { unitId: string; week: string; n: number }[]
  waiting: InsightWaiting[]; answers: InsightAnswer[]; people: InsightPerson[]
  /** Telegram and reminders are null for groups under five people. */
  reach: { people: number; signedIn: number; telegram: number | null; reminders: number | null }
  work: { total: number; items: InsightWork[] }
  deliverables: InsightDeliverable[]
  /** Only for the whole team; null when looking at one committee. */
  usage: { state: 'small' } | { state: 'available'; cells: { day: number; block: number; n: number }[] } | null
}
export type InsightsOutcome = { kind: 'ok'; value: Insights } | { kind: 'missing' | 'denied' | 'failed' }

const obj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const count = (v: unknown) => Number.isSafeInteger(v) && (v as number) >= 0
const text = (v: unknown) => typeof v === 'string'
const day = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const maybe = (check: (v: unknown) => boolean) => (v: unknown) => v === null || check(v)
const list = (v: unknown, shape: Record<string, (x: unknown) => boolean>) => Array.isArray(v) && v.every(row => obj(row) && Object.entries(shape).every(([key, check]) => check(row[key])))

export function parseInsights(v: unknown): Insights | null {
  if (!obj(v) || !text(v.asOf) || !day(v.today) || !maybe(day)(v.eventOn) || !count(v.weeks) || !day(v.since) || (v.scope !== 'all' && v.scope !== 'committee')
    || !list(v.units, { id: text, code: text, name: text })
    || !list(v.committees, { unitId: text, late: count, open: count, done: count, stuck: count, unassigned: count, undated: count, soon: count, start: maybe(day), end: maybe(day) })
    || !list(v.flow, { week: day, added: count, finished: count }) || !list(v.due, { unitId: text, week: text, n: count })
    || !list(v.waiting, { kind: text, fresh: count, week: count, old: count, oldestDays: count })
    || !list(v.answers, { unitId: text, quick: count, slow: count, waiting: count }) || !list(v.people, { id: text, name: text, open: count, late: count })
    || !obj(v.reach) || !count(v.reach.people) || !count(v.reach.signedIn) || !maybe(count)(v.reach.telegram) || !maybe(count)(v.reach.reminders)
    || !obj(v.work) || !count(v.work.total) || !list(v.work.items, { id: text, title: text, unitId: text, reason: text, state: text, due: maybe(day), assignee: maybe(text) })
    || !list(v.deliverables, { id: text, title: text, unitId: text, start: maybe(day), due: maybe(day), state: text, done: count, total: count })
    || !(v.usage === null || obj(v.usage) && (v.usage.state === 'small' || list(v.usage.cells, { day: count, block: count, n: count })))) return null
  return v as unknown as Insights
}

type Rpc = (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string } | null }>

/** 'missing' means the function is not deployed yet, so the page can fall back to the weekly report. */
export async function readInsights(ready: ReturnType<typeof createSupabaseClient>, termId: string, unitId: string | null, weeks: number): Promise<InsightsOutcome> {
  try {
    const client = await ready
    if (!client) return { kind: 'failed' }
    const { data, error } = await (client.rpc.bind(client) as unknown as Rpc)('read_insights', { p_term_id: termId, p_unit_id: unitId, p_weeks: weeks })
    if (error) return { kind: error.code === 'PGRST202' || error.code === '42883' ? 'missing' : error.code === '42501' ? 'denied' : 'failed' }
    const value = parseInsights(data)
    return value ? { kind: 'ok', value } : { kind: 'failed' }
  } catch { return { kind: 'failed' } }
}
