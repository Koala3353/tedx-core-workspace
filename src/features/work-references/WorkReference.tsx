import { appPath } from '../../lib/basePath'
import { CopyButton } from '../../components/stage'
import { validWorkReference, type WorkReferenceValue } from './api'
import './references.css'

/** "TASK-012 · Term 2026" with copy buttons for the reference and the link. `compact` shows the text only. */
export function WorkReference({ reference, id, kind, compact = false }: { reference?: WorkReferenceValue | null; id: string; kind: 'task' | 'deliverable'; compact?: boolean }) {
  if (!validWorkReference(reference, kind)) return compact ? null : <p className="muted work-reference__none">No reference number yet.</p>
  const context = reference.value + ' · ' + reference.termLabel
  const href = new URL(appPath((kind === 'task' ? '/tasks/' : '/deliverables/') + id), window.location.origin).href
  return <div className={'work-reference' + (compact ? ' work-reference--compact' : '')}>
    <p className="muted record-text"><strong>{reference.value}</strong> · <span>{reference.termLabel}</span></p>
    {!compact ? <div className="work-reference__copy">
      <CopyButton value={context} label="Reference" ariaLabel={`Copy reference ${reference.value}`} spoken="Reference copied" />
      <CopyButton value={href} label="Link" ariaLabel={`Copy link to this ${kind}`} spoken="Link copied" />
    </div> : null}
  </div>
}
