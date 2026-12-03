import type { AdminService } from './adminService'
import type { Unwatch } from './ticketService'

const WATCHES = ['watchBroadcast', 'watchIssues', 'watchOnline'] as const
const CALLS = [
  'load', 'sendBroadcast', 'clearBroadcast', 'forceSignOut', 'countHealth', 'crashPage', 'flaggedPage', 'ticketsInRange', 'accessAttempts', 'userBriefs',
  'crashIssues', 'saveCrashIssues', 'errorMonitoring', 'saveErrorMonitoring', 'ladderWebhooks', 'saveLadderWebhooks', 'playerSummaries', 'overlayDrafts',
  'blockedList', 'setBlocked', 'findPlayer', 'listAccounts', 'compPlans', 'compAccounts', 'setCompPlan',
] as const satisfies readonly (keyof AdminService)[]

/**
 * An admin service that arrives later (the backend's Firebase code is fetched on first use):
 * calls wait for it; watches start when it arrives, unless stopped before. A backend that fails
 * to start fails the calls, and watchOnline's error callback hears it.
 */
export function deferredAdmin(ready: Promise<AdminService>): AdminService {
  const out: Record<string, unknown> = {}
  for (const name of CALLS) out[name] = async (...args: unknown[]) => ((await ready)[name] as (...a: unknown[]) => unknown)(...args)
  for (const name of WATCHES) {
    out[name] = (...args: unknown[]): Unwatch => {
      let off: Unwatch | undefined
      let stopped = false
      void ready.then((s) => { if (!stopped) off = (s[name] as (...a: unknown[]) => Unwatch)(...args) }, (e: unknown) => {
        const onError = name === 'watchOnline' ? args[1] : undefined
        if (typeof onError === 'function') onError(e instanceof Error ? e : new Error(String(e)))
      })
      return () => { stopped = true; off?.() }
    }
  }
  return out as unknown as AdminService
}
