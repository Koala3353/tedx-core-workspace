import { formatDateTime } from '../../lib/format'
import { useCallback, useEffect, useId, useRef, useState, type DragEvent, type ReactNode } from 'react'
import { Bug, Camera, ChevronLeft, ChevronRight, ImagePlus, ImageOff, Lightbulb, MessageSquareText, Wrench, X, ZoomIn, ZoomOut } from 'lucide-react'
import { Sheet, announce, toast } from '../../components/stage'
import type { FeatureImage, FeatureKind, FeatureRequestsApi, FeatureStatus, FeatureUrgency } from './api'
import { IMAGE_ACCEPT, ImageProblem, MAX_IMAGES, formatBytes, imageFiles, prepareImage, type DraftImage } from './images'

/* Labels and pills shared by the request page, the detail view and the inbox. */

export const kindLabel: Record<FeatureKind, string> = { bug: 'Problem', feature: 'Idea', improvement: 'Improvement', message: 'Question' }
export const kindPlural: Record<FeatureKind, string> = { bug: 'Problems', feature: 'Ideas', improvement: 'Improvements', message: 'Questions' }
export const kindIcon = { bug: Bug, feature: Lightbulb, improvement: Wrench, message: MessageSquareText } as const

const doneWord = (kind?: FeatureKind) => (kind === 'bug' ? 'Fixed' : kind === 'message' ? 'Answered' : 'Done')
/** The word for a status. The sender and the developer see the same words, except where they stand on opposite sides. */
export function statusText(status: FeatureStatus, kind?: FeatureKind, developer = false): string {
  switch (status) {
    case 'new': return developer ? 'New' : 'Received'
    case 'needs_info': return developer ? 'Waiting on them' : 'Needs your reply'
    case 'planned': return 'Planned'
    case 'in_progress': return 'Looking into it'
    case 'on_hold': return 'On hold'
    case 'done': return doneWord(kind)
    case 'declined': return 'Not doing'
  }
}
/** One sentence for the sender about what the status means for them. */
export function statusSentence(status: FeatureStatus, kind: FeatureKind, developer: string): string {
  switch (status) {
    case 'new': return `${developer} has this and will reply here.`
    case 'needs_info': return `${developer} asked you something, and your answer sends this back to them.`
    case 'planned': return `${developer} plans to do this, and you will hear when it is ready.`
    case 'in_progress': return `${developer} is working on this now.`
    case 'on_hold': return `${developer} paused this for now. It is still on the list.`
    case 'done': return kind === 'bug' ? 'This should work now. Reply here if it still happens.' : kind === 'message' ? 'Reply here if you still have a question.' : 'This is ready to use. Reply here if something is off.'
    case 'declined': return `${developer} decided not to do this. You can still reply here.`
  }
}

/** Status as plain coloured text (feature-requests.css, .fr-status[data-status]). */
export function FeatureStatusText({ status, kind, developer }: { status: FeatureStatus; kind?: FeatureKind; developer?: boolean }) {
  return <span className="fr-status" data-status={status}>{statusText(status, kind, developer)}</span>
}

export const isClosed = (status: FeatureStatus) => status === 'done' || status === 'declined'
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name
export const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)))

