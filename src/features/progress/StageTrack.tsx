import type { ReactNode } from 'react'
import { Check } from 'lucide-react'
import { StatusPill } from '../../components/stage'
import { formatDate, manilaToday } from '../../lib/format'
import type { Stage, StageKey, StageStatus } from './api'
import './progress.css'

export const stageLabel: Record<StageKey, string> = {
  topic_inception: 'Inception',
  topic_finalization: 'Finalization',
  speaker_shortlisting: 'Shortlisting',
  speaker_screening: 'Screening',
  speaker_confirmation: 'Confirmation',
}
export const stageHint: Record<StageKey, string> = {
  topic_inception: 'Brainstorming the theme and talk direction',
  topic_finalization: 'Theme and direction signed off',
  speaker_shortlisting: 'Building the list of possible speakers',
  speaker_screening: 'Reaching out to and interviewing candidates',
  speaker_confirmation: 'Speakers who said yes and are locked in',
}
export const statusLabel: Record<StageStatus, string> = { not_started: 'Not started', in_progress: 'In progress', done: 'Done' }

const groups: { title: string; keys: StageKey[] }[] = [
  { title: 'Topic', keys: ['topic_inception', 'topic_finalization'] },
  { title: 'Speakers', keys: ['speaker_shortlisting', 'speaker_screening', 'speaker_confirmation'] },
]

/** The five stages in two groups, as numbered steps. `action` renders a per-stage control (Edit). */
export function StageTrack({ stages, action }: { stages: Stage[]; action?: (stage: Stage) => ReactNode }) {
  const byKey = new Map(stages.map(s => [s.stage, s]))
  const today = manilaToday()
  let n = 0
  return <div className="pg-track">
    {groups.map(group => <section key={group.title} className="pg-group" aria-label={group.title}>
      <h3 className="pg-group__title">{group.title}</h3>
      <ol className="pg-steps">
        {group.keys.map(key => {
          const stage = byKey.get(key)
          n += 1
          if (!stage) return null
          const late = stage.status !== 'done' && stage.targetOn !== null && stage.targetOn < today
          return <li key={key} className="pg-step" data-status={stage.status}>
            <span className="pg-step__dot" aria-hidden="true">{stage.status === 'done' ? <Check size={14} strokeWidth={3} /> : n}</span>
            <div className="pg-step__body">
              <div className="pg-step__row">
                <span className="pg-step__name">{stageLabel[key]}</span>
                <StatusPill state={late ? 'overdue' : stage.status} label={late ? 'Past target' : statusLabel[stage.status]} />
                {action ? <span className="pg-step__act">{action(stage)}</span> : null}
              </div>
              <p className="pg-step__hint">{stage.targetOn ? `Target ${formatDate(stage.targetOn)}` : stageHint[key]}</p>
              {stage.note ? <p className="pg-step__note">{stage.note}</p> : null}
              {stage.updatedAt && stage.updatedBy ? <p className="pg-step__meta">Updated {formatDate(stage.updatedAt)} by {stage.updatedBy}</p> : null}
            </div>
          </li>
        })}
      </ol>
    </section>)}
  </div>
}

/** "3 of 5 stages done" plus a thin bar. */
export function StageSummary({ stages }: { stages: Stage[] }) {
  const done = stages.filter(s => s.status === 'done').length
  const current = stages.find(s => s.status !== 'done')
  return <div className="pg-summary">
    <p><strong>{done} of {stages.length}</strong> stages done{current ? <> · Now: {current.stage.startsWith('topic') ? 'Topic' : 'Speakers'}, {stageLabel[current.stage].toLowerCase()}</> : null}</p>
    <div className="pg-bar" role="progressbar" aria-valuemin={0} aria-valuemax={stages.length} aria-valuenow={done} aria-label="Stages done">
      <span style={{ width: `${(done / Math.max(stages.length, 1)) * 100}%` }} />
    </div>
  </div>
}
