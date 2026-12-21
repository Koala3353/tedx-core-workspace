import { Link, useRouteLoaderData } from 'react-router'
import { Check, ChevronRight } from 'lucide-react'
import { Disclosure, ProgressBar } from '../../../components/stage'
import type { CommitteeSetup, SetupItem } from './api'
import { doneLine, itemCopy, namesWithYou, notSignedInLine, ownershipLabel, progressLabel, taskPeopleLabel } from './items'
import { isGuest, type WorkspaceContext } from '../../auth/gateway'
import { firstName, joinNames, messageHref, shortNames } from '../../who-to-ask/askPerson'
import { useProjectManagers } from '../../who-to-ask/useAsk'
import './head-setup.css'

/**
 * One committee's setup checklist. Rows that still need doing link to where they are fixed; done
 * rows say who did it and when. With several heads each row reads "Shared with ...", and the done
 * line names the head who finished it.
 *
 * doneFolded: put done rows under a "Done (n)" disclosure (the Today card); otherwise inline.
 * onNavigate: called before a row navigates (the onboarding closes itself).
 */
export function SetupChecklist({ unit, myId, showHeader = true, doneFolded = false, onNavigate, headingLevel = 3 }: {
  unit: CommitteeSetup; myId: string | null; showHeader?: boolean; doneFolded?: boolean; onNavigate?: () => void; headingLevel?: 2 | 3
}) {
  const H = headingLevel === 2 ? 'h2' : 'h3'
  const open = unit.items.filter(i => !i.done)
  const done = unit.items.filter(i => i.done)
  const owner = ownershipLabel(unit, myId)
  return <div className="hs-unit">
    {showHeader ? <div className="hs-unit__head">
      <div className="hs-unit__title">
        <H>{unit.name}</H>
        <span className="hs-unit__count tnum" aria-hidden="true">{progressLabel(unit)}</span>
      </div>
      <ProgressBar value={unit.done} max={unit.total} label={`${unit.name}: ${progressLabel(unit)}`} />
      {unit.mode === 'shared' ? <p className="hs-unit__heads">Shared by {namesWithYou(unit.heads, myId)}, and any of you can do each one.{notSignedInLine(unit) ? ' ' + notSignedInLine(unit) : ''}</p> : null}
    </div> : null}
    {open.length ? <ul className="hs-list" aria-label={`Still to set up in ${unit.name}`}>
      {open.map((item, n) => <li key={item.key} style={{ ['--i' as string]: Math.min(n, 5) }}>
        <OpenRow unit={unit} item={item} owner={owner} withLabel={unit.mode === 'shared' ? taskPeopleLabel(unit, item, myId) : null} onNavigate={onNavigate} />
      </li>)}
    </ul> : null}
    {open.some(item => item.key === 'members') ? <PmNote myId={myId} onNavigate={onNavigate} /> : null}
    {open.length ? null : <p className="hs-alldone"><span className="hs-mark hs-mark--done" aria-hidden="true"><Check size={14} strokeWidth={2.5} /></span>Everything is set up for {unit.name}.</p>}
    {done.length ? doneFolded && open.length
      ? <Disclosure title={`Done (${done.length})`} flush><DoneList unit={unit} items={done} /></Disclosure>
      : <DoneList unit={unit} items={done} /> : null}
  </div>
}

/** "A project manager adds people": names one (never you) with a Message link, or says where to find one. */
function PmNote({ myId, onNavigate }: { myId: string | null; onNavigate?: () => void }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const termId = context && !isGuest(context) ? context.termId : null
  const pm = useProjectManagers(termId, myId)[0]
  return <p className="hs-pm">{pm
    ? <>Project managers add people, so <Link to={messageHref(pm)} onClick={onNavigate}>message {firstName(pm.name)}</Link> with your list.</>
    : <>Project managers add people, so <Link to="/people" onClick={onNavigate}>find one in People</Link> and send them your list.</>}</p>
}

function OpenRow({ unit, item, owner, withLabel, onNavigate }: { unit: CommitteeSetup; item: SetupItem; owner: string; withLabel: string | null; onNavigate?: () => void }) {
  const copy = itemCopy[item.key]
  const Icon = copy.icon
  const stuck = item.taskState === 'blocked'
  return <Link className="hs-row press--row" to={copy.href(unit)} onClick={onNavigate}
    aria-label={`${copy.title}. ${copy.todo(unit, item)} ${owner}.${withLabel ? ' ' + withLabel + '.' : ''} ${copy.action}.`}>
    <span className="hs-mark" aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
    <span className="hs-row__text">
      <strong>{copy.title}</strong>
      <span>{copy.todo(unit, item)}</span>
      <span className="hs-row__tags">
        <span className="hs-tag" data-shared={unit.mode === 'shared' || undefined}>{owner}</span>
        {withLabel ? <span className="hs-tag">{withLabel}</span> : null}
        {stuck ? <span className="hs-tag hs-tag--warn">Marked stuck</span> : null}
      </span>
    </span>
    <ChevronRight className="hs-row__chev" size={18} strokeWidth={1.75} aria-hidden="true" />
  </Link>
}

function DoneList({ unit, items }: { unit: CommitteeSetup; items: SetupItem[] }) {
  return <ul className="hs-list hs-list--done" aria-label={`Done in ${unit.name}`}>
    {items.map(item => <li key={item.key} className="hs-done">
      <span className="hs-mark hs-mark--done" aria-hidden="true"><Check size={14} strokeWidth={2.5} /></span>
      <span className="hs-row__text">
        <strong>{itemCopy[item.key].title}</strong>
        <span>{doneLine(item)}</span>
      </span>
    </li>)}
  </ul>
}

/** PMs who head no committee: every committee's progress and every head, each linking to its page. */
export function SetupOverview({ units, onNavigate }: { units: CommitteeSetup[]; onNavigate?: () => void }) {
  const sorted = [...units].sort((a, b) => (a.done / Math.max(a.total, 1)) - (b.done / Math.max(b.total, 1)) || a.name.localeCompare(b.name))
  return <ul className="hs-list" aria-label="Committee setup by committee">
    {sorted.map((unit, n) => {
      const waiting = unit.heads.filter(h => !h.signedIn).length
      const heads = unit.heads.length ? joinNames(unit.heads, { max: 4 }) : 'No head signed in yet'
      return <li key={unit.unitId} style={{ ['--i' as string]: Math.min(n, 5) }}>
        <Link className="hs-row hs-row--unit press--row" to={'/team/committees/' + encodeURIComponent(unit.code)} onClick={onNavigate}
          aria-label={`${unit.name}: ${progressLabel(unit)}. ${unit.heads.length ? (unit.heads.length > 1 ? 'Heads: ' : 'Head: ') + heads + (waiting ? `, ${waiting} not signed in yet` : '') : heads}. Open the committee page to message them.`}>
          <span className="hs-row__text">
            <strong>{unit.name}</strong>
            <span className="tnum hs-row__heads" data-long={heads.length > 22 || undefined}>
              <span>{progressLabel(unit)}</span>
              <span aria-hidden="true"> · </span>
              {unit.heads.length > 1
                ? <><span className="hs-heads--full">{heads}</span><span className="hs-heads--short">{shortNames(unit.heads)}</span></>
                : <span>{heads}</span>}
            </span>
            <ProgressBar value={unit.done} max={unit.total} decorative tone={unit.done === unit.total ? 'ok' : 'ink'} />
          </span>
          <ChevronRight className="hs-row__chev" size={18} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      </li>
    })}
  </ul>
}
