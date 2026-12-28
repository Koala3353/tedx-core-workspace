// busy: the project-wide auth email cap (Supabase Auth > Rate Limits) is used up.
// cooldown: this address asked for a code moments ago; Auth says how many seconds to wait.
// daily_limit: the Apps Script relay has no MailApp quota left today (send-auth-email answers 429).
// rate_limited: any other 429, such as too many code checks from this network.
export type EmailCodeErrorKind = 'busy' | 'cooldown' | 'daily_limit' | 'rate_limited' | 'invalid_code' | 'not_allowed' | 'unavailable'
export class EmailCodeError extends Error {
  readonly kind: EmailCodeErrorKind
  readonly waitSeconds?: number
  constructor(kind: EmailCodeErrorKind, message: string = kind, waitSeconds?: number) {
    super(message); this.kind = kind; this.name = 'EmailCodeError'; this.waitSeconds = waitSeconds
  }
}

/** Maps a Supabase AuthError (or anything thrown) to an EmailCodeError. */
export function emailCodeErrorFrom(error: unknown): EmailCodeError {
  if (error instanceof EmailCodeError) return error
  const value = (error && typeof error === 'object' ? error : {}) as { status?: unknown; code?: unknown; message?: unknown }
  const code = typeof value.code === 'string' ? value.code : ''
  const message = typeof value.message === 'string' ? value.message : ''
  if (/too many emails today/i.test(message)) return new EmailCodeError('daily_limit', message)
  if (code === 'over_email_send_rate_limit' || /email rate limit/i.test(message)) return new EmailCodeError('busy', message)
  const after = /after (\d{1,4}) seconds?/i.exec(message)
  if (after) return new EmailCodeError('cooldown', message, Math.min(3600, Number(after[1])))
  if (value.status === 429 || /rate_limit|over_.*limit/.test(code) || /rate limit|too many/i.test(message)) return new EmailCodeError('rate_limited', message)
  if (/otp_expired|invalid_credentials|token/.test(code) || /expired|invalid.*(token|otp|code)/i.test(message)) return new EmailCodeError('invalid_code', message)
  if (/signup_disabled|email_address_not_authorized|email_address_invalid|otp_disabled|email_provider_disabled/.test(code)) return new EmailCodeError('not_allowed', message)
  return new EmailCodeError('unavailable', message)
}


/** People may type only the part before the @; the school ending is filled in for them. */
export function schoolEmail(value: string): string {
  const email = value.trim().toLowerCase()
  if (!email) return ''
  const at = email.indexOf('@')
  return at < 0 ? email + '@student.ateneo.edu' : at === email.length - 1 ? email + 'student.ateneo.edu' : email
}
