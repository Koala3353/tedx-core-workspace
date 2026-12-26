import { tabSetFor, type NavigationCapability } from '../../app/navigation'
import { isGuest, type WorkspaceContext } from '../auth/gateway'

/**
 * What first login and Start here say to this person.
 * member: does tasks. checker: a role tool (Budget, Publicity, check-ins) but no committee to lead.
 * head: leads a committee. pm: runs the whole workspace. guest: an invited speaker.
 */
export type LearnerRole = 'member' | 'checker' | 'head' | 'pm' | 'guest'

export function learnerRole(context: WorkspaceContext): LearnerRole {
  if (isGuest(context)) return 'guest'
  const held = context.capabilities as NavigationCapability[]
  if (held.includes('admin.configure') || held.includes('roles.manage')) return 'pm'
  if (held.includes('committee.manage')) return 'head'
  return tabSetFor({ audience: 'core', capabilities: held }) === 'head' ? 'checker' : 'member'
}
