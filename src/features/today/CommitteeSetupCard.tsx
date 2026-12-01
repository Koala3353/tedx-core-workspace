import { useRouteLoaderData } from 'react-router'
import { ListChecks } from 'lucide-react'
import { Card, InlineError, ProgressBar } from '../../components/stage'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { CommitteeSetupApi } from '../onboarding/head-setup/api'
import { SetupChecklist, SetupOverview } from '../onboarding/head-setup/SetupChecklist'
import { useCommitteeSetup, useCommitteeSetupApi } from '../onboarding/head-setup/store'
import '../onboarding/head-setup/head-setup.css'

/**
 * "Committee setup" on Today, for heads while anything on their committee's setup list is left
 * (and for PMs who head no committee, while any committee has items left). Each row links to where
 * it is fixed and says Solo or Shared; done items name who finished them. Hidden once everything is
 * done, for members, and before the server functions are deployed.
 */
export function CommitteeSetupCard({ api: given }: { api?: CommitteeSetupApi } = {}) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const fromShell = useCommitteeSetupApi()
  const api = given ?? fromShell
  const member = context && !isGuest(context) ? context : null
  const snap = useCommitteeSetup(api, member?.termId ?? null)
  if (!api || !member) return null
  if (snap.status === 'error' && !snap.data) {
    return <Card className="hs-card" aria-labelledby="hs-card-title">
      <h2 id="hs-card-title" className="hs-card__title">Committee setup</h2>
      <InlineError title="Your committee setup didn't load." description="Check your connection and try again." onRetry={snap.reload} />
    </Card>
  }
  const data = snap.data
  if (!data || data.scope === 'none') return null
  const units = data.units.filter(u => u.done < u.total)
  if (!units.length) return null
  const done = data.units.reduce((n, u) => n + u.done, 0), total = data.units.reduce((n, u) => n + u.total, 0)

  if (data.scope === 'all') {
    return <Card className="hs-card" aria-labelledby="hs-card-title">
      <Header title="Committee setup" meta={`${data.units.length - units.length} of ${data.units.length} committees set up`}
        value={data.units.length - units.length} max={data.units.length} />
      <SetupOverview units={units} />
    </Card>
  }

  return <Card className="hs-card" aria-labelledby="hs-card-title">
    <Header title={units.length === 1 ? `${units[0].name} setup` : 'Committee setup'} meta={`${done} of ${total} done`} value={done} max={total} />
    {data.units.map(unit => unit.done < unit.total
      ? <SetupChecklist key={unit.unitId} unit={unit} myId={member.memberId} showHeader={data.units.length > 1} doneFolded />
      : null)}
  </Card>
}

function Header({ title, meta, value, max }: { title: string; meta: string; value: number; max: number }) {
  return <div className="hs-card__head">
    <span className="hs-card__icon" aria-hidden="true"><ListChecks size={18} strokeWidth={1.75} /></span>
    <div className="hs-card__heading">
      <h2 id="hs-card-title" className="hs-card__title">{title}</h2>
      <span className="hs-card__meta tnum" aria-live="polite">{meta}</span>
    </div>
    <ProgressBar value={value} max={max} label={`${title}: ${meta}`} />
  </div>
}
