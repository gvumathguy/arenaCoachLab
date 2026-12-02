import { describe, expect, it } from 'vitest'
import {
  countedMatches, daysLateAt, discordMessage, entered, entriesClose, fallbackRecap, formatAt, isOver, ladderOutcome, ladderPostState,
  ladderResult, ladderStandings, latePenaltyAt, manualStart, matchesThisWeek, matchStatus, newLadderMessage, overLimit, playStarts,
  rankAllows, runningLaddersOf, showRating, takesEntries, takesMatches, validScore, validScores,
  type LadderEntry, type LadderMatch, type LadderSettings,
} from './rules'

const H = 3_600_000
const DAY = 24 * H
const T0 = Date.UTC(2026, 10, 1) // Nov 1 2026, UTC
const iso = (ms: number) => new Date(ms).toISOString()

function ladder(over: Partial<LadderSettings> = {}): LadderSettings {
  return {
    id: 'l1', name: 'Test League', season: 'Season 1', description: '', format: 'Standard', phases: [], bestOf: 1, access: 'open',
    scoring: 'elo', maxPlayers: 32, startsAt: iso(T0), endsAt: iso(T0 + 30 * DAY), joinBy: null, status: 'active', locked: false,
    ownerId: 'a', ownerName: 'Ana', mods: [], minRank: null, maxPerOpponentWeek: 0, latePenaltyPct: 5, requireLog: false,
    ...over,
  }
}
const player = (id: string, over: Partial<LadderEntry> = {}): LadderEntry => ({ id, name: id.toUpperCase(), status: 'active', joinedAt: iso(T0), deckName: '—', colors: [], ...over })
let seq = 0
function match(reporterId: string, opponentId: string, winnerId: string, at: number, over: Partial<LadderMatch> = {}): LadderMatch {
  return { id: `m${++seq}`, reporterId, opponentId, winnerId, score: '1-0', status: 'confirmed', reportedAt: iso(at), ...over }
}
const AB = [player('a'), player('b')]

describe('standings: Elo', () => {
  it('1500 v 1500: the winner gains 16, the loser drops 16 (exact, not rounded)', () => {
    const [w, l] = ladderStandings(ladder(), AB, [match('a', 'b', 'a', T0 + H)])
    expect(w.player.id).toBe('a')
    expect(w.rating).toBe(1516)
    expect(l.rating).toBe(1484)
    expect([w.wins, w.losses, l.wins, l.losses]).toEqual([1, 0, 0, 1])
  })
  it('keeps exact numbers across matches (no rounding between them)', () => {
    const rows = ladderStandings(ladder(), AB, [match('a', 'b', 'a', T0 + H), match('a', 'b', 'a', T0 + 2 * H)])
    const expected2 = 32 * (1 - 1 / (1 + 10 ** ((1484 - 1516) / 400)))
    expect(rows[0].rating).toBeCloseTo(1516 + expected2, 10)
    expect(Number.isInteger(rows[0].rating)).toBe(false)
  })
  it('a late entrant (10%) gains 90% of the Elo delta; the loser still drops the full delta', () => {
    const l = ladder({ joinBy: iso(T0), latePenaltyPct: 5 })
    // Joined 2 days and 1 hour after play starts: 2 days late, 10%.
    const late = player('b', { joinedAt: iso(T0 + 2 * DAY + H) })
    const rows = ladderStandings(l, [player('a'), late], [match('b', 'a', 'b', T0 + 3 * DAY)])
    const b = rows.find((r) => r.player.id === 'b')!
    const a = rows.find((r) => r.player.id === 'a')!
    expect(b.latePct).toBe(10)
    expect(b.daysLate).toBe(2)
    expect(b.rating).toBeCloseTo(1514.4, 10)
    expect(a.rating).toBe(1484)
  })
})

