import { Link } from 'react-router'
import { Button, Disclosure, Sheet, SheetActions, toast } from '../../components/stage'
import { AccountLayouts } from './AccountLayouts'
import type { AccountLayoutApi } from './account-api'
import type { LayoutAudience } from './layout'
import { SectionEditor } from './SectionEditor'
import { defaultSourceLabel, type MyLayout } from './useMyLayout'
import './layouts-ui.css'

/**
 * "Customize Today": the person's own sections, saved on this device and applied as they
 * change. The team default stays one tap away; heads and admins get a link to set it.
 */
export function CustomizeSheet({ open, onClose, mine, audience, accountApi, term, identity, canSetDefaults }: {
  open: boolean; onClose: () => void; mine: MyLayout; audience: LayoutAudience; accountApi?: AccountLayoutApi; term: string; identity: string; canSetDefaults: boolean
}) {
  const source = defaultSourceLabel(mine.teamSource)
  return <Sheet open={open} onClose={onClose} title="Customize Today" wide
    description="Choose what shows under your tasks, and in what order. Your tasks and anything waiting for your OK always stay at the top. This is saved on this device."
    footer={<SheetActions><Button block variant="secondary" onClick={onClose}>Done</Button></SheetActions>}>
    <div className="lw-sheet">
      <p className="lw-status" role="status">{mine.repaired ? 'You\'re seeing the default because your saved layout no longer works.' : mine.personal ? 'Your own layout. Changes apply right away.' : `Using ${source} default. Change anything to make it your own.`}</p>
      <SectionEditor layout={mine.layout} audience={audience} onChange={mine.change} />
      <div className="lw-actions">
        <Button variant="secondary" size="sm" disabled={!mine.personal && !mine.repaired} onClick={() => { mine.resetToDefault(); toast('Back to the team default') }}>Use the team default</Button>
        {canSetDefaults ? <Link className="button button--quiet button--sm" to="/admin/layouts" onClick={onClose}>Set the default for your team</Link> : null}
      </div>
      {accountApi && audience === 'member' ? <Disclosure title="Saved layouts" meta={mine.account ? String(mine.account.views.length) : undefined}>
        <p className="lw-muted">Save a layout to your account so it follows you to other devices this term.</p>
        <AccountLayouts api={accountApi} term={term} identity={identity} layout={mine.layout} data={mine.account} failed={mine.accountFailed}
          onRetry={mine.reloadAccount} onUse={mine.change} onSaved={mine.reloadAccount} />
      </Disclosure> : null}
    </div>
  </Sheet>
}
