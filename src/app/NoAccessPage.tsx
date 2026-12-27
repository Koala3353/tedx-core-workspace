import { Link, useSearchParams } from 'react-router'
import { NoAccessState } from '../components/stage/states'
import { memberPreviewPath } from './memberPreviewAccess'

type Area = { name: string; forWhom: string; ask: string }

/** Who each gated area is for, and who can give access. Presentation only: the server checks every page. */
export function noAccessArea(path: string): Area {
  if (path === '/team/setup') return { name: 'People and roles', forWhom: 'the project managers (PMs) and admins who manage roles', ask: 'a PM' }
  if (path === '/committees') return { name: 'All committees', forWhom: 'the project managers (PMs) and admins', ask: 'a PM' }
  if (path.toLowerCase().startsWith(memberPreviewPath)) return { name: 'Member preview', forWhom: 'committee heads and the PMs', ask: 'your committee head' }
  if (path.startsWith('/admin')) return { name: 'Setup', forWhom: 'the project managers (PMs) who set up the workspace', ask: 'a PM' }
  return { name: 'this page', forWhom: 'people with a specific role', ask: 'your committee head or a PM' }
}

/** Where a gated link lands instead of silently opening Today: what the page is, who it is for, who to ask. */
export function NoAccessPage() {
  const [params] = useSearchParams()
  const from = params.get('from') ?? ''
  const area = noAccessArea(from.startsWith('/') ? from : '')
  const named = area.name !== 'this page'
  return <div className="no-access-page">
    <NoAccessState
      title={named ? `You don't have access to ${area.name}` : "You don't have access to this page"}
      description={<>{named ? area.name : 'This page'} is for {area.forWhom}. If you need it, ask {area.ask} to give you access. You can find them in <Link to="/people">People</Link>.</>} />
  </div>
}
