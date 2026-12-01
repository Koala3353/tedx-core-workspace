import { useEffect, useState } from 'react'
import { useAutoRefresh } from '../../shared/useAutoRefresh'
import { useRouteLoaderData } from 'react-router'
import { Database } from 'lucide-react'
import { Card, Disclosure, InlineError, NoAccessState, Row, RowList, Skeleton, StatusPill } from '../../../components/stage'
import type { StatusTone } from '../../../components/Status'
import { PrivacyHead } from '../privacy/privacy-ui'
import { isGuest, type WorkspaceContext } from '../../auth/gateway'
import type { BackupHealth, BackupState, ReadBackupHealth } from './api'
import { formatDateTime } from '../../shared/dates'
import { HowThisWorks } from '../../shared/HowThisWorks'
import { RefreshButton } from '../../shared/RefreshButton'
import '../privacy/privacy.css'

const labels: Record<BackupState, string> = {
  missing: 'No verification recorded', started: 'Verification in progress', interrupted: 'Verification interrupted',
  verified: 'Verified', failed: 'Verification failed', blocked: 'Verification blocked',
  stale: 'Backup is older than 24 hours', pending: 'Current backup still needs a restore check',
}
const actions = {
  device: 'Reconnect the approved backup device.',
  provider: 'Check that the backup provider is working and the operator can sign in.',
  key: 'Ask whoever holds the recovery key to make it available.',
  ledger: 'Match the restored data against the deletion log before opening it.',
  target: 'Set up a fresh, separate copy to restore into.',
  custody: 'Confirm who the current recovery operator and second reviewer are.',
}
const tone: Record<BackupState, StatusTone> = { missing: 'neutral', started: 'info', interrupted: 'warn', verified: 'ok', failed: 'danger', blocked: 'danger', stale: 'warn', pending: 'warn' }
const format = (value: string | null) => formatDateTime(value, 'None yet')

export function BackupHealthPage({ read }: { read: ReadBackupHealth }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext
  if (isGuest(context)) return <section className="pv"><PrivacyHead title="Backup and recovery health" /><NoAccessState description="Guests can't view backup health." /></section>
  return <Health key={context.termId + ':' + context.termMembershipId} term={context.termId} read={read} />
}

function Health({ term, read }: { term: string; read: ReadBackupHealth }) {
  const [loaded, setLoaded] = useState<{ data: BackupHealth; request: number; elapsed: number } | null>(null)
  const [state, setState] = useState<'checking' | 'ready' | 'denied' | 'error'>('checking')
  const [request, setRequest] = useState(0)
  const data = loaded?.request === request ? loaded.data : null

  useEffect(() => {
    let current = true
    setLoaded(null)
    setState('checking')
    const startedAt = performance.now()
    void read(term).then(result => {
      if (current) {
        setLoaded({ data: result, request, elapsed: performance.now() - startedAt })
        setState('ready')
      }
    }).catch(error => {
      if (current) setState(error?.code === '42501' ? 'denied' : 'error')
    })
    return () => { current = false }
  }, [read, term, request])

  useAutoRefresh(() => setRequest(n => n + 1))

  useEffect(() => {
    if (!loaded?.data.backupFreshUntil) return
    const remaining = Date.parse(loaded.data.backupFreshUntil) - Date.parse(loaded.data.checkedAt) - loaded.elapsed
    const timeout = window.setTimeout(() => {
      setLoaded(current => current === loaded ? { ...current, data: {
        ...current.data, backupStatus: 'stale', backupFreshUntil: null, restoreEvidence: null,
        restoreStatus: current.data.restoreStatus === 'verified' ? 'pending' : current.data.restoreStatus,
      } } : current)
    }, Math.max(0, remaining))
    return () => window.clearTimeout(timeout)
  }, [loaded])

  return <section className="privacy-editor pv">
    <PrivacyHead back={{ to: '/admin/privacy', label: 'Privacy tools' }} title="Backup and recovery health" description="Check the latest verified backup and see what recovery still needs.">
      <div className="pv-head__pills"><RefreshButton onRefresh={() => setRequest(n => n + 1)} updatedAt={data?.checkedAt} /></div>
    </PrivacyHead>
    <HowThisWorks><p>A backup counts as healthy once a recent encrypted copy is verified and a test restore into a separate copy succeeds. A restore is only done once login access, private files and the deletion log have all been checked.</p></HowThisWorks>
    {state === 'checking' && <Skeleton rows={2} label="Loading backup status" />}
    {state === 'denied' && <NoAccessState title="Only the recovery operator or privacy person in charge can see this" description="Ask an admin to assign the role in Roles and access." contact={{ name: 'Roles and access', href: '/admin/access' }} />}
    {state === 'error' && <InlineError title="Couldn't load backup status" description="Check your connection, then try again." onRetry={() => setRequest(n => n + 1)} />}
    {data && <>
      <Card className="pv-card">
        <h2 className="pv-h2">Encrypted backup</h2>
        <div className="pv-actions" role="status"><StatusPill state={data.backupStatus} label={labels[data.backupStatus]} tone={tone[data.backupStatus]} /></div>
        {data.backupBlocker ? <p className="pv-muted">{actions[data.backupBlocker]}</p>
          : data.backupStatus !== 'verified' && <p className="pv-muted">Ask the recovery operator to check a current backup and record the result.</p>}
        <ul className="pv-kv pv-kv--two">
          <li><span className="pv-kv__k">Last verified backup</span><span className="pv-kv__v">{format(data.lastVerifiedBackupAt)}</span></li>
          <li><span className="pv-kv__k">Latest backup attempt</span><span className="pv-kv__v">{format(data.lastBackupAttemptAt)}</span></li>
        </ul>
      </Card>
      <Card className="pv-card">
        <h2 className="pv-h2">Test restore</h2>
        <div className="pv-actions" role="status"><StatusPill state={data.restoreStatus} label={labels[data.restoreStatus]} tone={tone[data.restoreStatus]} /></div>
        {data.restoreBlocker && <p className="pv-muted">{actions[data.restoreBlocker]}</p>}
        <ul className="pv-kv"><li><span className="pv-kv__k">Latest restore attempt</span><span className="pv-kv__v">{format(data.lastRestoreAttemptAt)}</span></li></ul>
      </Card>
      <Card className="pv-card">
        <Disclosure title="Technical details">
          <ul className="pv-kv">
            <li><span className="pv-kv__k">Last checked</span><span className="pv-kv__v">{format(data.checkedAt)}</span></li>
            {data.backupEvidence && <li><span className="pv-kv__k">Backup fingerprint</span><span className="pv-mono">{data.backupEvidence}</span></li>}
            {data.restoreEvidence && <li><span className="pv-kv__k">Restore fingerprint</span><span className="pv-mono">{data.restoreEvidence}</span></li>}
          </ul>
        </Disclosure>
      </Card>
    </>}
    <RowList title="Related"><Row icon={<Database />} title="Deletion log" meta="Data sources and erased records" to="/admin/privacy/disposition" /></RowList>
  </section>
}
