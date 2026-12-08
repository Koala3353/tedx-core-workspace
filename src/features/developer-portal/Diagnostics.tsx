import type { ReactNode } from 'react'
import { AlertTriangle, Route, ServerCrash, Terminal } from 'lucide-react'
import { Card, CopyButton, Disclosure } from '../../components/stage'
import { deviceLine, diagnosticsText, type DiagnosticError, type Diagnostics } from '../../lib/diagnostics'
import './developer-portal.css'

/*
 * Technical details on a ticket (src/lib/diagnostics.ts; migration 20261208210000_ticket_diagnostics.sql).
 * TicketDiagnostics: the "Diagnostics" section of a ticket (developer portal ticket view, and the requester's own
 * request), with Copy as text / JSON. DiagnosticsChips and DiagnosticsLogs are also used by the request form to show
 * exactly what will be sent.
 */

const clock = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', second: '2-digit' })
}
const yes = (b: boolean) => (b ? 'yes' : 'no')

/** Short facts as chips: browser, system, device, window, theme, text size, app mode, connection, build, role. */
export function DiagnosticsChips({ d }: { d: Diagnostics }) {
  const v = d.device
  const chips = [
    `${v.browser}${v.browserVersion ? ' ' + v.browserVersion : ''}`,
    `${v.os}${v.osVersion ? ' ' + v.osVersion : ''}`,
    v.deviceType === 'phone' ? 'Phone' : v.deviceType === 'tablet' ? 'Tablet' : 'Computer',
    `Window ${v.viewport} at ${v.pixelRatio}x`,
    v.orientation ? v.orientation.charAt(0).toUpperCase() + v.orientation.slice(1).replace(/-primary|-secondary/, '') : null,
    `${v.colorScheme === 'light' ? 'Light' : 'Dark'} theme`,
    `Text ${Math.round(v.textScale * 100)}%`,
    v.reducedMotion ? 'Reduced motion' : null,
    v.standalone ? 'Installed app' : 'In the browser',
    v.online ? (v.connection ? `Online, ${v.connection}` : 'Online') : 'Offline',
    `Build ${d.app.build}`,
    `Role ${d.account.role}${d.account.committee ? ', ' + d.account.committee : ''}`,
  ].filter((x): x is string => !!x)
  return <ul className="dg-chips" aria-label="Device summary">{chips.map(c => <li key={c}>{c}</li>)}</ul>
}

/** Every device fact, as a list. */
export function DiagnosticsFacts({ d }: { d: Diagnostics }) {
  const v = d.device
  const rows: Array<[string, string]> = [
    ['Page', d.page.route || '/'],
    ['Time zone', `${d.timezone}, ${d.locale}`],
    ['Screen', `${v.screen}, window ${v.viewport} at ${v.pixelRatio}x`],
    ['Memory and cores', `${v.memoryGb != null ? v.memoryGb + ' GB' : 'unknown'}, ${v.cores ?? 'unknown'} cores`],
    ['Storage', `local ${yes(v.storage.local)}, session ${yes(v.storage.session)}, IndexedDB ${yes(v.storage.indexedDb)}, cookies ${yes(v.storage.cookies)}`],
    ['Offline support', v.serviceWorker],
    ['Notifications', v.notifications],
    ['Browser string', v.userAgent],
  ]
  return <dl className="fr-dl dg-facts">{rows.map(([k, val]) => <div key={k} className="dg-fact"><dt>{k}</dt><dd className="fr-wrap">{val}</dd></div>)}</dl>
}

function Section({ icon, title, count, empty, children }: { icon: ReactNode; title: string; count: number; empty: string; children: ReactNode }) {
  return <section className="dg-section">
    <h4 className="dg-section__title">{icon}<span>{title}</span><span className="dg-count">{count}</span></h4>
    {count === 0 ? <p className="fr-muted dg-empty">{empty}</p> : <ol className="dg-list">{children}</ol>}
  </section>
}

