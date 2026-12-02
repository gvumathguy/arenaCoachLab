import { DAY_MS, NOW_MS } from '../clock'
import type { LadderEntry, LadderMatch, LadderRecord, LadderSettings, ManaColor } from '../models'
import { int, mulberry32, pick } from '../rand'

/** The Lab player's id on every ladder (the acting user). */
export const YOU_ID = 'you'
const YOU_NAME = 'LabPlayer#20481'
const H = 3_600_000
const iso = (ms: number) => new Date(ms).toISOString()

const HANDLES = ['Ashmere', 'Brinewick', 'Coalfen', 'Dunmarrow', 'Emberlyn', 'Fernhollow', 'Galecrest', 'Hearthmoor', 'Ivystone', 'Juniperwell', 'Kestwyn', 'Larkspire', 'Mirebrook', 'Nettlefield', 'Oakhurst', 'Pellmoor', 'Quillfen', 'Rookwater']
const DECKS: { name: string; colors: ManaColor[] }[] = [
  { name: 'Mono-Red Aggro', colors: ['R'] }, { name: 'Blue-Black Control', colors: ['U', 'B'] },
  { name: 'White Weenie', colors: ['W'] }, { name: 'Black-Green Midrange', colors: ['B', 'G'] },
  { name: 'Blue-Red Tempo', colors: ['U', 'R'] }, { name: 'Green Stompy', colors: ['G'] },
]

interface Plan {
  settings: Omit<LadderSettings, 'ownerId' | 'ownerName'> & { ownerId?: string }
  seed: number
  others: number
  /** Confirmed matches, spread from play start to `lastAt`. */
  matches: number
  lastAt: number
  /** One player never plays you (so a result against them is always allowed). */
  quiet?: boolean
}

/** A ladder with made-up players and confirmed matches; ratings come from the matches (never stored). */
function build({ settings, seed, others, matches: count, lastAt, quiet }: Plan): LadderRecord {
  const rand = mulberry32(seed)
  const start = Date.parse(settings.joinBy && Date.parse(settings.joinBy) > Date.parse(settings.startsAt) ? settings.joinBy : settings.startsAt)
  const handles = [...HANDLES].sort(() => rand() - 0.5).slice(0, others)
  const players: LadderEntry[] = [
    { id: YOU_ID, name: YOU_NAME, status: 'active', joinedAt: settings.startsAt, deckName: 'Ember Rush', colors: ['R'], you: true },
    ...handles.map((h, i): LadderEntry => {
      const d = pick(rand, DECKS)
      return { id: `${settings.id}-p${i}`, name: `${h}#${int(rand, 1000, 9999)}`, arenaName: h, status: 'active', joinedAt: settings.startsAt, deckName: d.name, colors: d.colors }
    }),
  ]
  const quietId = quiet ? players[players.length - 1].id : null
  const blocked = (a: string, b: string) => !!quietId && [a, b].includes(quietId) && [a, b].includes(YOU_ID)
  // Each player's hidden strength decides who tends to win.
  const skill = new Map(players.map((p) => [p.id, int(rand, 1350, 1700)]))
  const matches: LadderMatch[] = []
  const step = (lastAt - start) / count
  for (let i = 0; i < count; i++) {
    const a = pick(rand, players)
    let b = a
    while (b === a || blocked(a.id, b.id)) b = pick(rand, players)
    const pA = 1 / (1 + 10 ** ((skill.get(b.id)! - skill.get(a.id)!) / 400))
    const score = settings.bestOf === 3 ? (rand() < 0.5 ? '2-0' : '2-1') : '1-0'
    matches.push({ id: `${settings.id}-m${i}`, reporterId: a.id, opponentId: b.id, winnerId: rand() < pA ? a.id : b.id, score, status: 'confirmed', reportedAt: iso(start + i * step + int(rand, 0, 3) * H) })
  }
  const ownerId = settings.ownerId ?? players[1].id
  const owner = players.find((p) => p.id === ownerId)!
  return { ...settings, ownerId, ownerName: owner.id === YOU_ID ? YOU_NAME : owner.name.split('#')[0], players, matches }
}

