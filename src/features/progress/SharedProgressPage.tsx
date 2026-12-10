import { useEffect, useState } from 'react'
import { Card } from '../../components/stage'
import { EmptyState, LoadingState } from '../../components/FeedbackState'
import { formatDateTime } from '../../lib/format'
import type { ProgressApi, SharedProgress } from './api'
import { StageSummary, StageTrack } from './StageTrack'
import './progress.css'

type Load = { state: 'loading' } | { state: 'ready'; data: SharedProgress } | { state: 'gone' } | { state: 'error' }

/**
 * Route "/adviser#<token>": the adviser's read-only project progress. No sign-in; the token in the
 * fragment is the only key (fragments are not sent to servers). Refreshes every 5 minutes while open.
 */
export function SharedProgressPage({ api }: { api?: ProgressApi }) {
  const [token] = useState(() => window.location.hash.replace(/^#/, '').trim().toLowerCase())
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  useEffect(() => {
    if (!api) { setLoad({ state: 'gone' }); return }
    let active = true
    const read = () => void api.readShared(token)
      .then(result => { if (active) setLoad(result.kind === 'ok' ? { state: 'ready', data: result.value } : { state: 'gone' }) })
      .catch(() => { if (active) setLoad(current => current.state === 'ready' ? current : { state: 'error' }) })
    read()
    const timer = window.setInterval(read, 300_000)
    return () => { active = false; window.clearInterval(timer) }
  }, [api, token])
  useEffect(() => { document.title = 'Project progress' }, [])

  return <div className="pg-shared-page"><main className="pg-shared">
    {load.state === 'loading' ? <LoadingState title="Loading project progress" />
      : load.state === 'gone' ? <EmptyState title="This link doesn't work anymore" description="It may have been turned off or replaced. Ask the team for the current link." />
      : load.state === 'error' ? <EmptyState title="Couldn't load project progress" description="Check your connection, then refresh the page." />
      : <Shared data={load.data} />}
  </main></div>
}

function Shared({ data }: { data: SharedProgress }) {
  return <>
    <header className="pg-shared__head">
      <p className="pg-shared__eyebrow">{data.event}</p>
      <h1>Project progress</h1>
      <p>Topic and speaker progress, kept up to date by the team. Read-only. Last checked {formatDateTime(data.refreshedAt)}.</p>
    </header>
    <Card className="pg-shared__card">
      <StageSummary stages={data.stages} />
      <StageTrack stages={data.stages} />
    </Card>
    <Card className="pg-shared__card">
      <h2 className="pg-shared__h2">Updates from the team</h2>
      {data.updates.length === 0 ? <p className="pg-empty">No updates yet.</p>
        : <ul className="pg-updates">
          {data.updates.map((u, i) => <li key={i}>
            <div className="pg-update__meta"><strong>{u.author}</strong><span>{formatDateTime(u.createdAt)}</span></div>
            <p className="pg-update__body">{u.body}</p>
          </li>)}
        </ul>}
    </Card>
  </>
}
