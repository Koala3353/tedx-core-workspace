type Answer = { state: string }

/** How long the first request may stay silent before a second one leaves next to it. */
const SECOND_TRY_MS = 5_000

/**
 * The access check while the app opens. One request that stalls (a phone waking up, a dropped
 * connection) used to hold the opening screen for its full 15 seconds. Here a second one leaves
 * after 5 seconds, or at once when the first fails, and whichever answers first is used. It is an
 * error only when both fail.
 */
export async function firstCheck<A extends Answer>(ask: () => Promise<A>, wait = SECOND_TRY_MS): Promise<A> {
  const first = ask()
  let timer: ReturnType<typeof setTimeout> | undefined
  const early = await Promise.race([first, new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), wait) })])
  clearTimeout(timer)
  if (early && early.state !== 'error') return early
  const second = ask()
  return new Promise((resolve, reject) => {
    let failed = 0
    for (const check of [first, second]) check.then(answer => { if (answer.state !== 'error' || ++failed === 2) resolve(answer) }, reject)
  })
}
