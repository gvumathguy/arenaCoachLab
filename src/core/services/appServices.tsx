import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import { FIXTURE_DECKS, FIXTURE_MATCHES, SYNC_NEW_MATCHES } from '../fixtures'
import { FakeCoachService, type CoachService } from './coachService'
import { InMemoryDeckRepository, type DeckRepository } from './deckRepository'
import { FakeSyncService, type SyncService } from './syncService'

export interface AppServices {
  decks: DeckRepository
  sync: SyncService
  coach: CoachService
}

/** The only place services are built. The Lab has no real backend, so these are all fakes. */
export function createFakeServices(opts: { stepMs?: number; delayMs?: number } = {}): AppServices {
  const decks = new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES)
  return {
    decks,
    sync: new FakeSyncService(decks, SYNC_NEW_MATCHES, { stepMs: opts.stepMs }),
    coach: new FakeCoachService(decks, { delayMs: opts.delayMs }),
  }
}

const ServicesContext = createContext<AppServices | null>(null)

export function ServicesProvider({ services, children }: { services: AppServices; children: ReactNode }) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>
}

export function useServices(): AppServices {
  const s = useContext(ServicesContext)
  if (!s) throw new Error('useServices must be used inside <ServicesProvider>')
  return s
}

/** Re-renders when deck data changes; returns all matches (a new array per change). */
export function useMatches() {
  const { decks } = useServices()
  return useSyncExternalStore(decks.subscribe, decks.allMatches)
}

/** Re-renders on every sync phase change. */
export function useSyncPhase() {
  const { sync } = useServices()
  return useSyncExternalStore(sync.subscribe, () => sync.phase)
}
