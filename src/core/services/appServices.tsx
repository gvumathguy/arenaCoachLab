import { createContext, useContext, useSyncExternalStore, type ReactNode } from 'react'
import { BRAIN_ENTRIES, type BrainEntry } from '../brain/entries'
import { FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_LADDERS, FIXTURE_MATCHES, FIXTURE_RANKS, FIXTURE_RUNS, SYNC_NEW_MATCHES } from '../fixtures'
import { FakeCoachService, type CoachService } from './coachService'
import { InMemoryDeckRepository, type DeckRepository } from './deckRepository'
import { InMemoryLadderService, type LadderService } from './ladderService'
import { LocalSettingsStore, type SettingsStore } from './settingsStore'
import { FakeSyncService, type SyncService } from './syncService'

export interface AppServices {
  decks: DeckRepository
  sync: SyncService
  coach: CoachService
  ladders: LadderService
  settings: SettingsStore
  brain: { entries(): BrainEntry[] }
}

/** The only place services are built. The Lab has no real backend, so these are all fakes. */
export function createFakeServices(opts: { stepMs?: number; delayMs?: number } = {}): AppServices {
  const decks = new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES, { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS, ranks: FIXTURE_RANKS })
  return {
    decks,
    sync: new FakeSyncService(decks, SYNC_NEW_MATCHES, { stepMs: opts.stepMs }),
    coach: new FakeCoachService(decks, { delayMs: opts.delayMs }),
    ladders: new InMemoryLadderService(FIXTURE_LADDERS),
    settings: new LocalSettingsStore(),
    brain: { entries: () => BRAIN_ENTRIES },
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

export function useSettings() {
  const { settings } = useServices()
  return useSyncExternalStore(settings.subscribe, settings.get)
}

export function useLadders() {
  const { ladders } = useServices()
  return useSyncExternalStore(ladders.subscribe, ladders.list)
}
