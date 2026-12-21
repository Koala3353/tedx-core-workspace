import { isSharedRead } from './requestDedupe'

/**
 * Retries a read that failed for a temporary server reason.
 *
 * On the small database plan, the first page load after a quiet night can stall for a few seconds
 * while the server pages its memory back in (2026-12-20: one stall timed out seven reads at once:
 * statement timeouts 57014, pool timeouts PGRST003, gateway 504). Every one of those reads would
 * have worked a moment later, but the page showed "could not be loaded" instead.
 *
 * Safety rules:
 *  - only reads are retried (the same list requestDedupe shares: GET on REST, read_/list_/search_
 *    RPCs and the other named reads); a write is never sent twice;
 *  - only for temporary codes (timeout, full pool, connection lost, 503/504), at most twice,
 *    after 0.8 s and 2.4 s;
 *  - requests with an AbortSignal that has fired are not retried;
 *  - when the last try still fails, `onGiveUp` hears about it (error reporting), then the failed
 *    response is returned unchanged, so callers behave exactly as before.
 */
const TRANSIENT_CODES = new Set(['57014', '53300', '53400', 'PGRST000', 'PGRST001', 'PGRST002', 'PGRST003'])
const DELAYS_MS = [800, 2400]

async function transientCode(response: Response): Promise<string | null> {
  if (response.status === 503 || response.status === 504) return String(response.status)
  if (response.status < 500) return null
  if (!(response.headers.get('content-type') ?? '').includes('json')) return null
  try {
    const body = await response.clone().json() as { code?: unknown }
    return typeof body?.code === 'string' && TRANSIENT_CODES.has(body.code) ? body.code : null
  } catch { return null }
}

export function retryTransientReads(
  base: typeof fetch,
  { delays = DELAYS_MS, wait = (ms: number) => new Promise<void>(r => setTimeout(r, ms)), onGiveUp }:
  { delays?: number[]; wait?: (ms: number) => Promise<void>; onGiveUp?: (name: string, code: string) => void } = {},
): typeof fetch {
  return async (input, init) => {
    const method = (init?.method ?? (input instanceof Request ? input.method : 'GET')).toUpperCase()
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    // A Request object's body can only be read once; only plain (url, init) calls are retried.
    if (input instanceof Request || !isSharedRead(method, url)) return base(input, init)
    let response = await base(input, init)
    for (let attempt = 0; ; attempt++) {
      const code = await transientCode(response)
      if (!code) return response
      if (attempt >= delays.length || init?.signal?.aborted) {
        onGiveUp?.(new URL(url).pathname.replace(/^\/rest\/v1\/(rpc\/)?/, ''), code)
        return response
      }
      await wait(delays[attempt] * (0.85 + Math.random() * 0.3))
      if (init?.signal?.aborted) return response
      response = await base(input, init)
    }
  }
}
