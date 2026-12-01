import { useCallback, useState } from 'react'

/** One flag per person per device: the welcome plays once, the first time they open the workspace. */
const keyFor = (memberKey: string) => `tedx-welcome-seen:${memberKey}`

function read(memberKey: string): boolean {
  if (!memberKey) return true
  try { return window.localStorage.getItem(keyFor(memberKey)) === '1' } catch { return true }
}

/**
 * Whether this person has already seen the welcome cinematic on this device.
 * When storage is unavailable it reports seen, so nobody is shown the welcome on every visit.
 */
export function useWelcomeSeen(memberKey: string): { seen: boolean; markSeen: () => void; reset: () => void } {
  const [state, setState] = useState(() => ({ key: memberKey, seen: read(memberKey) }))
  // A different person signs in on the same tab: read their own flag.
  const current = state.key === memberKey ? state : { key: memberKey, seen: read(memberKey) }
  if (current !== state) setState(current)

  const markSeen = useCallback(() => {
    try { window.localStorage.setItem(keyFor(memberKey), '1') } catch { /* Storage optional. */ }
    setState({ key: memberKey, seen: true })
  }, [memberKey])

  const reset = useCallback(() => {
    try { window.localStorage.removeItem(keyFor(memberKey)) } catch { /* Storage optional. */ }
    setState({ key: memberKey, seen: false })
  }, [memberKey])

  return { seen: current.seen, markSeen, reset }
}
