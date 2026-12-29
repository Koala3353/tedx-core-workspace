import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button, Card, Disclosure, InlineError, SaveBar, SectionLoader, StatusPill, TextField, confirmSheet, toast } from '../../../components/stage'
import { SectionEditor } from '../../overview/SectionEditor'
import { TodayPhonePreview } from '../../overview/TodayPhonePreview'
import { widgetInfo } from '../../overview/widgets'
import { defaultLayout, type Layout } from '../../overview/layout'
import type { LayoutAdminApi, LayoutCommand, LayoutConfiguration, LayoutTarget, LayoutReview } from './api'

/** "Waiting on others (full), Coming up (half)" as a short list. */
function Description({ layout }: { layout: Layout | null }) {
  if (!layout) return <p className="lx-muted">The built-in default (nothing published yet).</p>
  if (!layout.widgets.length) return <p className="lx-muted">Nothing under the tasks.</p>
  return <ol className="lx-desc">{layout.widgets.map(w => <li key={w.id}>{widgetInfo[w.id].label} <span>{w.size === 'wide' ? 'full width' : 'half width'}</span></li>)}</ol>
}

const same = (a: Layout, b: Layout) => JSON.stringify(a) === JSON.stringify(b)
/** Set by a save so the next editor (remounted with the new draft) brings Publish into view. */
let revealPublish = false

/**
 * The default Today for one committee, role or the whole workspace. Left: the sections, saved
 * with the SaveBar. Once a draft is saved its review opens by itself, and Publish (the one red
 * button, shown only when nothing is unsaved) makes it the default. Right: a live phone preview.
 */
