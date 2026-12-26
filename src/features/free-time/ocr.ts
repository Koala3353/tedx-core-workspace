import type { Worker } from 'tesseract.js'
import type { Picture } from './schedule'

/** Served from this site (vite.config.ts, "schedule-reader"), so a screenshot never leaves the person's device. */
const files = `${import.meta.env.BASE_URL}assets/ocr-7.0.0/`

/** Bigger, grey and without grid lines or cell colours: small text on a coloured table reads far better this way. */
async function prepare(file: Blob): Promise<{ canvas: HTMLCanvasElement; lines: number[] }> {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(3, Math.max(1, 2600 / bitmap.width), Math.sqrt(12e6 / (bitmap.width * bitmap.height)))
  const canvas = document.createElement('canvas')
  const w = canvas.width = Math.round(bitmap.width * scale), h = canvas.height = Math.round(bitmap.height * scale)
  const context = canvas.getContext('2d', { willReadFrequently: true })!
  context.fillStyle = '#fff'
  context.fillRect(0, 0, w, h)
  context.imageSmoothingQuality = 'high'
  context.drawImage(bitmap, 0, 0, w, h)
  bitmap.close()
  const image = context.getImageData(0, 0, w, h), px = image.data, grey = new Uint8Array(w * h)
  for (let i = 0, p = 0; i < grey.length; i++, p += 4) grey[i] = (px[p] * 77 + px[p + 1] * 150 + px[p + 2] * 29) >> 8
  // Each small tile is compared with its own most common shade, so white on blue reads like black on white.
  const ink = new Uint8Array(w * h), tile = 28
  for (let ty = 0; ty < h; ty += tile) for (let tx = 0; tx < w; tx += tile) {
    const counts = new Uint32Array(32)
    const y1 = Math.min(h, ty + tile * 2), x1 = Math.min(w, tx + tile * 2)
    for (let y = Math.max(0, ty - tile); y < y1; y += 2) for (let x = Math.max(0, tx - tile); x < x1; x += 2) counts[grey[y * w + x] >> 3]++
    const ground = counts.indexOf(Math.max(...counts)) * 8 + 4
    for (let y = ty; y < Math.min(h, ty + tile); y++) for (let x = tx; x < Math.min(w, tx + tile); x++) ink[y * w + x] = Math.min(255, Math.max(0, Math.abs(grey[y * w + x] - ground) - 14) * 2)
  }
  // Long straight runs are table lines, never letters.
  const long = Math.round(38 * scale)
  const wipe = (count: number, length: number, at: (line: number, i: number) => number) => {
    for (let line = 0; line < count; line++) for (let i = 0, from = 0; i <= length; i++) {
      if (i < length && ink[at(line, i)] > 70) continue
      if (i - from >= long) for (let k = from; k < i; k++) grey[at(line, k)] = 0
      from = i + 1
    }
  }
  grey.fill(1)
  wipe(h, w, (y, x) => y * w + x)
  // Then the upright lines, which also say where each day's column starts and ends.
  const upright = new Uint32Array(w)
  wipe(w, h, (x, y) => y * w + x)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (!grey[y * w + x] && ink[y * w + x] > 70) upright[x]++
  const tallest = Math.max(...upright), lines: number[] = []
  for (let x = 0; x < w; x++) if (tallest > h * .3 && upright[x] > tallest * .6 && (!lines.length || x - lines[lines.length - 1] > 12 * scale)) lines.push(x)
  for (let i = 0, p = 0; i < ink.length; i++, p += 4) { px[p] = px[p + 1] = px[p + 2] = grey[i] ? 255 - ink[i] : 255; px[p + 3] = 255 }
  context.putImageData(image, 0, 0)
  return { canvas, lines }
}

let ready: Promise<Worker> | null = null
let report: ((share: number) => void) | undefined
/** Loads the reader once per visit. The first time on a device it downloads about 5 MB. */
function reader(): Promise<Worker> {
  return ready ??= import('tesseract.js').then(async ({ createWorker, PSM, OEM }) => {
    const worker = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: files + 'worker.min.js', corePath: files.replace(/\/$/, ''), langPath: files.replace(/\/$/, ''), workerBlobURL: false,
      logger: m => { if (m.status === 'recognizing text') report?.(m.progress) },
    })
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT, user_defined_dpi: '200' })
    return worker
  }).catch((error: unknown) => { ready = null; throw error })
}

/** The words in a picture, read on this device. Positions are in pixels of `width`. */
export async function readPicture(file: Blob, progress?: (share: number) => void): Promise<Picture> {
  const [{ canvas, lines }, worker] = await Promise.all([prepare(file), reader()])
  report = progress
  try {
    const { data } = await worker.recognize(canvas, {}, { blocks: true, text: false })
    const words = (data.blocks ?? []).flatMap(b => b.paragraphs.flatMap(p => p.lines.flatMap(l => l.words)))
    return { width: canvas.width, lines, words: words.filter(w => w.confidence > 20 && w.text.trim()).map(w => ({ text: w.text.trim(), ...w.bbox })) }
  } finally { report = undefined }
}

/** Frees the memory the reader holds (about 100 MB) when the page closes. */
export function closeReader(): void { const open = ready; ready = null; void open?.then(worker => worker.terminate()).catch(() => undefined) }
