// Face ID, fingerprint or device PIN sign-in (passkeys). A passkey belongs to one person's account and
// one web address, and it replaces nothing: the email code and Google keep working. The buttons show
// only while passkeys are switched on in Supabase (Authentication > Passkeys), which the public auth
// settings report, so turning them on or off needs no new version of the site.
// If the site's web address changes, every passkey has to be set up again.
import type { createSupabaseClient } from '../../lib/supabase'
import type { ClientEnvironment } from '../../lib/env'

export type Passkey = { id: string; name: string; createdAt: string; lastUsedAt?: string }
export type PasskeysApi = {
  /** Switched on for this project, and this browser can do it. */
  available: () => Promise<boolean>
  /** Resolves false when the person closed the prompt. */
  signIn: () => Promise<boolean>
  add: () => Promise<boolean>
  list: () => Promise<Passkey[]>
  remove: (id: string) => Promise<void>
}

const hintKey = 'tedx-passkey-here'
/** This browser has used a passkey before, so the sign-in page offers it first. */
export function passkeyUsedHere(): boolean { try { return localStorage.getItem(hintKey) === '1' } catch { return false } }
export function rememberPasskeyHere(used: boolean) { try { if (used) localStorage.setItem(hintKey, '1'); else localStorage.removeItem(hintKey) } catch { /* Storage optional. */ } }

export function browserHasPasskeys(): boolean {
  return typeof window !== 'undefined' && 'PublicKeyCredential' in window && typeof navigator.credentials?.create === 'function'
}

type Failure = { name?: unknown; code?: unknown; message?: unknown; cause?: unknown }

/** The person closed the prompt, or it timed out. Nothing went wrong, so nothing is reported. */
export function passkeyCancelled(error: unknown): boolean {
  for (let value = error as Failure | undefined, depth = 0; value && typeof value === 'object' && depth < 4; value = value.cause as Failure | undefined, depth++) {
    if (value.name === 'NotAllowedError' || value.name === 'AbortError' || value.code === 'ERROR_CEREMONY_ABORTED') return true
  }
  return false
}

export function passkeyMessage(error: unknown, doing: 'signIn' | 'add' | 'manage'): string {
  const value = (error && typeof error === 'object' ? error : {}) as { status?: unknown } & Failure
  const code = typeof value.code === 'string' ? value.code : ''
  const cause = (value.cause ?? {}) as Failure
  if (code === 'webauthn_credential_exists' || code === 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' || cause.name === 'InvalidStateError') return 'This device is already set up, so you can use it the next time you sign in.'
  if (code === 'too_many_passkeys') return 'You have reached the limit. Remove one you no longer use, then add this device.'
  if (code === 'webauthn_credential_not_found') return 'That passkey no longer works here. Sign in with an email code, then set up this device again in Settings.'
  if (code === 'passkey_disabled') return 'This is switched off right now, so please use an email code instead.'
  if (code === 'webauthn_challenge_expired' || code === 'webauthn_challenge_not_found') return 'That took a little too long, so please try again.'
  if (value.status === 429 || /rate_limit/.test(code)) return 'There were too many tries from this network. Wait a few minutes, then try again.'
  if (doing === 'signIn') return 'We couldn\'t sign you in that way. Try again, or use an email code instead.'
  return doing === 'add' ? 'We couldn\'t set up this device. Check your connection, then try again.' : 'We couldn\'t save that. Check your connection, then try again.'
}

type Settings = { passkeys_enabled?: unknown }

export function createPasskeysApi(ready: ReturnType<typeof createSupabaseClient>, environment: ClientEnvironment): PasskeysApi {
  let enabled: Promise<boolean> | undefined
  const client = async () => { const value = await ready; if (!value) throw new Error('unavailable'); return value }
  return {
    available() {
      if (!browserHasPasskeys() || environment.state !== 'configured') return Promise.resolve(false)
      enabled ??= fetch(environment.supabaseUrl + '/auth/v1/settings', { headers: { apikey: environment.supabasePublishableKey } })
        .then(async response => response.ok && ((await response.json()) as Settings).passkeys_enabled === true)
        .catch(() => { enabled = undefined; return false })
      return enabled
    },
    async signIn() {
      const { error } = await (await client()).auth.signInWithPasskey()
      if (!error) { rememberPasskeyHere(true); return true }
      if (passkeyCancelled(error)) return false
      if ((error as Failure).code === 'webauthn_credential_not_found') rememberPasskeyHere(false)
      throw new Error(passkeyMessage(error, 'signIn'))
    },
    async add() {
      const { error } = await (await client()).auth.registerPasskey()
      if (!error) { rememberPasskeyHere(true); return true }
      if (passkeyCancelled(error)) return false
      throw new Error(passkeyMessage(error, 'add'))
    },
    async list() {
      const { data, error } = await (await client()).auth.passkey.list()
      if (error) throw new Error(passkeyMessage(error, 'manage'))
      return (data ?? []).map(item => ({ id: item.id, name: item.friendly_name?.trim() || 'Saved device', createdAt: item.created_at, ...(item.last_used_at ? { lastUsedAt: item.last_used_at } : {}) }))
    },
    async remove(id) {
      const { error } = await (await client()).auth.passkey.delete({ passkeyId: id })
      if (error) throw new Error(passkeyMessage(error, 'manage'))
    },
  }
}
