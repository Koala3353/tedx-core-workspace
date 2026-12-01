import { useLayoutEffect, useRef, useState } from 'react'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { OperationalExport, OperationalKind } from './operational'
import { downloadCsv } from './downloadCsv'
import { Download as DownloadIcon } from 'lucide-react'
import { Button } from '../../components/stage'

type Props = { api?: OperationalExport; context: WorkspaceContext; kind: OperationalKind }

export function WorkCsvDownload({ api, context, kind }: Props) {
  if (!api || isGuest(context) || !context.capabilities.includes('workspace.read')) return null
  const scope = JSON.stringify([context.memberId, context.termMembershipId, context.termId, context.expiresAt, context.capabilities, kind])
  return <Download key={scope} api={api} term={context.termId} kind={kind} />
}

function Download({ api, term, kind }: { api: OperationalExport; term: string; kind: OperationalKind }) {
  const current = useRef(false)
  const inFlight = useRef(false)
  const [status, setStatus] = useState({ busy: false, error: false, text: '' })
  useLayoutEffect(() => {
    current.current = true
    return () => { current.current = false }
  }, [])

  /** Resolves true when a file was handed to the browser, so the button lands on "Download started". */
  async function download(): Promise<boolean> {
    if (inFlight.current) return false
    inFlight.current = true
    setStatus({ busy: true, error: false, text: '' })
    try {
      const csv = await api(term, kind)
      if (!current.current) return false
      if (csv === null) {
        setStatus({ busy: false, error: false, text: `No ${kind === 'task' ? 'tasks' : 'deliverables'} to download this term.` })
        return false
      }
      downloadCsv(csv, 'tedx-' + kind + 's.csv')
      setStatus({ busy: false, error: false, text: '' })
      return true
    } catch (error) {
      if (current.current) setStatus({ busy: false, error: true, text: error instanceof Error && error.message ? error.message : 'Couldn\'t prepare the CSV. Try again.' })
      return false
    } finally {
      inFlight.current = false
    }
  }

  const label = kind === 'task' ? 'tasks' : 'deliverables'
  return <section aria-label={label + ' CSV export'}>
    <Button variant="secondary" icon={<DownloadIcon size={18} strokeWidth={1.75} />} pendingLabel="Preparing the CSV…" successLabel="Download started" onClick={() => download()}>
      Download {label} CSV
    </Button>
    <p className="muted">All {label} you can see this term, ignoring filters.</p>
    <p className={status.error ? 'field-error' : 'muted'} role={status.error ? 'alert' : 'status'}>{status.text}</p>
  </section>
}
