import { useState } from 'react'
import { safeStorage } from '../../lib/clientState'

/* The developer's short replies, kept on this device. */
const KEY = 'tedx-saved-replies'
const starters = [
  'Thank you for sending this. I am looking into it now.',
  'This is fixed. Please reload the page and tell me if it still happens.',
  'I could not make this happen on my side. Which page were you on, and what did you tap just before it?',
  'Good idea. I added it to the list, and you will hear from me here when it is ready.',
]
function read(): string[] {
  try {
    const list: unknown = JSON.parse(safeStorage.get(KEY) ?? 'null')
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : starters
  } catch { return starters }
}

export function useSavedReplies() {
  const [list, setList] = useState(read)
  const store = (next: string[]) => { setList(next); safeStorage.set(KEY, JSON.stringify(next)) }
  return {
    list,
    add: (text: string) => { const t = text.trim(); if (t && !list.includes(t)) store([t, ...list].slice(0, 30)) },
    remove: (text: string) => store(list.filter(x => x !== text)),
  }
}
