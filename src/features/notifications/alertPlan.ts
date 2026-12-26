import type { createSupabaseClient } from '../../lib/supabase'
import type { AlertPreset, AlertPlan, AlertPlanApi, AlertTiming, AlertTopic, NotificationKindGroup, NotificationsApi, TestEmailResult } from './api'

/**
 * Alert settings as people see them: one plain choice (the preset), when alerts arrive (the timing), and
 * a switch per topic and channel. Backed by read_alert_settings, set_alert_preset, set_alert_timing and
 * set_alert_topics (migration 20261227100000). Before that migration is live every call resolves to null
 * and the preset helpers below fall back to the older timing and kind switches, so the page still works.
 */
export const alertTopics: readonly AlertTopic[] = ['assigned', 'deadlines', 'reviews', 'requests', 'handoffs', 'answers', 'comments', 'changes', 'helping',
  'announcements', 'calendar', 'team', 'feature_requests', 'developer', 'daily', 'weekly']
const presets: readonly string[] = ['needs_me', 'everything', 'daily']
const timings: readonly string[] = ['now', 'morning', 'week', 'off']

export const presetOptions: { value: AlertPreset; label: string; hint: string }[] = [
  { value: 'needs_me', label: 'Only what needs me', hint: 'New work, deadlines, comments, requests and answers, as they happen.' },
  { value: 'everything', label: 'Everything about my work', hint: 'All of that, plus announcements, meetings and changes, with a summary every Monday.' },
  { value: 'daily', label: 'One daily summary', hint: 'A single message each morning after 8 AM, and nothing in between.' },
]

const missing = (error: { code?: string } | null) => !!error && ['PGRST202', '42883'].includes(error.code ?? '')

function parse(value: unknown): AlertPlan {
  const v = value as AlertPlan | null
  if (!v || !timings.includes(v.timing) || (v.preset !== null && !presets.includes(v.preset)) || typeof v.leads !== 'boolean' || !Array.isArray(v.topics)
    || !v.topics.every(t => typeof t?.topic === 'string' && [t.email, t.telegram, t.device].every(x => typeof x === 'boolean' || x === null))) throw Error('Alert settings could not be read')
  // A topic this version of the app does not know is left out, so a newer database never breaks the page.
  return { preset: v.preset, timing: v.timing, leads: v.leads, topics: v.topics.filter(t => alertTopics.includes(t.topic)) }
}

export function createAlertPlanApi(ready: ReturnType<typeof createSupabaseClient>): AlertPlanApi {
  async function call(name: string, args: Record<string, unknown>): Promise<AlertPlan | null> {
    const client = await ready
    if (!client) throw Error('Alert settings are unavailable')
    const { data, error } = await client.rpc(name as never, args as never)
    if (missing(error)) return null
    if (error) throw Error('Alert settings are unavailable')
    return parse(data)
  }
  return {
    read: term => call('read_alert_settings', { p_term_id: term }),
    setPreset: (term, preset) => call('set_alert_preset', { p_term_id: term, p_preset: preset }),
    setTiming: (term, timing) => call('set_alert_timing', { p_term_id: term, p_timing: timing }),
    setTopics: (term, topics, channel, enabled) => call('set_alert_topics', { p_term_id: term, p_topics: topics, p_channel: channel, p_enabled: enabled }),
    async testEmail(term): Promise<TestEmailResult> {
      const client = await ready
      if (!client) return 'failed'
      const { data, error } = await client.rpc('send_test_email' as never, { p_term_id: term } as never)
      if (missing(error)) return 'unavailable'
      if (error) return error.message === 'command_quota_limit' ? 'limited' : error.message === 'command_dependency_blocked' ? 'off' : 'failed'
      return (data as { queued?: unknown } | null)?.queued === true ? 'queued' : 'failed'
    },
  }
}

// ---------- Presets on the older preferences (used until the migration is live) ----------

const optional: readonly NotificationKindGroup[] = ['announcements', 'feature_requests']

