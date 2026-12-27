import { reportCommandError } from './errorReport'

export type CommandErrorKind = 'permission_denied' | 'validation_failed' | 'stale_version' | 'dependency_blocked' | 'missing_approver' | 'quota_limit' | 'conflict' | 'idempotency_conflict' | 'unavailable' | 'unexpected'
export type CommandError = { kind: CommandErrorKind; message: string; retryable: boolean }
export type CommandResult<T> = { ok: true; value: T } | { ok: false; error: CommandError }

export type WorkReceipt = { workItemId: string; version: number }

const messages: Record<CommandErrorKind, string> = {
  permission_denied: 'You can\'t do this with your current role. If you think you should, ask your committee head (or a project manager, if you are the head).',
  validation_failed: 'Something in the form needs a look. Check the highlighted fields, then try again.',
  stale_version: 'Someone else changed this while you were working on it. Reload to see their change. What you typed is still here.',
  dependency_blocked: 'This can\'t happen yet because an earlier step isn\'t finished. Finish that step first, or ask your head what\'s holding it up.',
  missing_approver: 'Nobody is set to approve this yet. Ask your committee head or a project manager to choose who approves it, then try again.',
  quota_limit: 'You\'ve reached the limit for this. Remove or finish an older one, then try again.',
  conflict: 'Someone else made a change at the same time. Reload to see it, then try again. What you typed is still here.',
  idempotency_conflict: 'This looks like a copy of something you already sent with different details. Check your earlier one before sending a new one.',
  unavailable: 'We couldn\'t confirm that it went through. Check your connection, then try again.',
  unexpected: 'Something went wrong on our side. Reload the page and check it before you try again.',
}
export function mapCommandError(error: unknown): CommandError {
  const value = error && typeof error === 'object' ? error as { code?: unknown; message?: unknown } : {}
  const code = typeof value.code === 'string' ? value.code : ''
  if(code==='55000'&&value.message==='work_reference_backfill_pending')return{kind:'dependency_blocked',message:'This term is still being set up, but what you typed is kept. Message the developer, then try again later.',retryable:false}
  if(code==='55000'&&value.message==='command_room_booking_open')return{kind:'dependency_blocked',message:'This request still has a room booked. Ask Logistics to release the room, and then you can cancel it.',retryable:false}
  let kind: CommandErrorKind = 'unexpected'
  if (value.message === 'command_idempotency_conflict') kind = 'idempotency_conflict'
  else if (value.message === 'command_missing_approver') kind = 'missing_approver'
  else if (value.message === 'command_quota_limit') kind = 'quota_limit'
  else if (['42501','PGRST301','PGRST302'].includes(code)) kind = 'permission_denied'
  else if (code === '40001') kind = 'stale_version'
  else if (['22023','22007','22008','22P02','23503','23514','23502'].includes(code)) kind = 'validation_failed'
  else if (code === '55000') kind = 'dependency_blocked'
  else if (['23505','40P01','55P03'].includes(code)) kind = 'conflict'
  // Timeouts and a full connection pool (many people saving at once) are temporary: retry.
  else if (!code || ['COMMAND_UNAVAILABLE','ECONNRESET','ETIMEDOUT','57014','53300','53400','PGRST000','PGRST001','PGRST002','PGRST003'].includes(code)) kind = 'unavailable'
  if (kind === 'unexpected' || kind === 'unavailable') reportCommandError(kind, code, value.message)
  return { kind, message: messages[kind], retryable: kind === 'unavailable' }
}
