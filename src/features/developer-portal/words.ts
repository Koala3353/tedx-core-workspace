import type { DeveloperHealth, DeveloperInsights } from './api'

export const ticketPath = (id: string) => `/developer?view=inbox&ticket=${id}`

/** "Dec 24" from a day like 2026-12-24. */
export const shortDay = (day: string) => {
  const d = new Date(day + 'T00:00:00Z')
  return Number.isNaN(d.getTime()) ? day : d.toLocaleDateString('en-GB', { month: 'short', day: 'numeric', timeZone: 'UTC' })
}
export const hoursText = (h: number | null) => {
  if (h === null) return 'Not known yet'
  if (h < 1) { const m = Math.max(1, Math.round(h * 60)); return `${m} min` }
  if (h < 48) return `${h < 10 ? Math.round(h * 10) / 10 : Math.round(h)} h`
  return `${Math.round(h / 24)} days`
}
export const sizeText = (bytes: number) => bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e6 ? `${Math.round(bytes / 1e6)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`
export const msText = (ms: number) => ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`

export const workerName = { email: 'Email', telegram: 'Telegram', report: 'Reminders and checks' } as const
export const channelName = { email: 'Email', device: 'Phone and laptop alerts', telegram: 'Telegram' } as const

const HOUR = 3_600_000
/**
 * What is wrong right now, in sentences. The outside workers run about every 15 minutes but may start late, so they
 * count as stopped after 2 hours. Jobs inside the database pause overnight, so they count after 26 hours.
 */
export function problems(h: DeveloperHealth, now = Date.now()): string[] {
  const out: string[] = []
  const age = (iso: string | null) => iso ? now - Date.parse(iso) : Infinity
  for (const w of h.workers ?? []) if (age(w.lastRun) > 2 * HOUR) out.push(w.lastRun ? `${workerName[w.key]} has not run for ${Math.round(age(w.lastRun) / HOUR)} hours.` : `${workerName[w.key]} has never run.`)
  for (const j of h.scheduled ?? []) {
    if (!j.active) out.push(`The job ${j.name} is switched off.`)
    else if (j.status === 'failed') out.push(`The last run of ${j.name} failed.`)
    else if (age(j.lastRun) > 26 * HOUR) out.push(`The job ${j.name} has not run since yesterday.`)
  }
  if (h.database && h.database.maxConnections && h.database.connections / h.database.maxConnections >= .8) out.push(`The database is using ${h.database.connections} of ${h.database.maxConnections} connections.`)
  return out
}
/** Channels where at least 1 in 20 sends failed in the last 28 days. */
export const weakChannels = (i: DeveloperInsights) => i.delivery.filter(d => d.failed > 0 && d.failed / (d.sent + d.failed) >= .05)