export function LayoutEditor({ api, term, target, data, picker, refreshed, onLock, onMore }: {
  api: LayoutAdminApi; term: string; target: LayoutTarget; data: LayoutConfiguration; picker: ReactNode
  refreshed: () => void; onLock: (locked: boolean) => void; onMore?: () => Promise<boolean>
}) {
  const draft = data.drafts[0]
  const unpublishedDraft = !!draft && !draft.publishedVersionId
  const initial = draft?.definition ?? data.definition ?? defaultLayout('member')
  const initialRollback = draft?.rollbackVersionId ?? null
  const [layout, setLayout] = useState<Layout>(initial)
  const [rollback, setRollback] = useState<string | null>(initialRollback)
  const [reason, setReason] = useState('')
  const [reasonError, setReasonError] = useState('')
  const [review, setReview] = useState<{ state: 'idle' | 'loading' | 'failed' } | { state: 'ready'; value: LayoutReview }>({ state: 'idle' })
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState<{ text: string; stale: boolean } | null>(null)
  const keys = useRef(new Map<string, string>())
  const dirty = !same(layout, initial) || rollback !== initialRollback

  // Background refreshes would replace what is on screen, so hold them while anything is unsaved.
  useEffect(() => { onLock(dirty || saving || !!reason.trim()) }, [dirty, saving, reason, onLock])

  /** One idempotency key per distinct command, reused when the same command is retried. */
  const keyFor = (command: LayoutCommand) => {
    const id = JSON.stringify(command)
    if (!keys.current.has(id)) keys.current.set(id, crypto.randomUUID())
    return keys.current.get(id)!
  }

  const loadReview = useCallback(async () => {
    if (!draft) return
    setReview({ state: 'loading' })
    try { setReview({ state: 'ready', value: await api.preview(draft.draftId) }) } catch { setReview({ state: 'failed' }) }
  }, [api, draft])
  useEffect(() => {
    if (review.state !== 'ready' || !revealPublish) return
    revealPublish = false
    requestAnimationFrame(() => document.getElementById('layout-publish-title')?.closest('section')?.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }))
  }, [review.state])
  // A saved draft opens its review straight away: there is nothing else to do before publishing.
  useEffect(() => { if (unpublishedDraft && !dirty && review.state === 'idle') void loadReview() }, [unpublishedDraft, dirty, review.state, loadReview])

  function edit(next: Layout) { setLayout(next); setProblem(null) }

  async function save(): Promise<boolean> {
    setProblem(null)
    const command: LayoutCommand = { action: 'save', term, target, definition: layout, baseVersion: data.version, version: draft?.version ?? 0, rollbackVersionId: rollback }
    setSaving(true)
    const result = await api.run(command, keyFor(command)).catch(() => null)
    setSaving(false)
    if (!result || !result.ok) {
      const stale = !!result && !result.ok && (result.error.kind === 'stale_version' || result.error.kind === 'conflict')
      const text = stale ? 'Someone else changed this layout while you were editing. Load their version, then make your change again.'
        : (result && !result.ok ? result.error.message : 'That did not save. Check your connection, then try again.')
      setProblem({ text, stale })
      toast(stale ? 'Someone else changed this layout' : 'Your draft did not save', { tone: 'error' })
      return false
    }
    keys.current.clear()
    revealPublish = true
    toast('Draft saved. Check it, then publish.')
    refreshed()
    return true
  }

  async function publish(): Promise<boolean> {
    if (review.state !== 'ready' || !draft) return false
    if (!reason.trim()) { setReasonError('Say in a few words why. It shows in Past versions.'); document.getElementById('layout-reason')?.focus(); return false }
    setProblem(null)
    const command: LayoutCommand = { action: 'publish', draftId: draft.draftId, version: draft.version, reviewHash: review.value.reviewHash, reason: reason.trim() }
    const result = await api.run(command, keyFor(command)).catch(() => null)
    if (!result || !result.ok) {
      const stale = !!result && !result.ok && (result.error.kind === 'stale_version' || result.error.kind === 'conflict')
      toast(stale ? 'The layout has changed. Check it again before you go on.' : 'That did not publish', { tone: 'error' })
      setProblem({ text: stale ? 'The published layout changed after you saved. Load the latest, check it again, then publish.' : (result && !result.ok ? result.error.message : 'That did not publish. Check your connection, then try again.'), stale })
      return false
    }
    keys.current.clear()
    setReason('')
    toast(`Published for ${target.label}. Members see it on Today unless they changed their own.`)
    refreshed()
    return true
  }

  async function discard() {
    setLayout(initial); setRollback(initialRollback); setProblem(null)
    toast('Changes discarded', { tone: 'info' })
  }

  const status = unpublishedDraft ? <StatusPill state="draft" label="Draft, not published" tone="info" />
    : data.definition ? <StatusPill state="approved" label="Published" /> : <StatusPill state="todo" label="Built-in default" />
  const ready = review.state === 'ready' ? review.value : null

  return <div className="lx-panes" data-edit-form data-unsaved-changes={dirty || !!reason.trim() || undefined}>
    <div className="lx-main">
      {picker}
      {data.repaired ? <p role="alert" className="lx-note">The layout you had uses sections that no longer exist. This one starts from the default, and you can save and publish it to fix that.</p> : null}
      <Card className="lx-card">
        <div className="lx-card__head">
          <div><h2 className="lx-card__title">Sections for {target.label}</h2><p className="lx-muted">Shown under the tasks on Today. Turn a section on or off, move it, or set its width.</p></div>
          {status}
        </div>
        {rollback ? <p className="lx-note">You are editing a copy of an older version. Save it to publish it again.</p> : null}
        <SectionEditor layout={layout} audience="member" onChange={edit} disabled={saving} label={`Sections for ${target.label}`} />
        <div className="lx-row">
          <Button variant="secondary" size="sm" icon={<RotateCcw size={16} aria-hidden="true" />} disabled={saving || same(layout, defaultLayout('member'))}
            onClick={() => { edit(defaultLayout('member')); setRollback(null); toast('Back to the built-in default. Save if you want to keep it.', { tone: 'info' }) }}>Reset to built-in default</Button>
        </div>
      </Card>

      {problem ? <div className="lx-problem" role="alert"><p>{problem.text}</p>
        {problem.stale ? <Button variant="secondary" size="sm" onClick={() => { setProblem(null); setReview({ state: 'idle' }); refreshed() }}>Load the latest version</Button> : null}</div> : null}

      {unpublishedDraft && !dirty ? <Card raised className="lx-card" aria-labelledby="layout-publish-title">
        <div className="lx-card__head"><div><h2 className="lx-card__title" id="layout-publish-title">Ready to publish</h2><p className="lx-muted">Saved as a draft. Nobody sees it until you publish.</p></div></div>
        {review.state === 'loading' || review.state === 'idle' ? <SectionLoader rows={2} delay={0} label="Loading the check" />
          : review.state === 'failed' ? <InlineError title="The check did not load" description="Your draft is saved." onRetry={() => void loadReview()} noDeveloper />
            : ready ? <>
              <div className="lx-compare">
                <div><h3>Now</h3>{ready.previousUnsupported ? <p className="lx-muted">An old layout that no longer works. Publishing replaces it.</p> : <Description layout={ready.previous} />}</div>
                <div><h3>After you publish</h3><Description layout={ready.proposed} /></div>
              </div>
              {ready.stale ? <div className="lx-problem" role="alert"><p>The published layout changed after you saved. Save your draft again, then publish.</p>
                <Button variant="secondary" size="sm" pendingLabel="Saving…" onClick={save}>Save my draft again</Button></div> : <>
                <TextField placeholder="Example: Heads asked to see deadlines first" id="layout-reason" label="Why this change?" hint="A few words, shown in Past versions" maxLength={2000} value={reason} error={reasonError || undefined}
                  onChange={e => { setReason(e.target.value); setReasonError('') }} />
                <Button variant="primary" className="lx-publish" pendingLabel="Publishing…" successLabel="Published" onClick={publish}>Publish for {target.label}</Button>
              </>}
            </> : null}
      </Card> : null}

      <Card className="lx-card lx-card--flat">
        <Disclosure title="Past versions" meta={data.history.length ? String(data.history.length) : 'None'}>
          {data.history.length ? <ol className="lx-history">{data.history.map(h => <li key={h.id}>
            <p className="lx-history__head">Version {h.version}<span>{h.reason || 'No reason given'}{h.rollbackVersionId ? ' · restored from an earlier version' : ''}</span></p>
            {h.supported === false ? <p className="lx-muted">This can't be restored because it uses sections that no longer exist.</p> : <Description layout={h.definition} />}
            {h.supported === false ? null : <Button size="sm" variant="secondary" disabled={saving} onClick={() => void (async () => {
              if (dirty && !await confirmSheet({ title: `Replace your changes with version ${h.version}?`, body: 'Your unsaved changes to this layout are lost. Nothing changes for anyone until you publish.', confirmLabel: 'Use version ' + h.version, cancelLabel: 'Keep my changes', tone: 'danger' })) return
              edit(h.definition); setRollback(h.id)
              toast(`Version ${h.version} copied in. Save to keep it.`, { tone: 'info' })
            })()}>Use version {h.version}</Button>}
          </li>)}</ol> : <p className="lx-muted">Nothing published for this group yet.</p>}
          {onMore ? <Button variant="quiet" size="sm" pendingLabel="Loading…" onClick={onMore}>Show older versions</Button> : null}
        </Disclosure>
      </Card>
    </div>
    <aside className="lx-side" aria-label="Live preview">
      <p className="lx-side__label">Live preview · {target.label}</p>
      <TodayPhonePreview layout={layout} caption="This uses sample data and updates as you change the sections." />
    </aside>
    <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={() => void discard()} saveLabel="Save draft" successLabel="Saved" />
  </div>
}