/** Text as typed, with full https links made clickable. */
export function RichText({ text }: { text: string }) {
  return <p className="fr-pre">{text.split(/(https:\/\/[^\s<>"']+[^\s<>"'.,;:!?)])/g).map((part, i) => i % 2 ? <a key={i} href={part} target="_blank" rel="noreferrer">{part}</a> : part)}</p>
}

export function UrgencyTag({ urgency }: { urgency: FeatureUrgency }) {
  if (urgency === 'normal') return null
  return <span className={`fr-tag fr-tag--${urgency}`}>{urgency === 'high' ? 'Urgent' : 'Not urgent'}</span>
}

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Manila' })
export const shortDate = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : dateFormat.format(d) }
export const dateTime = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : formatDateTime(iso) }
export const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`

/* ── Draft images: pick, paste, drop, camera roll ─────────────────────── */

/**
 * Draft images for a form. Paste is handled by the form (onPaste={picker.paste}) so a screenshot
 * pasted into any field lands here.
 */
export function useDraftImages() {
  const [items, setItems] = useState<DraftImage[]>([])
  const [busy, setBusy] = useState(0)
  const itemsRef = useRef(items)
  useEffect(() => { itemsRef.current = items }, [items])
  useEffect(() => () => { for (const i of itemsRef.current) if (i.previewUrl) URL.revokeObjectURL(i.previewUrl) }, [])

  async function add(files: File[]) {
    if (files.length === 0) return
    const room = MAX_IMAGES - itemsRef.current.length - busy
    if (room <= 0) { toast(`You can add up to ${MAX_IMAGES} images.`, { tone: 'error' }); return }
    const take = files.slice(0, room)
    if (files.length > room) toast(`Only ${room} more ${room === 1 ? 'image fits' : 'images fit'}. The rest were left out.`, { tone: 'info' })
    setBusy(b => b + take.length)
    let added = 0
    for (const file of take) {
      try {
        const prepared = await prepareImage(file)
        setItems(list => [...list, prepared])
        added++
      } catch (error) {
        toast(error instanceof ImageProblem ? error.message : 'An image could not be added. Try again.', { tone: 'error' })
      } finally {
        setBusy(b => b - 1)
      }
    }
    if (added) announce(`${plural(added, 'image')} added`)
  }
  function remove(id: string) {
    setItems(list => {
      const gone = list.find(i => i.id === id)
      if (gone?.previewUrl) URL.revokeObjectURL(gone.previewUrl)
      return list.filter(i => i.id !== id)
    })
    announce('Image removed')
  }
  function clear() {
    for (const i of itemsRef.current) if (i.previewUrl) URL.revokeObjectURL(i.previewUrl)
    setItems([])
  }
  /** Puts saved draft images back (the object URLs are made again by the caller). */
  const restore = useCallback((saved: DraftImage[]) => { setItems(list => list.length ? list : saved) }, [])
  function paste(event: React.ClipboardEvent) {
    const files = imageFiles(event.clipboardData?.files)
    if (files.length === 0) return
    event.preventDefault()
    void add(files)
  }
  return { items, busy: busy > 0, add, remove, clear, paste, restore }
}
export type DraftImages = ReturnType<typeof useDraftImages>

export function ImagePicker({ picker, label = 'Screenshots or photos', hint, compact }: { picker: DraftImages; label?: string; hint?: ReactNode; compact?: boolean }) {
  const input = useRef<HTMLInputElement>(null)
  const camera = useRef<HTMLInputElement>(null)
  const id = useId()
  const [over, setOver] = useState(false)
  const full = picker.items.length >= MAX_IMAGES
  function drop(event: DragEvent) {
    event.preventDefault()
    setOver(false)
    void picker.add(imageFiles(event.dataTransfer?.files))
  }
  return <div className={`fr-picker${compact ? ' fr-picker--compact' : ''}`}>
    {compact ? null : <p className="fr-picker__label" id={id}>{label}</p>}
    <div className={`fr-drop${over ? ' is-over' : ''}`} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={drop}>
      {picker.items.length ? <ul className="fr-thumbs" aria-label="Images to send">
        {picker.items.map(item => <li key={item.id} className="fr-thumb">
          {item.previewUrl ? <img src={item.previewUrl} alt={item.name} /> : <span className="fr-thumb__none"><ImageOff size={18} aria-hidden="true" /><span>{item.extension.toUpperCase()}</span></span>}
          <span className="fr-thumb__size">{formatBytes(item.blob.size)}</span>
          <button type="button" className="fr-thumb__remove" onClick={() => picker.remove(item.id)} aria-label={`Remove ${item.name}`}><X size={16} aria-hidden="true" /></button>
        </li>)}
        {picker.busy ? <li className="fr-thumb fr-thumb--busy" aria-label="Preparing image"><span className="fr-spinner" aria-hidden="true" /></li> : null}
      </ul> : picker.busy ? <p className="fr-drop__hint" role="status">Preparing image…</p> : null}
      <button type="button" className="button button--secondary button--sm fr-drop__add" onClick={() => input.current?.click()} disabled={full}
        aria-describedby={compact ? undefined : id}>
        <ImagePlus size={16} aria-hidden="true" />{compact ? 'Add image' : picker.items.length ? 'Add another' : 'Choose a picture'}
      </button>
      {compact ? null : <button type="button" className="button button--secondary button--sm fr-drop__add fr-drop__camera" onClick={() => camera.current?.click()} disabled={full}>
        <Camera size={16} aria-hidden="true" />Take a photo
      </button>}
      {compact ? null : <p className="fr-drop__hint">{hint ?? 'You can also paste a screenshot or drag it here.'}</p>}
      <input ref={input} type="file" accept={IMAGE_ACCEPT} multiple hidden onChange={e => { void picker.add(imageFiles(e.currentTarget.files)); e.currentTarget.value = '' }} />
      {compact ? null : <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e => { void picker.add(imageFiles(e.currentTarget.files)); e.currentTarget.value = '' }} />}
    </div>
  </div>
}

/* ── Saved images: signed thumbnails and a tap-to-zoom viewer ─────────── */

/** Signs the given paths once per set; a failed signing just shows a placeholder. */
export function useSignedUrls(api: FeatureRequestsApi | undefined, paths: string[]) {
  const [urls, setUrls] = useState<Record<string, string>>({})
  const key = paths.join('|')
  useEffect(() => {
    if (!api || !key) return
    let live = true
    const wanted = key.split('|')
    const sign = () => api.imageUrls(wanted).then(found => { if (live) setUrls(prev => ({ ...prev, ...found })) }).catch(() => {})
    void sign()
    // Signed links last an hour; renew them so a page left open keeps showing its images.
    const timer = window.setInterval(sign, 50 * 60 * 1000)
    return () => { live = false; window.clearInterval(timer) }
  }, [api, key])
  return urls
}

export function ImageGallery({ images, urls, label }: { images: FeatureImage[]; urls: Record<string, string>; label: string }) {
  const [open, setOpen] = useState<number | null>(null)
  if (images.length === 0) return null
  return <>
    <ul className="fr-thumbs fr-thumbs--saved" aria-label={label}>
      {images.map((img, i) => <li key={img.id} className="fr-thumb">
        <button type="button" className="fr-thumb__open" onClick={() => setOpen(i)} aria-label={`Open image ${i + 1} of ${images.length}`}>
          {urls[img.path] ? <img src={urls[img.path]} alt="" loading="lazy" /> : <span className="fr-thumb__none"><ImageOff size={18} aria-hidden="true" /><span>Image</span></span>}
        </button>
      </li>)}
    </ul>
    <ImageViewer images={images} urls={urls} index={open} onIndex={setOpen} />
  </>
}

function ImageViewer({ images, urls, index, onIndex }: { images: FeatureImage[]; urls: Record<string, string>; index: number | null; onIndex: (i: number | null) => void }) {
  const [zoom, setZoom] = useState(false)
  const [last, setLast] = useState(0)
  if (index !== null && index !== last) setLast(index)
  const shown = index ?? last
  const img = images[shown]
  const many = images.length > 1
  const go = (step: number) => { setZoom(false); onIndex((shown + step + images.length) % images.length) }
  const url = img ? urls[img.path] : undefined
  return <Sheet open={index !== null} onClose={() => { setZoom(false); onIndex(null) }} wide title={many ? `Image ${shown + 1} of ${images.length}` : 'Image'}
    footer={<div className="fr-viewer__bar">
      {many ? <button type="button" className="button button--quiet button--sm" onClick={() => go(-1)}><ChevronLeft size={16} aria-hidden="true" />Previous</button> : <span />}
      {url ? <button type="button" className="button button--secondary button--sm" onClick={() => setZoom(z => !z)} aria-pressed={zoom}>
        {zoom ? <ZoomOut size={16} aria-hidden="true" /> : <ZoomIn size={16} aria-hidden="true" />}{zoom ? 'Fit to screen' : 'Zoom in'}</button> : null}
      {many ? <button type="button" className="button button--quiet button--sm" onClick={() => go(1)}>Next<ChevronRight size={16} aria-hidden="true" /></button> : <span />}
    </div>}>
    <div className={`fr-viewer${zoom ? ' is-zoomed' : ''}`} onKeyDown={e => { if (many && e.key === 'ArrowRight') go(1); if (many && e.key === 'ArrowLeft') go(-1) }}>
      {url ? <button type="button" className="fr-viewer__img" onClick={() => setZoom(z => !z)} aria-label={zoom ? 'Fit image to screen' : 'Zoom in on image'}>
        <img src={url} alt={`Image ${shown + 1}`} />
      </button> : <p className="fr-muted">This image could not be shown. Try again in a moment.</p>}
      {url ? <a className="fr-viewer__link" href={url} target="_blank" rel="noreferrer">Open full size in a new tab</a> : null}
    </div>
  </Sheet>
}
