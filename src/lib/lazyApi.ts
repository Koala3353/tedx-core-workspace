import { announceUpdate } from './appUpdate'

// Members a lazy API must never report: promise detection, serialisation and React internals.
const notApiMembers = new Set(['then', 'toJSON', '$$typeof', 'constructor'])

/**
 * A feature API whose module downloads on its first call instead of with the entry chunk.
 * Only for APIs whose members are all methods returning promises (checked by the types the
 * gateway declares): each call waits for the module, then calls the real method. Methods are
 * memoised so `api.method` stays referentially stable for effect dependencies.
 */
export function lazyApi<T extends object>(load: () => Promise<T>): T {
  let pending: Promise<T> | undefined
  const ready = () => pending ??= load().catch((error: unknown) => {
    pending = undefined
    // A missing chunk after a deploy: offer the new version; the call itself fails as any RPC would.
    announceUpdate()
    throw error
  })
  const methods = new Map<string, (...args: unknown[]) => Promise<unknown>>()
  return new Proxy({} as T, {
    get(_target, key) {
      if (typeof key !== 'string' || notApiMembers.has(key)) return undefined
      let method = methods.get(key)
      if (!method) {
        method = (...args) => ready().then(api => (api as Record<string, (...input: unknown[]) => Promise<unknown>>)[key](...args))
        methods.set(key, method)
      }
      return method
    },
  })
}

/*
 * Like lazyApi, for APIs that callers probe for optional members (`api.preview?`, `api.retention?.read`)
 * or that nest groups of methods. Only the members listed in `shape` exist, exactly as on the real
 * object (listed from it, 2026-12-14); `true` is a method returning a promise, an object is a nested
 * group. In development the real object is compared with the shape after it loads, so a method added
 * to an API without updating its shape here shows up as a console error instead of a missing feature.
 */
export type ApiShape = { readonly [member: string]: true | ApiShape }
export function shapedLazyApi<T extends object>(load: () => Promise<T>, shape: ApiShape): T {
  let pending: Promise<T> | undefined
  const ready = () => pending ??= load().then(api => {
    if (import.meta.env.DEV) checkShape(api, shape, '')
    return api
  }, (error: unknown) => {
    pending = undefined
    announceUpdate()
    throw error
  })
  const build = (part: ApiShape, path: string[]): Record<string, unknown> => Object.fromEntries(Object.entries(part).map(([key, value]) =>
    [key, value === true
      ? (...args: unknown[]) => ready().then(api => {
          const owner = path.reduce<Record<string, unknown>>((node, step) => node[step] as Record<string, unknown>, api as Record<string, unknown>)
          return (owner[key] as (...input: unknown[]) => Promise<unknown>).apply(owner, args)
        })
      : build(value, [...path, key])]))
  return build(shape, []) as T
}
function checkShape(real: unknown, shape: ApiShape, at: string) {
  const actual = Object.keys(real as object), expected = Object.keys(shape)
  const missing = actual.filter(key => !(key in shape)), extra = expected.filter(key => !actual.includes(key))
  if (missing.length || extra.length) console.error(`Lazy API shape out of date at "${at || 'root'}": not listed ${missing.join(', ') || '-'}; listed but absent ${extra.join(', ') || '-'}`)
  for (const [key, value] of Object.entries(shape)) if (value !== true) checkShape((real as Record<string, unknown>)[key], value, at ? at + '.' + key : key)
}
export function lazyFunction<F extends (...args: never[]) => Promise<unknown>>(load: () => Promise<F>): F {
  let pending: Promise<F> | undefined
  return ((...args: Parameters<F>) => (pending ??= load().catch((error: unknown) => { pending = undefined; announceUpdate(); throw error }))
    .then(run => run(...args))) as F
}
