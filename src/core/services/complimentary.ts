/**
 * Complimentary access (the live app's "Free Users"): everything as if bought, with nothing
 * to buy. `withComplimentary` wraps whichever subscription service is active (the local one,
 * or the RevenueCat one) so the grant lives in one place: every paid entitlement, no prices,
 * trial, Remove ads or checkout (`offersPurchases()` false), unlimited exports, and the plan
 * label "Complimentary". Everything else passes through to the wrapped service.
 */
import type { Entitlement } from '../billing/products'
import type { PlanState, SubscriptionService } from './accountService'
import { Listeners } from './listeners'

/** Whether the signed-in account has complimentary access (backend/freeUsers.ts asks the list). */
export interface ComplimentarySource {
  complimentary(): boolean
  subscribe(fn: () => void): () => void
}

export const COMPLIMENTARY_LABEL = 'Complimentary'
/** Live paywall_page.dart / plan_section.dart, word for word. */
export const COMPLIMENTARY_NOTE = 'Everything is unlocked on your account, with nothing to pay.'

const ALL: readonly Entitlement[] = ['ad_free', 'limited_overlay', 'export_pack', 'coach', 'pro']

export function withComplimentary<S extends SubscriptionService>(inner: S, source: ComplimentarySource): S & { complimentary(): boolean } {
  const listeners = new Listeners()
  inner.subscribe(() => listeners.notify())
  source.subscribe(() => listeners.notify())
  const on = () => source.complimentary()
  // A new snapshot whenever the plan or the list answer changes (usePlan re-renders on the snapshot), stable otherwise.
  let cache: { base: PlanState; on: boolean; state: PlanState } | null = null
  const state = (): PlanState => {
    const base = inner.state()
    const now = on()
    if (cache?.base !== base || cache.on !== now) cache = { base, on: now, state: { ...base } }
    return cache.state
  }
  const overrides: Partial<Record<keyof SubscriptionService, unknown>> = {
    entitlements: () => new Set<Entitlement>(ALL),
    has: () => true,
    offersPurchases: () => false,
    canStartTrial: () => false,
    trialActive: () => false,
    startTrial: () => {},
    useExportCredit: () => true,
    planLabel: () => COMPLIMENTARY_LABEL,
  }
  const always: Partial<Record<keyof SubscriptionService, unknown>> = {
    complimentary: on,
    state,
    subscribe: (fn: () => void) => listeners.subscribe(fn),
  }
  // A Proxy, so methods this wrapper doesn't know (the RevenueCat service has more) still reach the service.
  return new Proxy(inner as S & { complimentary(): boolean }, {
    get(target, prop) {
      if (typeof prop === 'string') {
        if (prop in always) return always[prop as keyof SubscriptionService]
        if (prop in overrides && on()) return overrides[prop as keyof SubscriptionService]
      }
      const v = Reflect.get(target, prop, target)
      return typeof v === 'function' ? v.bind(target) : v
    },
  })
}
