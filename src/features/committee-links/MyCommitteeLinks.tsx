import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ArrowRight, ExternalLink, Plus } from 'lucide-react'
import { Card } from '../../components/stage'
import { followRead } from '../../lib/readCache'
import { refreshKey, settled } from '../shared/settled'
import { useAutoRefresh } from '../shared/useAutoRefresh'
import type { CommitteeLinksApi, MyCommitteeLinks } from './api'
import { domainOf } from './model'
import './committee-links.css'

/**
 * "Your committee's links": the top links of each committee the person is deployed in, for hubs.
 * Renders nothing when they are in no committee or the feature is not switched on.
 */
export function MyCommitteeLinks({ api, termId, limit = 4 }: { api?: CommitteeLinksApi; termId: string; limit?: number }) {
  const [state, setState] = useState<{ key: string; value: MyCommitteeLinks | null } | null>(null)
  const [epoch, setEpoch] = useState(0)
  useAutoRefresh(() => setEpoch(n => n + 1))
  const key = refreshKey(termId + ':' + limit, epoch)
  useEffect(() => {
    if (!api) return
    return followRead('links.mine', [termId, limit], () => api.readMyLinks(termId, limit), value => setState({ key, value }), () => setState({ key, value: null }), epoch)
  }, [key])
  const current = settled(state, key)
  // Members can't add links, so an empty list would only be noise for them.
  const units = (current?.value?.units ?? []).filter(u => u.links.length || u.canManage)
  if (!units.length) return null
  const page = (unitId: string, add = false) => '/files?unit=' + unitId + (add ? '&add=1' : '')
  return <section className="my-links" aria-labelledby="my-links-title">
    <h2 id="my-links-title" className="today-section__title">Committee links</h2>
    <div className="my-links__grid">{units.map(u => <Card key={u.unitId} className="my-links__unit" aria-label={u.name + ' links'}>
      {units.length > 1 ? <h3>{u.name}</h3> : null}
      {u.links.length ? <ul className="my-links__list">{u.links.map(l => <li key={l.id}>
          <a href={l.url} target="_blank" rel="noopener noreferrer">
            <span>{l.title}<span className="visually-hidden"> (opens in a new tab)</span></span>
            <ExternalLink className="icon" size={14} strokeWidth={1.75} aria-hidden="true" />
          </a>
          <span className="quick-links__domain">{domainOf(l.url)}</span>
        </li>)}</ul> : <p className="my-links__none">Add your Drive folder, trackers and group chats, and {u.name} can open them from here.</p>}
      <div className="my-links__acts">
        {u.canManage ? <Link className="button button--secondary button--sm" to={page(u.unitId, true)}><Plus size={16} strokeWidth={1.75} aria-hidden="true" />Add link</Link> : null}
        {u.links.length ? <Link className="button button--quiet button--sm" to={page(u.unitId)}>{u.total > u.links.length ? `See all ${u.total}` : u.canManage ? 'Manage' : 'See all'}<ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" /></Link> : null}
      </div>
    </Card>)}</div>
  </section>
}
