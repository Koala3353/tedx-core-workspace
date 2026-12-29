// Kept apart from Palette.tsx so the header button and hubs can open the palette without
// pulling the whole palette into the first download (Palette.tsx loads on its own, just after).
export const paletteEvent = 'workspace-palette-open'
export type PaletteMode = 'find' | 'add'
type PaletteRequest = { text: string; mode: PaletteMode }
let listening = false, early: PaletteRequest | null = null
/** Opens the palette from anywhere (header button, menus, other features). A tap before its code has arrived is kept. */
export function openPalette(text = '', mode: PaletteMode = 'find'): void {
  const detail: PaletteRequest = { text, mode }
  if (listening) window.dispatchEvent(new CustomEvent(paletteEvent, { detail }))
  else early = detail
}
/** Called by the palette once it listens: true from then on, and false when it goes. */
export function paletteListens(on: boolean): void {
  listening = on
  const waiting = early
  if (on && waiting) { early = null; openPalette(waiting.text, waiting.mode) }
}
