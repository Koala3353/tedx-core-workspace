// Kept apart from Palette.tsx so the header button and hubs can open the palette without
// pulling the whole palette into the first download (Palette.tsx loads on its own, just after).
export const paletteEvent = 'workspace-palette-open'
export type PaletteMode = 'find' | 'add'
/** Opens the palette from anywhere (header button, menus, other features). */
export function openPalette(text = '', mode: PaletteMode = 'find'): void { window.dispatchEvent(new CustomEvent(paletteEvent, { detail: { text, mode } })) }
