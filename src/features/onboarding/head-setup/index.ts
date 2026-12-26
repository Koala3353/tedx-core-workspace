import { openSetup } from '../../setup-wizard/gate'

/*
 * The committee setup checklist, and the way into the heads' part of the setup wizard.
 *
 *  - Gateway: `committeeSetup` in src/features/auth/gateway.ts (createCommitteeSetupApi).
 *  - Today: `<CommitteeSetupCard />` in src/features/today/CommitteeSetupCard.tsx (off since 2026-12-10).
 */
export { SetupChecklist, SetupOverview } from './SetupChecklist'
export { createCommitteeSetupApi, type CommitteeSetupApi, type CommitteeSetup, type MyCommitteeSetup, type SetupItem, type SetupItemKey } from './api'
export { useCommitteeSetup, loadSetup } from './store'

/** "What heads do" in Settings: opens the setup wizard at the heads' try-it step. */
export function replayHeadOnboarding(): void { openSetup('lead') }

/** The separate heads' intro is now a step of the setup wizard. Renders nothing; AppShell can stop mounting it. */
export function HeadSetupOnboarding(): null { return null }
