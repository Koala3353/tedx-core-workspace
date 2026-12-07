import { browserFamily } from '../../lib/errorReport'
import type { PreparedImage } from './api'

/*
 * Images for bug reports and replies: checked and, when large, scaled down in the browser before
 * upload. The server and the Storage bucket check type and size again (10 MB, png/jpeg/webp/heic).
 */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024
export const MAX_IMAGES = 10
/** Longest side after scaling. Big enough to read a phone or laptop screenshot. */
const MAX_SIDE = 2560
/** Re-encode anything over this even when it is small enough in pixels. */
const SOFT_BYTES = 2.5 * 1024 * 1024

const extensions: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/heic': 'heic', 'image/heif': 'heif' }
export const IMAGE_ACCEPT = 'image/png,image/jpeg,image/webp,image/heic,image/heif,.heic,.heif'

export type DraftImage = PreparedImage & { id: string; name: string; previewUrl: string | null }

/** The type to store, from the browser's type or (HEIC on some browsers) the file name. */
export function imageType(file: File): string | null {
  const type = file.type.toLowerCase()
  if (type in extensions) return type
  if (type === 'image/jpg') return 'image/jpeg'
  const ext = file.name.toLowerCase().split('.').pop() ?? ''
  if (ext === 'heic') return 'image/heic'
  if (ext === 'heif') return 'image/heif'
  if (!type && (ext === 'jpg' || ext === 'jpeg')) return 'image/jpeg'
  if (!type && ext === 'png') return 'image/png'
  if (!type && ext === 'webp') return 'image/webp'
  return null
}

async function decode(file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close(): void } | null> {
  try {
    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' })
      return { source: bitmap, width: bitmap.width, height: bitmap.height, close: () => bitmap.close() }
    }
  } catch { /* fall back to an <img> */ }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    await img.decode()
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => URL.revokeObjectURL(url) }
  } catch {
    URL.revokeObjectURL(url)
    return null
  }
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob | null> {
  return new Promise(resolve => canvas.toBlob(resolve, type, quality))
}

export class ImageProblem extends Error {}

/**
 * Checks one file and scales it down when it is large. HEIC that this browser cannot open is kept
 * as is when it is under 10 MB (the developer can still download it); a preview may not show.
 */
export async function prepareImage(file: File): Promise<DraftImage> {
  const type = imageType(file)
  if (!type) throw new ImageProblem(`${file.name || 'That file'} is not an image we can take. Use PNG, JPG, WebP or HEIC.`)
  const decoded = await decode(file)
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : String(Date.now() + Math.random())
  const name = file.name || 'Pasted image'
  if (!decoded) {
    if (file.size > MAX_IMAGE_BYTES) throw new ImageProblem(`${name} is over 10 MB and this browser cannot shrink it. Try a screenshot instead.`)
    return { id, name, blob: file, mimeType: type, extension: extensions[type], width: null, height: null, previewUrl: null }
  }
  try {
    const { width, height } = decoded
    const scale = Math.min(1, MAX_SIDE / Math.max(width, height))
    const needsWork = scale < 1 || file.size > SOFT_BYTES || type === 'image/heic' || type === 'image/heif'
    if (!needsWork) return { id, name, blob: file, mimeType: type, extension: extensions[type], width, height, previewUrl: URL.createObjectURL(file) }
    const w = Math.max(1, Math.round(width * scale))
    const h = Math.max(1, Math.round(height * scale))
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new ImageProblem(`${name} could not be prepared. Try again.`)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(decoded.source, 0, 0, w, h)
    // Screenshots stay sharp as PNG when that is still small; photos become JPEG.
    let blob: Blob | null = null
    let outType = 'image/jpeg'
    if (type === 'image/png') {
      blob = await toBlob(canvas, 'image/png', 1)
      if (blob && blob.size <= SOFT_BYTES) outType = 'image/png'
      else blob = null
    }
    if (!blob) blob = await toBlob(canvas, 'image/jpeg', 0.86)
    if (!blob) throw new ImageProblem(`${name} could not be prepared. Try again.`)
    if (blob.size > MAX_IMAGE_BYTES) throw new ImageProblem(`${name} is still over 10 MB after shrinking. Try a smaller image.`)
    return { id, name, blob, mimeType: outType, extension: extensions[outType], width: w, height: h, previewUrl: URL.createObjectURL(blob) }
  } finally {
    decoded.close()
  }
}

/** Image files from a paste or drop (other files are ignored). */
export function imageFiles(list: FileList | DataTransferItemList | null | undefined): File[] {
  if (!list) return []
  const out: File[] = []
  for (let i = 0; i < list.length; i++) {
    const entry = list[i]
    const file = entry instanceof File ? entry : (entry as DataTransferItem).kind === 'file' ? (entry as DataTransferItem).getAsFile() : null
    if (file && (file.type.startsWith('image/') || imageType(file))) out.push(file)
  }
  return out
}

/** "Chrome 141 on macOS, screen 1440x900 at 2x, window 1280x720", plus the raw browser string. */
export function deviceSummary(): string {
  if (typeof navigator === 'undefined') return ''
  const agent = navigator.userAgent
  const os = /iPhone|iPad|iPod/.test(agent) ? 'iOS' : /Android/.test(agent) ? 'Android' : /Mac OS X|Macintosh/.test(agent) ? 'macOS'
    : /Windows/.test(agent) ? 'Windows' : /CrOS/.test(agent) ? 'ChromeOS' : /Linux/.test(agent) ? 'Linux' : 'another system'
  const ratio = Math.round((window.devicePixelRatio || 1) * 100) / 100
  const summary = `${browserFamily(agent)} on ${os}, screen ${window.screen.width}x${window.screen.height} at ${ratio}x, window ${window.innerWidth}x${window.innerHeight}`
  return `${summary}. ${agent}`.slice(0, 500)
}

export function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(n / 1024))} KB`
}
