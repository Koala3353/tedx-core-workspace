import type { ReactNode } from 'react'
import { ArrowRight, CalendarDays, Clock } from 'lucide-react'
import type { OverviewRow } from './api'
import { resolveLayout, type Layout, type LayoutAudience } from './layout'
import { LayoutSections } from './widgets'

// Sample work only, so the preview reads like a real Today without showing anyone's data.
const sample: OverviewRow[] = [
  { id: '00000000-0000-4000-8000-000000000001', source: 'task', title: 'Confirm the stage rehearsal checklist', owner: 'Sam', person: 'Sam', lane: 'actionable', dueOn: null, dueAt: null, overdue: false, state: 'in_progress', action: 'Do', committee: 'Stage Management' },
  { id: '00000000-0000-4000-8000-000000000002', source: 'task', title: 'Upload your profile photo', owner: 'Sam', person: 'Sam', lane: 'actionable', dueOn: null, dueAt: null, overdue: false, state: 'todo', action: 'Do', committee: 'Documentation' },
  { id: '00000000-0000-4000-8000-000000000003', source: 'deliverable', title: 'Rehearsal cue sheet', owner: 'Sam', person: 'Pia', lane: 'waiting', dueOn: null, dueAt: null, overdue: false, state: 'submitted', action: 'Review', committee: 'Stage Management' },
]

function MiniRow({ title, meta, due, icon }: { title: string; meta: string; due?: string; icon?: 'clock' | 'cal' }) {
  return <li className="pv-row">
    {icon ? <span className="pv-tile" aria-hidden="true">{icon === 'clock' ? <Clock size={14} /> : <CalendarDays size={14} />}</span> : <span className="pv-box" aria-hidden="true" />}
    <span className="pv-row__txt"><span className="pv-row__title">{title}</span><span className="pv-row__meta">{meta}</span></span>
    {due ? <span className="pv-row__due">{due}</span> : null}
  </li>
}

function MiniSection({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return <section className="pv-sec"><p className="pv-sec__head"><span>{title}</span><span className="pv-n">{count}</span></p><ul className="pv-list">{children}</ul></section>
}

/**
 * A phone-sized Today with sample work, drawn from a layout. The top (Next up and this week's
 * tasks) is fixed; everything under it follows the layout, the same way Today renders it.
 */
export function TodayPhonePreview({ layout, audience = 'member', caption = 'This is sample data, so nothing here is real.' }: { layout: Layout; audience?: LayoutAudience; caption?: string }) {
  const resolved = resolveLayout(layout, audience).layout
  return <figure className="pv" aria-label="Preview of Today on a phone">
    <div className="pv-phone" aria-hidden="true">
      <div className="pv-screen">
        <p className="pv-date">Tuesday, 1 December · 3 things need you</p>
        <p className="pv-hello">Morning, Sam</p>
        <div className="pv-hero">
          <p className="pv-hero__label"><span className="pv-chip">Due today</span>Next up</p>
          <p className="pv-hero__title">Confirm the stage rehearsal checklist</p>
          <p className="pv-hero__sub">Stage Management · You started this</p>
          <span className="pv-hero__go">Continue <ArrowRight size={12} /></span>
        </div>
        <MiniSection title="Due this week" count={1}><MiniRow title="Upload your profile photo" meta="Documentation" due="Thu" /></MiniSection>
        <div className="pv-fixed-note">Set by this layout</div>
        <LayoutSections layout={resolved} items={sample} illustrative label="Sections from this layout"
          waiting={<MiniSection title="Waiting on others" count={1}><MiniRow icon="clock" title="Rehearsal cue sheet" meta="With Pia for review" /></MiniSection>}
          calendar={<MiniSection title="Coming up" count={2}><MiniRow icon="cal" title="Venue walk-through" meta="Thu, 4:30 PM" /><MiniRow icon="cal" title="Stage rehearsal" meta="Sat, 9:00 AM" /></MiniSection>} />
        {!resolved.widgets.length ? <p className="pv-empty">Nothing else shows under the tasks.</p> : null}
      </div>
    </div>
    <figcaption className="pv-caption">{caption}</figcaption>
  </figure>
}
