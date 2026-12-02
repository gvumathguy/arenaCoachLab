import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_MATCHES, FIXTURE_RUNS } from '../fixtures'
import { realPlayerLog, REAL_CARDS } from '../log/fixtures/realPlayer'
import { gamesOfRun } from '../limited/runs'
import { gamesOfCommander } from '../brawl/commanders'
import { InMemoryDeckRepository, migrate, PlayerDeckRepository, SwitchableDeckRepository } from './deckRepository'
import { InMemoryLogSource } from './logSource'
import { LogSyncService } from './logSyncService'

afterEach(() => localStorage.clear())

const demo = () => new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES, { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS })

describe('the player’s own runs and commanders', () => {
  it('come from the synced games', () => {
    const repo = new PlayerDeckRepository()
    expect(repo.listRuns()).toEqual([])
    expect(repo.listCommanders()).toEqual([])
    repo.importData(realPlayerLog().imported())
    expect(repo.listRuns().map((r) => `${r.kind} ${r.setName} ${r.wins}-${r.losses}`)).toEqual([
      'Premier Draft DSK 7-2', 'Quick Draft FDN 1-3', 'Premier Draft DSK 1-1', 'Traditional Draft DSK 3-0', 'Premier Draft DSK 2-0',
    ])
    const run = repo.listRuns()[0]
    expect(repo.getRun(run.id)).toBe(run)
    expect(repo.getRun('run-1')).toBeUndefined()
    expect(repo.listCommanders().map((c) => c.name)).toEqual(['Atraxa, Grand Unifier', 'Kellan, the Kid'])
    expect(repo.getCommander('cmd-kellan-the-kid')?.deckId).toBe('brawl-kellan')
    expect(repo.getCommander('ixa')).toBeUndefined()
  })

  it('are worked out once per change (the same list until the data changes)', () => {
    const repo = new PlayerDeckRepository()
    repo.importData(realPlayerLog().imported())
    const runs = repo.listRuns()
    const commanders = repo.listCommanders()
    expect(repo.listRuns()).toBe(runs)
    expect(repo.listCommanders()).toBe(commanders)
    // One more Premier Draft win: the open run moves to 3–0.
    repo.importData(realPlayerLog().bo1s('p3b', 'PremierDraft_DSK_20240924', 'W').imported())
    expect(repo.listRuns()).not.toBe(runs)
    expect(repo.listRuns().at(-1)).toMatchObject({ deckId: 'draft-3', wins: 3, losses: 0, active: true })
  })

  it('are there again after a reload, and gone after Delete my data', () => {
    new PlayerDeckRepository().importData(realPlayerLog().imported())
    const again = new PlayerDeckRepository()
    expect(again.listRuns()).toHaveLength(5)
    expect(again.listCommanders()).toHaveLength(2)
    again.reset()
    expect(again.listRuns()).toEqual([])
    expect(again.listCommanders()).toEqual([])
  })

  it('a real Player.log with no Limited or Brawl games makes no runs or commanders', async () => {
    const text = readFileSync(join(__dirname, '../log/fixtures/player_full.log'), 'utf8')
    const repo = new SwitchableDeckRepository(demo(), new PlayerDeckRepository())
    await new LogSyncService(new InMemoryLogSource([{ name: 'Player.log', text }]), REAL_CARDS, repo, { minStepMs: 0 }).sync()
    expect(repo.source()).toBe('player')
    expect(repo.allMatches().length).toBeGreaterThan(0)
    expect(repo.listRuns()).toEqual([])
    expect(repo.listCommanders()).toEqual([])
  })
})

describe('demo data and the player’s data stay apart', () => {
  it('demo shows the demo runs and commanders; the player’s data shows only its own', () => {
    const repo = new SwitchableDeckRepository(demo(), new PlayerDeckRepository())
    expect(repo.source()).toBe('demo')
    expect(repo.listRuns()).toBe(FIXTURE_RUNS)
    expect(repo.listCommanders()).toBe(FIXTURE_COMMANDERS)

    repo.importData(realPlayerLog().imported())
    expect(repo.source()).toBe('player')
    const demoRunIds = new Set(FIXTURE_RUNS.map((r) => r.id))
    const demoDeckIds = new Set(FIXTURE_DECKS.map((d) => d.id))
    expect(repo.listRuns()).toHaveLength(5)
    expect(repo.listRuns().some((r) => demoRunIds.has(r.id) || demoDeckIds.has(r.deckId))).toBe(false)
    expect(repo.listCommanders().some((c) => demoDeckIds.has(c.deckId))).toBe(false)
    expect(repo.getRun('run-1')).toBeUndefined()
    expect(repo.getCommander('ixa')).toBeUndefined()
    // Every run and commander game is one of the player's.
    const own = new Set(repo.allMatches().map((m) => m.id))
    for (const r of repo.listRuns()) expect(gamesOfRun(r, repo.allMatches()).every((g) => own.has(g.id))).toBe(true)
    for (const c of repo.listCommanders()) expect(gamesOfCommander(c, repo.allMatches()).length).toBeGreaterThan(0)

    repo.setSource('demo')
    expect(repo.listRuns()).toBe(FIXTURE_RUNS)
    expect(repo.listCommanders()).toBe(FIXTURE_COMMANDERS)
    expect(repo.getRun('run-1')).toBeDefined()
    expect(repo.getRun(repo.player.listRuns()[0].id)).toBeUndefined()
    // The demo's own Limited games are not regrouped into other runs.
    expect(repo.demo.listRuns()).toHaveLength(FIXTURE_RUNS.length)
  })
})

describe('games saved before Timeless and Other were formats', () => {
  it('are re-filed by their event; other games keep their format', () => {
    const g = (id: string, eventId: string | undefined, format: string) => ({ id, deckId: 'd', playedAt: '2026-11-01T10:00:00Z', won: true, opponentColors: [], turns: 5, eventId, format })
    const saved = { decks: [], ranks: [], matches: [g('1', 'Timeless_Ladder', 'Historic'), g('2', 'Alchemy_Play', 'Historic'), g('3', 'Historic_Ladder', 'Historic'), g('4', 'Ladder', 'Standard'), g('5', undefined, 'Historic'), g('6', 'Play_Brawl', 'Brawl')] }
    expect(migrate(saved as never).matches.map((m) => m.format)).toEqual(['Timeless', 'Other', 'Historic', 'Standard', 'Historic', 'Brawl'])
  })
})