const base = (): Pick<LadderSettings, 'description' | 'phases' | 'maxPlayers' | 'joinBy' | 'status' | 'locked' | 'mods' | 'minRank' | 'maxPerOpponentWeek' | 'latePenaltyPct' | 'requireLog'> => ({
  description: '', phases: [], maxPlayers: 32, joinBy: null, status: 'active', locked: false, mods: [], minRank: null,
  maxPerOpponentWeek: 0, latePenaltyPct: 5, requireLog: false,
})

function fridayNight(): LadderRecord {
  const l = build({
    settings: {
      ...base(), id: 'friday', name: 'Friday Night League', season: 'Season 4', description: 'Bo3 Standard on Friday nights. Two matches a week against the same player at most.',
      format: 'Standard', phases: [{ format: 'Pioneer', from: iso(NOW_MS + 7 * DAY_MS) }], bestOf: 3, access: 'open', scoring: 'elo',
      startsAt: iso(NOW_MS - 35 * DAY_MS), joinBy: iso(NOW_MS - 32 * DAY_MS), endsAt: iso(NOW_MS + 21 * DAY_MS), maxPerOpponentWeek: 2,
    },
    seed: 1001, others: 9, matches: 26, lastAt: NOW_MS - 2 * DAY_MS, quiet: true,
  })
  // A latecomer: joined five days after play started (4 days late, 20%).
  l.players[l.players.length - 2].joinedAt = iso(NOW_MS - 27 * DAY_MS)
  const opp = l.players[1]
  const rival = l.players[2]
  l.matches.push(
    // Waiting on you: someone reported a result against you.
    { id: 'friday-pending', reporterId: opp.id, opponentId: YOU_ID, winnerId: opp.id, score: '2-1', status: 'pending', reportedAt: iso(NOW_MS - 3 * H) },
    // You and a rival saw it differently.
    { id: 'friday-disputed', reporterId: YOU_ID, opponentId: rival.id, winnerId: YOU_ID, score: '2-0', status: 'disputed', reportedAt: iso(NOW_MS - 30 * H), claimWinnerId: rival.id, claimScore: '2-1' },
  )
  return l
}

function officeLadder(): LadderRecord {
  const l = build({
    settings: {
      ...base(), id: 'office', name: 'Office Ladder', season: 'Autumn', description: 'Lunch-break Bo1 games. Ask to join and I’ll let you in.',
      format: 'Historic', bestOf: 1, access: 'approve', scoring: 'points', ownerId: YOU_ID, maxPlayers: 12,
      startsAt: iso(NOW_MS - 20 * DAY_MS), endsAt: iso(NOW_MS + 40 * DAY_MS),
    },
    seed: 1002, others: 6, matches: 16, lastAt: NOW_MS - DAY_MS,
  })
  // A join request waiting for you.
  l.players.push({ id: 'office-req', name: 'Vantor#5120', arenaName: 'Vantor', status: 'pending', joinedAt: iso(NOW_MS - 5 * H), deckName: 'Green Stompy', colors: ['G'] })
  return l
}

function summerWager(): LadderRecord {
  return build({
    settings: {
      ...base(), id: 'summer', name: 'Summer Wager Cup', season: 'Summer', description: 'Winner takes 8% of the loser’s ladder points. No money involved.',
      format: 'Pioneer', bestOf: 1, access: 'open', scoring: 'wager', status: 'ended',
      startsAt: iso(NOW_MS - 150 * DAY_MS), endsAt: iso(NOW_MS - 90 * DAY_MS),
    },
    seed: 1003, others: 7, matches: 24, lastAt: NOW_MS - 92 * DAY_MS,
  })
}

/** Demo ladders, dated relative to the Lab's demo "now". */
export const FIXTURE_LADDERS: LadderRecord[] = [fridayNight(), officeLadder(), summerWager()]