async function currentPreset(api: NotificationsApi, term: string): Promise<{ preset: AlertPreset | null; version: number; mode: string }> {
  const [page, kinds] = await Promise.all([api.read(term, 1), api.kinds?.read(term).catch(() => []) ?? []])
  const { mode, version } = page.preference
  const off = kinds.filter(k => !k.enabled).map(k => k.group)
  const preset = mode === 'digest' && !off.length ? 'daily' : mode !== 'immediate' ? null : !off.length ? 'everything'
    : off.length === optional.length && off.every(g => optional.includes(g)) ? 'needs_me' : null
  return { preset, version, mode }
}

/** The preset in use, or null when the person's switches don't match one ("your own mix"). */
export async function readPreset(api: NotificationsApi, term: string): Promise<AlertPreset | null> {
  const plan = await api.plan?.read(term)
  return plan ? plan.preset : (await currentPreset(api, term)).preset
}

/** Saves a preset: the timing and every topic switch. Channels stay as they are. Throws when it can't be saved. */
export async function savePreset(api: NotificationsApi, term: string, preset: AlertPreset): Promise<void> {
  if (await api.plan?.setPreset(term, preset)) return
  const now = await currentPreset(api, term)
  const mode = preset === 'daily' ? 'digest' : 'immediate'
  if (now.mode !== mode) {
    const result = await api.run({ kind: 'preference', term, mode, version: now.version }, crypto.randomUUID())
    if (!result.ok) throw Error('Alert timing could not be saved')
  }
  for (const kind of await api.kinds?.read(term) ?? []) {
    const enabled = preset !== 'needs_me' || !optional.includes(kind.group)
    if (kind.enabled !== enabled) await api.kinds!.set(term, kind.group, enabled)
  }
}

export const timingOptions: { value: AlertTiming; label: string; hint: string }[] = [
  { value: 'now', label: 'Right away', hint: 'Email arrives from 8 AM to 8 PM, and your phone stays quiet from 10 PM to 7 AM.' },
  { value: 'morning', label: 'Morning summary', hint: 'One round-up each day after 8 AM. Phone alerts pause.' },
  { value: 'week', label: 'Weekly summary', hint: 'One round-up every Monday morning. Phone alerts pause.' },
  { value: 'off', label: 'Pause everything', hint: 'Updates still show under the bell in the app.' },
]

// ---------- "Choose what you get", in the order people read it ----------

export type TopicRow = { topics: AlertTopic[]; title: string; hint: string }
export const topicGroups: { title: string; rows: TopicRow[] }[] = [
  { title: 'Needs you', rows: [
    { topics: ['assigned'], title: 'New work', hint: 'Tasks and deliverables given to you.' },
    { topics: ['deadlines'], title: 'Deadlines', hint: 'Before something is due, and when it is late.' },
    { topics: ['reviews'], title: 'Waiting for your OK', hint: 'Work to check, and people who are stuck or need more time.' },
    { topics: ['requests', 'handoffs'], title: 'Requests and handovers', hint: 'Sent to you or your committee, and answers to yours.' },
  ] },
  { title: 'About your work', rows: [
    { topics: ['answers'], title: 'Answers to you', hint: 'Your work was approved or sent back, or you got more time.' },
    { topics: ['comments'], title: 'Comments and mentions', hint: 'Someone wrote on your work or named you.' },
    { topics: ['changes'], title: 'Changes to your work', hint: 'Someone changed your task or its status.' },
    { topics: ['helping'], title: 'Tasks you help with', hint: 'A new date, or it is stuck, done or cancelled.' },
  ] },
  { title: 'The team', rows: [
    { topics: ['announcements'], title: 'Announcements', hint: 'For the core team or your committee.' },
    { topics: ['calendar'], title: 'Meetings and events', hint: 'Moved, cancelled, or happening tomorrow.' },
    { topics: ['team'], title: 'Your role', hint: 'You get a new role or join a committee.' },
  ] },
  { title: 'The portal', rows: [
    { topics: ['feature_requests'], title: 'Your reports and ideas', hint: 'Replies from the developer.' },
    { topics: ['developer'], title: 'Developer inbox', hint: 'New tickets, replies and app errors.' },
  ] },
  { title: 'Summaries', rows: [
    { topics: ['daily'], title: 'Morning summary', hint: 'What is due today and what changed.' },
    { topics: ['weekly'], title: 'Monday summary', hint: 'Your week, and your committee if you lead one.' },
  ] },
]
