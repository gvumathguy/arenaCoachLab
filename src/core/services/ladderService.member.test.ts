import { describe, expect, it } from 'vitest'
import { DAY_MS, NOW_MS } from '../clock'
import type { LadderEntry, LadderMatch, LadderRecord } from '../models'
import { InMemoryLadderService, LadderError, YOU_ID } from './ladderService'

// Only an approved player decides, enters or raises a result (live: the
// Firestore rules' activeLadderPlayer on each of those writes).

const iso = (ms: number) => new Date(ms).toISOString()
const entry = (id: string, status: LadderEntry['status'] = 'active'): LadderEntry => ({ id, name: id, status, joinedAt: iso(NOW_MS - 5 * DAY_MS), deckName: '—', colors: [] })
const pending: LadderMatch = { id: 'p', reporterId: 'rook', opponentId: YOU_ID, winnerId: 'rook', score: '1-0', status: 'pending', reportedAt: iso(NOW_MS - DAY_MS) }
const disputed: LadderMatch = { id: 'd', reporterId: YOU_ID, opponentId: 'rook', winnerId: YOU_ID, score: '1-0', status: 'disputed', reportedAt: iso(NOW_MS - DAY_MS), claimWinnerId: 'rook', claimScore: '1-0' }

function service(me: LadderEntry | null, ownerId = 'rook') {
  const l: LadderRecord = {
    id: 'l', name: 'L', season: 'S', description: '', format: 'Standard', phases: [], bestOf: 1, access: 'approve', scoring: 'elo', maxPlayers: 8,
    startsAt: iso(NOW_MS - 10 * DAY_MS), endsAt: iso(NOW_MS + 10 * DAY_MS), joinBy: null, status: 'active', locked: false, ownerId, ownerName: 'R', mods: [],
    minRank: null, maxPerOpponentWeek: 0, latePenaltyPct: 5, requireLog: false,
    players: [...(me ? [me] : []), entry('rook')], matches: [pending, disputed],
  }
  return new InMemoryLadderService([l], { confirmDelayMs: 0, now: () => NOW_MS })
}

describe('results are for approved players', () => {
  for (const [who, me] of [['waiting for approval', entry(YOU_ID, 'pending')], ['no longer on the ladder', null]] as const) {
    it(`someone ${who} can't confirm, enter or raise a result`, async () => {
      const s = service(me)
      await expect(s.confirm('l', 'p', true)).rejects.toBeInstanceOf(LadderError)
      await expect(s.enterResult('l', 'p', { winnerId: YOU_ID, score: '1-0' })).rejects.toBeInstanceOf(LadderError)
      await expect(s.raiseToMods('l', 'd')).rejects.toBeInstanceOf(LadderError)
      expect(s.get('l')!.matches.map((m) => m.status)).toEqual(['pending', 'disputed'])
      expect(s.get('l')!.matches[1].escalatedBy).toBeUndefined()
    })
  }
  it('an approved player still can', async () => {
    const s = service(entry(YOU_ID))
    await s.confirm('l', 'p', true)
    await s.raiseToMods('l', 'd')
    expect(s.get('l')!.matches[0].status).toBe('confirmed')
    expect(s.get('l')!.matches[1].escalatedBy).toBe(YOU_ID)
  })
  it('the organizer settles a dispute without being a player', async () => {
    const s = service(null, YOU_ID)
    await s.confirm('l', 'd', true)
    expect(s.get('l')!.matches[1].status).toBe('confirmed')
  })
})
