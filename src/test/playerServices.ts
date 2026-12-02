import { FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_MATCHES, FIXTURE_RANKS, FIXTURE_RUNS } from '../core/fixtures'
import { createFakeServices, type AppServices } from '../core/services/appServices'
import { InMemoryDeckRepository, PlayerDeckRepository, SwitchableDeckRepository, type ImportData } from '../core/services/deckRepository'

/**
 * Fake services over the app's own data wiring: the demo data and a player's repository behind
 * the switch, with `data` synced in (so the player's data shows). Clear localStorage after each test.
 */
export function playerServices(data: ImportData): AppServices & { decks: SwitchableDeckRepository } {
  const demo = new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES, { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS, ranks: FIXTURE_RANKS })
  const decks = new SwitchableDeckRepository(demo, new PlayerDeckRepository())
  decks.importData(data)
  return { ...createFakeServices({ stepMs: 0, delayMs: 0 }), decks }
}
