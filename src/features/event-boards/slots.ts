import type { HubSlot } from '../../app/hubs/slots'

/** Ready-made Event hub entries. Integrator: hubSlots['event.contestBoard'] = contestBoardSlot, etc. */
export const contestBoardSlot: HubSlot = {
  label: 'Online contest',
  description: 'The contest runs from Feb 28 to Mar 12, so this board has what\'s due, who runs it and the run checklist.',
  href: '/event/online-contest',
}
export const tedifyBoardSlot: HubSlot = {
  label: 'TEDify',
  description: 'TEDify is on Mar 20, so this board has the breakout sessions, what\'s due and the run checklist.',
  href: '/event/tedify',
}