function ErrorItem({ e }: { e: DiagnosticError }) {
  return <li className="dg-item">
    <p className="dg-item__main">{e.message}</p>
    <p className="dg-item__meta">{[clock(e.at), e.kind, e.route].filter(Boolean).join(' · ')}</p>
    {e.stack ? <pre className="dp-stack dg-stack">{e.stack}</pre> : null}
  </li>
}

/** Errors, failed calls, the page trail and console messages. */
export function DiagnosticsLogs({ d }: { d: Diagnostics }) {
  return <div className="dg-logs">
    <Section icon={<AlertTriangle size={16} aria-hidden="true" />} title="Errors" count={d.errors.length} empty="No errors on this visit.">
      {d.errors.slice().reverse().map((e, i) => <ErrorItem key={i} e={e} />)}
    </Section>
    <Section icon={<ServerCrash size={16} aria-hidden="true" />} title="Failed calls" count={d.calls.length} empty="No failed calls.">
      {d.calls.slice().reverse().map((c, i) => <li key={i} className="dg-item">
        <p className="dg-item__main"><code>{c.name}</code> {c.status ? `HTTP ${c.status}` : c.code === 'NETWORK' ? 'no response' : 'failed'}{c.code && c.code !== 'NETWORK' ? ` · ${c.code}` : ''}</p>
        {c.message ? <p className="dg-item__sub fr-wrap">{c.message}</p> : null}
        <p className="dg-item__meta">{[clock(c.at), c.route].filter(Boolean).join(' · ')}</p>
      </li>)}
    </Section>
    <Section icon={<Route size={16} aria-hidden="true" />} title="Pages visited" count={d.routes.length} empty="No pages recorded.">
      {d.routes.map((r, i) => <li key={i} className="dg-item dg-item--row"><code className="fr-wrap">{r.path}</code><span className="dg-item__meta">{clock(r.at)}</span></li>)}
    </Section>
    <Section icon={<Terminal size={16} aria-hidden="true" />} title="Console messages" count={d.console.length} empty="No console errors or warnings.">
      {d.console.slice().reverse().map((c, i) => <li key={i} className="dg-item">
        <p className="dg-item__main fr-wrap"><span className="dg-level" data-level={c.level}>{c.level === 'warn' ? 'Warning' : 'Error'}</span> {c.message}</p>
        <p className="dg-item__meta">{clock(c.at)}</p>
      </li>)}
    </Section>
  </div>
}

/** The "Diagnostics" section of a ticket. */
export function TicketDiagnostics({ d, requester }: { d: Diagnostics; requester: boolean }) {
  const logCount = d.errors.length + d.calls.length + d.console.length
  return <Card className="dg-card" aria-labelledby="dg-title">
    <div className="dg-card__head">
      <h2 id="dg-title" className="fr-h3">Diagnostics</h2>
      <div className="dg-copy">
        <CopyButton value={diagnosticsText(d)} label="Copy as text" ariaLabel="Copy diagnostics as text" spoken="Diagnostics copied as text" />
        <CopyButton value={JSON.stringify(d, null, 2)} label="Copy JSON" ariaLabel="Copy diagnostics as JSON" spoken="Diagnostics copied as JSON" />
      </div>
    </div>
    <p className="fr-muted dg-lead">{requester ? 'Sent with your request: ' : 'Captured when it was sent: '}{deviceLine(d.device)}.</p>
    <DiagnosticsChips d={d} />
    {d.trigger ? <div className="dg-trigger"><h3 className="dg-section__title"><AlertTriangle size={16} aria-hidden="true" /><span>Error that opened the form</span></h3>
      <ol className="dg-list"><ErrorItem e={d.trigger} /></ol></div> : null}
    {d.logsIncluded ? <DiagnosticsLogs d={d} />
      : <p className="fr-muted">{requester ? 'You chose not to include recent logs.' : 'The sender chose not to include recent logs.'}</p>}
    <Disclosure title="All device details" meta={d.logsIncluded ? `${logCount} log ${logCount === 1 ? 'entry' : 'entries'}` : 'Device only'}>
      <DiagnosticsFacts d={d} />
    </Disclosure>
  </Card>
}
