import type { WorkspaceContext } from '../features/auth/gateway'

export const memberPreviewPath = '/member-preview'
export const isMemberPreviewPath = (path: string) => {
  const lower = path.toLowerCase()
  return lower === memberPreviewPath || lower.startsWith(memberPreviewPath + '/')
}
/** Heads and admins can preview what a regular member sees (sample data for everyone but full admins). */
export function canPreviewAsMember(context: WorkspaceContext) {
  return 'memberId' in context && context.capabilities.some(c => c === 'admin.configure' || c === 'committee.manage')
}
/** Full admins (admin.configure and roles.manage) can view any real member. */
export function isFullAdmin(context: WorkspaceContext) {
  return 'memberId' in context && context.capabilities.includes('admin.configure') && context.capabilities.includes('roles.manage')
}
/**
 * Viewing a real member's data: full admins see anyone; committee heads see the regular members of
 * their own committee only (no PMs, admins or other heads), and never their notifications. The server
 * enforces both and hides any item the head could not open themselves.
 */
export function canViewRealMember(context: WorkspaceContext) {
  return isFullAdmin(context) || ('memberId' in context && context.capabilities.includes('committee.manage'))
}
/** Admins can also look at the committee head's tabs, with sample data. */
export function canPreviewAsHead(context: WorkspaceContext) {
  return 'memberId' in context && context.capabilities.includes('admin.configure')
}