describe('standings: Points and Wager', () => {
  it('Points: 3 for a win, 2.7 for a win 10% late; losses score nothing', () => {
    const l = ladder({ scoring: 'points', joinBy: iso(T0) })
    const late = player('c', { joinedAt: iso(T0 + 2 * DAY + H) })
    const rows = ladderStandings(l, [...AB, late], [match('a', 'b', 'a', T0 + 3 * DAY), match('c', 'b', 'c', T0 + 3 * DAY + H)])
    expect(rows.find((r) => r.player.id === 'a')!.rating).toBe(3)
    expect(rows.find((r) => r.player.id === 'c')!.rating).toBeCloseTo(2.7, 10)
    expect(rows.find((r) => r.player.id === 'b')!.rating).toBe(0)
  })
  it('Wager: everyone starts at 1000; the winner takes 8% of the loser’s points (1080 / 920)', () => {
    const rows = ladderStandings(ladder({ scoring: 'wager' }), AB, [match('a', 'b', 'a', T0 + H)])
    expect(rows.map((r) => r.rating)).toEqual([1080, 920])
  })
  it('Wager: a late entrant starts with fewer points (the late %) and wins the full 8%', () => {
    const l = ladder({ scoring: 'wager', joinBy: iso(T0) })
    const late = player('b', { joinedAt: iso(T0 + 2 * DAY + H) })
    const rows = ladderStandings(l, [player('a'), late], [match('b', 'a', 'b', T0 + 3 * DAY)])
    expect(rows.find((r) => r.player.id === 'b')!.rating).toBe(900 + 80)
    expect(rows.find((r) => r.player.id === 'a')!.rating).toBe(920)
  })
})

describe('late penalty', () => {
  const l = ladder({ joinBy: iso(T0 + DAY), latePenaltyPct: 5 })
  it('24-hour grace from play start, then whole days times the %', () => {
    expect(playStarts(l)).toBe(T0 + DAY)
    expect(latePenaltyAt(l, T0)).toBe(0)
    expect(latePenaltyAt(l, T0 + DAY + 23 * H)).toBe(0)
    expect(latePenaltyAt(l, T0 + 2 * DAY)).toBe(5)
    expect(latePenaltyAt(l, T0 + 3 * DAY - 1)).toBe(5)
    expect(daysLateAt(l, T0 + 4 * DAY + H)).toBe(3)
    expect(latePenaltyAt(l, T0 + 4 * DAY + H)).toBe(15)
  })
  it('caps at 90% in total', () => {
    expect(latePenaltyAt(ladder({ joinBy: iso(T0), latePenaltyPct: 50 }), T0 + 5 * DAY)).toBe(90)
    expect(latePenaltyAt(ladder({ joinBy: iso(T0), latePenaltyPct: 5 }), T0 + 25 * DAY)).toBe(90)
  })
  it('only when an entry deadline (joinBy) is set, and never at 0%', () => {
    expect(latePenaltyAt(ladder({ joinBy: null }), T0 + 10 * DAY)).toBe(0)
    expect(latePenaltyAt(ladder({ joinBy: iso(T0), latePenaltyPct: 0 }), T0 + 10 * DAY)).toBe(0)
  })
  it('clamps an out-of-range % to 0-50', () => {
    expect(latePenaltyAt(ladder({ joinBy: iso(T0), latePenaltyPct: 80 }), T0 + DAY)).toBe(50)
    expect(latePenaltyAt(ladder({ joinBy: iso(T0), latePenaltyPct: -5 }), T0 + 3 * DAY)).toBe(0)
  })
})

