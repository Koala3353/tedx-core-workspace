/*
 * Head onboarding and the committee setup checklist.
 *
 * Wiring (owned by other files):
 *  - Gateway: add `committeeSetup?: CommitteeSetupApi` to AuthGateway (src/features/auth/gateway.ts)
 *    and `committeeSetup: lazyApi(() => import('../onboarding/head-setup/api').then(m => m.createCommitteeSetupApi(clientReady)))`.
 *    Components read it through useShellServices().gateway, or take an `api` prop.
 *  - AppShell: `{live && !guest ? <HeadSetupOnboarding /> : null}` right after <SetupWizard />.
 *  - Today: `<CommitteeSetupCard />` from src/features/today/CommitteeSetupCard.tsx.
 */
export { HeadSetupOnboarding, HeadOnboarding, replayHeadOnboarding } from './HeadOnboarding'
export { SetupChecklist, SetupOverview } from './SetupChecklist'
export { createCommitteeSetupApi, type CommitteeSetupApi, type CommitteeSetup, type MyCommitteeSetup, type SetupItem, type SetupItemKey } from './api'
export { useCommitteeSetup, loadSetup } from './store'
