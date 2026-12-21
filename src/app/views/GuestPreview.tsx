import { useMemo } from 'react'
import { useLocation, useNavigate, useRouteLoaderData } from 'react-router'
import { SegmentedTabs } from '../../components/stage'
import { EmptyState } from '../../components/FeedbackState'
import { NoAccess } from '../../components/illustrations'
import { isGuest, type WorkspaceContext } from '../../features/auth/gateway'
import { MyPartContent } from '../../features/speaker-portal/MyPartPage'
import type { MyPart, SpeakerPortalApi } from '../../features/speaker-portal/api'
import { SampleBadge } from '../MemberPreview'
import './views.css'

export const guestPreviewPath = '/guest-preview'

const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
const id = (n: number) => `5a3c0f2e-0000-4000-8000-${String(n).padStart(12, '0')}`

/** A sample speaker's part: what a guest sees, with nothing real in it. */
function samplePart(): MyPart {
  const base = { version: 1, linkUrl: null, note: null, guestNote: null, submittedAt: null }
  return {
    speaker: { name: 'Sample Speaker', talkTitle: 'What a small stage can do' },
    requirements: [
      { ...base, id: id(1), kind: 'bio', label: 'Short bio, 80 words', dueOn: day(5), status: 'done', submittedAt: new Date(Date.now() - 2 * 86_400_000).toISOString() },
      { ...base, id: id(2), kind: 'headshot', label: 'Headshot', dueOn: day(5), status: 'submitted', submittedAt: new Date().toISOString() },
      { ...base, id: id(3), kind: 'outline', label: 'Talk outline', dueOn: day(12), status: 'not_started', note: 'One page is plenty.' },
      { ...base, id: id(4), kind: 'rehearsal_rsvp', label: 'Rehearsal: confirm you can come', dueOn: day(30), status: 'not_started' },
    ],
    contact: { membershipId: id(9), name: 'Sample Contact', email: 'talent@example.edu', position: 'Talent Relations' },
    eventDate: '2027-04-17',
    shared: [],
    events: [
      { id: id(20), title: 'Speaker rehearsal', location: 'Main hall', allDay: false, startOn: null, endOn: null, startsAt: day(30) + 'T09:00:00+08:00', endsAt: day(30) + 'T12:00:00+08:00' },
    ],
  }
}

/** Reads give the sample; anything that would send is refused, so the preview stays read-only. */
function sampleApi(): SpeakerPortalApi {
  const refused = { ok: false as const, error: { kind: 'permission_denied' as const, message: 'This is a preview with sample data, so nothing was sent.', retryable: false } }
  return {
    readMyPart: async () => samplePart(),
    submit: async () => refused,
    readTracker: async () => null,
    saveSpeaker: async () => refused,
    saveRequirement: async () => refused,
    readDashboard: async () => null,
    setTaskFlag: async () => refused,
  }
}

/**
 * "Preview as guest": the speaker's two pages (My part, Event info) with sample data, read-only.
 * Route "/guest-preview" and "/guest-preview/info". Reuses the guest page itself (MyPartContent).
 */
export function GuestPreviewPage() {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const api = useMemo(sampleApi, [])
  const tab = /\/info\/?$/.test(pathname) ? 'info' : 'part'
  if (!context || isGuest(context)) return <EmptyState illustration={<NoAccess />} title="Only organizers can preview the guest view" description="Guests see their own part from the link in their invitation." />
  return <div className="guest-preview">
    <div className="guest-preview__bar" role="note">
      <SampleBadge>Guest preview, sample data, read-only</SampleBadge>
    </div>
    <div className="view-switcher">
      <SegmentedTabs label="Guest pages" value={tab} onChange={v => void navigate(v === 'info' ? guestPreviewPath + '/info' : guestPreviewPath, { replace: true })}
        options={[{ value: 'part', label: 'My part' }, { value: 'info', label: 'Event info' }]} />
    </div>
    <MyPartContent api={api} termId={context.termId} />
  </div>
}