describe('which matches count', () => {
  it('confirmed ones, and pending ones from the Arena log; not disputed or hand-reported pending ones', () => {
    const ms = [
      match('a', 'b', 'a', T0 + H),
      match('a', 'b', 'a', T0 + 2 * H, { status: 'pending' }),
      match('a', 'b', 'a', T0 + 3 * H, { status: 'pending', arenaMatchId: 'arena-1' }),
      match('a', 'b', 'a', T0 + 4 * H, { status: 'disputed', arenaMatchId: 'arena-2' }),
    ]
    expect(countedMatches(ladder(), AB, ms).map((m) => m.id)).toEqual([ms[0].id, ms[2].id])
  })
  it('the same Arena match reported by both players counts once', () => {
    const ms = [
      match('a', 'b', 'a', T0 + H, { status: 'pending', arenaMatchId: 'arena-9' }),
      match('b', 'a', 'a', T0 + H + 1000, { status: 'pending', arenaMatchId: 'arena-9' }),
    ]
    const rows = ladderStandings(ladder(), AB, ms)
    expect(rows[0].wins).toBe(1)
    expect(rows[0].rating).toBe(1516)
  })
  it('only between active players (a pending or removed player’s matches don’t count)', () => {
    const rows = ladderStandings(ladder(), [player('a'), player('b', { status: 'pending' })], [match('a', 'b', 'a', T0 + H), match('a', 'z', 'a', T0 + H)])
    expect(rows).toHaveLength(1)
    expect(rows[0].wins).toBe(0)
  })
  it('replays oldest-first by when they were reported', () => {
    const late = match('a', 'b', 'b', T0 + 5 * H)
    const early = match('a', 'b', 'a', T0 + H)
    const one = ladderStandings(ladder({ scoring: 'wager' }), AB, [late, early])
    // a takes 80 first (1080/920), then b takes 8% of 1080 = 86.4.
    expect(one.find((r) => r.player.id === 'a')!.rating).toBeCloseTo(993.6, 10)
  })
})

describe('weekly limit per opponent', () => {
  const l = ladder({ maxPerOpponentWeek: 2 })
  it('a pair’s match past the limit in a rolling 7 days doesn’t count', () => {
    const ms = [match('a', 'b', 'a', T0 + H), match('b', 'a', 'a', T0 + DAY), match('a', 'b', 'b', T0 + 2 * DAY)]
    expect([...overLimit(l, ms)]).toEqual([ms[2].id])
    const rows = ladderStandings(l, AB, ms)
    expect(rows.find((r) => r.player.id === 'a')!.wins).toBe(2)
    expect(rows.find((r) => r.player.id === 'b')!.wins).toBe(0)
  })
  it('counts again once the earlier ones are 7 days old', () => {
    const ms = [match('a', 'b', 'a', T0 + H), match('b', 'a', 'a', T0 + DAY), match('a', 'b', 'b', T0 + 7 * DAY + H)]
    expect(overLimit(l, ms).size).toBe(0)
  })
  it('uses when the match was played (the log time) and skips matches that don’t count', () => {
    const ms = [
      match('a', 'b', 'a', T0 + 10 * DAY, { playedAt: iso(T0 + H) }),
      match('a', 'b', 'a', T0 + 2 * H, { status: 'disputed' }),
      match('a', 'b', 'a', T0 + 3 * H),
      match('a', 'b', 'a', T0 + 4 * H),
    ]
    expect([...overLimit(l, ms)]).toEqual([ms[3].id])
  })
  it('no limit at 0', () => {
    expect(overLimit(ladder(), [match('a', 'b', 'a', T0), match('a', 'b', 'a', T0), match('a', 'b', 'a', T0)]).size).toBe(0)
  })
  it('matchesThisWeek: the pair’s matches in the 7 days before now, disputed ones aside', () => {
    const ms = [match('a', 'b', 'a', T0), match('b', 'a', 'a', T0 + DAY, { status: 'disputed' }), match('a', 'c', 'a', T0 + DAY), match('a', 'b', 'a', T0 + 2 * DAY, { status: 'pending' })]
    expect(matchesThisWeek(ms, 'a', 'b', T0 + 3 * DAY)).toBe(2)
    expect(matchesThisWeek(ms, 'a', 'b', T0 + 7 * DAY + 1)).toBe(1)
  })
  it('matchStatus shows over-limit and edited results', () => {
    const ms = [match('a', 'b', 'a', T0 + H), match('b', 'a', 'a', T0 + DAY), match('a', 'b', 'b', T0 + 2 * DAY)]
    const over = overLimit(l, ms)
    expect(matchStatus(ms[2], over)).toBe('over-limit')
    expect(matchStatus({ ...ms[0], editedBy: 'a' }, over)).toBe('edited')
    expect(matchStatus({ ...ms[0], status: 'pending' }, over)).toBe('pending')
  })
})

