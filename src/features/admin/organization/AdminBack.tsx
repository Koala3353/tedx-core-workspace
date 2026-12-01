import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import './organization.css'

/**
 * The one back control for admin pages ("Admin", "All services", ...). A 44px pill with a chevron,
 * same as the task and announcement back buttons. On phones the app bar already shows a back
 * button to the same place, so this hides there unless `always` is set (use it when the target
 * differs from the app bar's parent, like a service back to All services).
 */
export function AdminBack({ to = '/admin', label = 'Admin', always = false }: { to?: string; label?: string; always?: boolean }) {
  return <Link className={`admin-back${always ? ' admin-back--always' : ''}`} to={to}>
    <ChevronLeft size={20} strokeWidth={2} aria-hidden="true" /><span>{label}</span>
  </Link>
}

/**
 * The top of an admin subpage: back control on the left, page tools (refresh, view switch) on the
 * right. Render it right above the PageHeading.
 */
export function AdminBar({ back, children }: { back?: ReactNode; children?: ReactNode }) {
  return <div className="admin-bar">{back ?? <AdminBack />}{children ? <div className="admin-bar__tools">{children}</div> : null}</div>
}
