import { safeStorage } from '../../lib/clientState'
import type { FeatureKind, UploadedImage } from './api'
import type { DraftImage } from './images'

/*
 * A report that has not been sent stays on this device, so a lost connection or a closed tab loses nothing.
 * Words go to local storage and pictures to IndexedDB, both under the signed-in member, and both are removed
 * once the report is sent, when the person clears it, or after 14 days.
 */
const KEEP_MS = 14 * 86_400_000

export type ReportDraft = {
  /** Chosen up front and kept with the draft, so sending again after a lost reply never makes a second report. */
  key: string
  kind: FeatureKind | null; details: string; urgent: boolean; pagePath: string; includeLogs: boolean
  /** Which prefill it belongs to: '' for a report the person started themselves. */
  origin: string
  uploaded: [string, UploadedImage][]
  at: number
}

const textKey = (slot: string) => `tedx-report-draft:${slot}`

export function readDraft(slot: string, origin: string): ReportDraft | null {
  try {
    const d = JSON.parse(safeStorage.get(textKey(slot)) ?? 'null') as ReportDraft | null
    if (!d || typeof d.key !== 'string' || typeof d.details !== 'string' || d.origin !== origin || !Array.isArray(d.uploaded)) return null
    if (Date.now() - d.at > KEEP_MS) { clearDraft(slot); return null }
    return d
  } catch { return null }
}
export function writeDraft(slot: string, draft: ReportDraft): void { safeStorage.set(textKey(slot), JSON.stringify(draft)) }
export function clearDraft(slot: string): void { safeStorage.remove(textKey(slot)); void writeDraftImages(slot, []) }

function store(mode: IDBTransactionMode): Promise<IDBObjectStore | null> {
  return new Promise(resolve => {
    try {
      const open = indexedDB.open('tedx-report-drafts', 1)
      open.onupgradeneeded = () => { open.result.createObjectStore('images') }
      open.onerror = () => resolve(null)
      open.onsuccess = () => {
        const tx = open.result.transaction('images', mode)
        tx.oncomplete = tx.onabort = tx.onerror = () => open.result.close()
        resolve(tx.objectStore('images'))
      }
    } catch { resolve(null) }
  })
}

export async function writeDraftImages(slot: string, images: DraftImage[]): Promise<void> {
  try {
    const s = await store('readwrite')
    if (images.length) s?.put(images.map(i => ({ ...i, previewUrl: null })), slot)
    else s?.delete(slot)
  } catch { /* Pictures are kept when the browser allows it. */ }
}

export async function readDraftImages(slot: string): Promise<DraftImage[]> {
  try {
    const s = await store('readonly')
    if (!s) return []
    return await new Promise(resolve => {
      const get = s.get(slot)
      get.onerror = () => resolve([])
      get.onsuccess = () => {
        const list = Array.isArray(get.result) ? get.result as DraftImage[] : []
        resolve(list.filter(i => i.blob instanceof Blob).map(i => ({ ...i, previewUrl: i.width ? URL.createObjectURL(i.blob) : null })))
      }
    })
  } catch { return [] }
}

/* ── Reply drafts: words only, one per report ── */
const replyKey = (id: string) => `tedx-reply-draft:${id}`
export const readReplyDraft = (id: string) => safeStorage.get(replyKey(id)) ?? ''
export const writeReplyDraft = (id: string, text: string) => { if (text.trim()) safeStorage.set(replyKey(id), text); else safeStorage.remove(replyKey(id)) }