describe('order and shared places', () => {
  it('rating, then more wins, then fewer games', () => {
    const l = ladder({ scoring: 'points' })
    const ps = ['a', 'b', 'c', 'd', 'e'].map((id) => player(id))
    // a: 2 wins (6). b: 2 wins, 1 loss (6). c: 1 win (3). d, e: 0.
    const ms = [match('a', 'd', 'a', T0 + 1), match('a', 'e', 'a', T0 + 2), match('b', 'd', 'b', T0 + 3), match('b', 'e', 'b', T0 + 4), match('b', 'c', 'c', T0 + 5)]
    const rows = ladderStandings(l, ps, ms)
    expect(rows.map((r) => r.player.id)).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
  it('equal rating, wins and games share a place; the next place skips', () => {
    const l = ladder({ scoring: 'points' })
    const ps = ['a', 'b', 'c', 'd'].map((id) => player(id))
    const ms = [match('a', 'c', 'a', T0 + 1), match('b', 'd', 'b', T0 + 2)]
    const r = ladderResult(l, ps, ms, T0 + DAY)
    expect(r.places.map((p) => [p.id, p.place])).toEqual([['a', 1], ['b', 1], ['c', 3], ['d', 3]])
    expect(r.winners.map((p) => p.id)).toEqual(['a', 'b'])
    expect(r.winnerLine).toBe('A and B tied · 1–0 · 3 pts')
  })
  it('Elo places compare ratings as shown (rounded)', () => {
    const r = ladderResult(ladder(), AB, [], T0)
    expect(r.places.map((p) => p.place)).toEqual([1, 1])
    expect(r.winners).toEqual([])
    expect(r.winnerLine).toBe('No winner (no games played)')
  })
  it('one winner: "Name · W–L · rating"', () => {
    const r = ladderResult(ladder(), AB, [match('a', 'b', 'a', T0 + H)], T0 + DAY)
    expect(r.winnerLine).toBe('A · 1–0 · 1516 Elo')
    expect(r.over).toBe(false)
    expect(ladderResult(ladder({ status: 'ended' }), AB, [], T0).over).toBe(true)
  })
})

describe('season helpers', () => {
  it('playStarts: the entry deadline when it is after the start', () => {
    expect(playStarts(ladder())).toBe(T0)
    expect(playStarts(ladder({ joinBy: iso(T0 - DAY) }))).toBe(T0)
    expect(playStarts(ladder({ joinBy: iso(T0 + DAY) }))).toBe(T0 + DAY)
  })
  it('manualStart: entries close at (or after) the season end', () => {
    expect(manualStart(ladder({ joinBy: iso(T0 + 30 * DAY) }))).toBe(true)
    expect(manualStart(ladder({ joinBy: iso(T0 + DAY) }))).toBe(false)
    expect(manualStart(ladder())).toBe(false)
  })
  it('isOver: ended, or past the end date', () => {
    expect(isOver(ladder(), T0 + DAY)).toBe(false)
    expect(isOver(ladder(), T0 + 30 * DAY)).toBe(true)
    expect(isOver(ladder({ status: 'ended' }), T0)).toBe(true)
  })
  it('takesMatches: active, in season, after play starts', () => {
    expect(takesMatches(ladder(), T0)).toBe(true)
    expect(takesMatches(ladder(), T0 - 1)).toBe(false)
    expect(takesMatches(ladder({ status: 'paused' }), T0 + H)).toBe(false)
    expect(takesMatches(ladder({ joinBy: iso(T0 + DAY) }), T0 + H)).toBe(false)
    expect(takesMatches(ladder(), T0 + 30 * DAY)).toBe(false)
  })
  it('takesEntries: not locked, not over; an approve-entry ladder closes at joinBy, an open one stays open', () => {
    expect(takesEntries(ladder(), T0 + DAY)).toBe(true)
    expect(takesEntries(ladder({ locked: true }), T0)).toBe(false)
    expect(takesEntries(ladder({ status: 'ended' }), T0)).toBe(false)
    expect(entriesClose(ladder({ access: 'open', joinBy: iso(T0) }))).toBeNull()
    expect(takesEntries(ladder({ access: 'open', joinBy: iso(T0) }), T0 + DAY)).toBe(true)
    expect(takesEntries(ladder({ access: 'approve', joinBy: iso(T0) }), T0 + DAY)).toBe(false)
    expect(takesEntries(ladder({ access: 'approve', joinBy: iso(T0 + 2 * DAY) }), T0 + DAY)).toBe(true)
  })
  it('formatAt: each phase’s format from its start', () => {
    const l = ladder({ phases: [{ format: 'Pioneer', from: iso(T0 + 10 * DAY) }, { format: 'Historic', from: iso(T0 + 20 * DAY) }] })
    expect(formatAt(l, T0)).toBe('Standard')
    expect(formatAt(l, T0 + 10 * DAY)).toBe('Pioneer')
    expect(formatAt(l, T0 + 25 * DAY)).toBe('Historic')
  })
  it('rankAllows: anyone without a minimum; otherwise the rank or higher (unknown rank fails)', () => {
    expect(rankAllows(ladder(), null)).toBe(true)
    const gold = ladder({ minRank: 'Gold' })
    expect(rankAllows(gold, 'Gold')).toBe(true)
    expect(rankAllows(gold, 'Mythic')).toBe(true)
    expect(rankAllows(gold, 'Silver')).toBe(false)
    expect(rankAllows(gold, null)).toBe(false)
  })
  it('runningLaddersOf: ladders someone created that are not over', () => {
    const ls = [ladder({ id: '1', ownerId: 'a' }), ladder({ id: '2', ownerId: 'a', status: 'ended' }), ladder({ id: '3', ownerId: 'b' }), ladder({ id: '4', ownerId: 'a', startsAt: iso(T0 + 5 * DAY) })]
    expect(runningLaddersOf(ls, 'a', T0 + DAY)).toBe(2)
  })
})

describe('entered results: agreeing entries confirm, different ones dispute', () => {
  const m = match('a', 'b', 'a', T0, { status: 'pending' })
  it('the opponent agreeing confirms it', () => {
    const next = entered(m, 'b', 'a', '1-0')
    expect(next.status).toBe('confirmed')
    expect([next.claimWinnerId, next.claimScore]).toEqual(['a', '1-0'])
    expect([next.winnerId, next.score]).toEqual(['a', '1-0'])
  })
  it('the opponent entering a different result disputes it; the reporter then agreeing confirms it', () => {
    const disputed = entered(m, 'b', 'b', '1-0')
    expect(disputed.status).toBe('disputed')
    expect(disputed.winnerId).toBe('a')
    const fixed = entered(disputed, 'a', 'b', '1-0')
    expect(fixed.status).toBe('confirmed')
    expect(fixed.winnerId).toBe('b')
  })
  it('the reporter changing theirs with no claim from the opponent stays disputed', () => {
    expect(entered(m, 'a', 'b', '1-0').status).toBe('disputed')
  })
})

describe('scores per best-of', () => {
  it('Bo1 takes only 1-0; Bo3 only 2-0 and 2-1', () => {
    expect(validScores(1)).toEqual(['1-0'])
    expect(validScores(3)).toEqual(['2-0', '2-1'])
    expect(validScore(1, '1-0')).toBe(true)
    expect(validScore(1, '2-0')).toBe(false)
    expect(validScore(3, '2-0')).toBe(true)
    expect(validScore(3, '2-1')).toBe(true)
    expect(validScore(3, '1-0')).toBe(false)
    expect(validScore(3, '1-2')).toBe(false)
  })
})

describe('showRating', () => {
  it('Elo rounded; Wager rounded with pts; Points whole or to one decimal', () => {
    expect(showRating('elo', 1514.4)).toBe('1514')
    expect(showRating('wager', 993.6)).toBe('994 pts')
    expect(showRating('points', 6)).toBe('6 pts')
    expect(showRating('points', 2.7)).toBe('2.7 pts')
    expect(showRating('points', 5.7 + 2.7)).toBe('8.4 pts')
  })
})

describe('Discord messages', () => {
  const l = ladder({ id: 'xyz', bestOf: 3, ownerName: 'Ana' })
  const ps = [player('a', { name: 'Ana' }), player('b', { name: 'Ben' }), player('c', { name: 'Cy' })]
  const ms = [match('a', 'b', 'a', T0 + 1, { score: '2-0' }), match('a', 'c', 'a', T0 + 2), match('a', 'b', 'a', T0 + 3), match('c', 'b', 'b', T0 + 4)]
  const link = 'https://lab.example/#/app/ladders/xyz'
  it('ladderOutcome: standings, counted matches, best streak and the biggest upset', () => {
    const o = ladderOutcome(l, ps, ms)
    expect(o.played).toBe(4)
    expect(o.standings[0]).toMatchObject({ player: { id: 'a' }, wins: 3, bestStreak: 3 })
    // Ben (about 1470 before) beat Cy (about 1485): the lower-rated player won.
    expect(o.upset).toMatchObject({ winner: 'Ben', loser: 'Cy' })
  })
  it('results message: the champion, the standings and the season’s details', () => {
    const o = ladderOutcome(l, ps, ms)
    const msg = discordMessage(l, o, 'Recap text.', link) as { content: string; embeds: { title: string; url: string; fields: { name: string; value: string }[] }[]; allowed_mentions: unknown }
    expect(msg.content).toBe('**Test League** is over. Congratulations to **Ana**!')
    expect(msg.allowed_mentions).toEqual({ parse: [] })
    expect(msg.embeds[0].title).toBe('Test League: final results')
    expect(msg.embeds[0].url).toBe(link)
    expect(msg.embeds[0].fields[0]).toEqual({ name: 'Final standings', value: expect.stringMatching(/^\*\*1\.\*\* Ana: \d+ \(3-0\)/) })
    expect(msg.embeds[0].fields.find((f) => f.name === 'Format')!.value).toBe('Standard · Best of 3')
  })
  it('fallback recap names the winner, and says when no match counted', () => {
    expect(fallbackRecap(l, ladderOutcome(l, ps, ms))).toMatch(/^Test League has finished its Standard season \(best of 3, Elo scoring\), and Ana takes the top spot/)
    expect(fallbackRecap(l, ladderOutcome(l, ps, []))).toMatch(/No matches counted/)
  })
  it('new-ladder post: open, entry closed, closed', () => {
    const open = newLadderMessage(l, link, 'open') as { content: string; embeds: { fields: { name: string; value: string }[] }[] }
    expect(open.content).toBe(`New ladder: **Test League** by Ana. Join here: ${link}`)
    expect(open.embeds[0].fields.find((f) => f.name === 'Entry')!.value).toBe('Open: anyone can join')
    expect(ladderPostState(l, T0 + DAY)).toBe('open')
    expect(ladderPostState(ladder({ locked: true }), T0)).toBe('entry-closed')
    expect(ladderPostState(ladder({ access: 'approve', joinBy: iso(T0) }), T0 + 1)).toBe('entry-closed')
    expect(ladderPostState(ladder({ status: 'ended' }), T0)).toBe('closed')
    const closed = newLadderMessage(l, link, 'closed') as { content: string }
    expect(closed.content).toBe(`Closed: **Test League** by Ana. This ladder's season is over. See the standings: ${link}`)
  })
})
