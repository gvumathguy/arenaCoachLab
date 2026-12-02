import type { Ladder, LegacyLadderMatch, LadderPlayer, ManaColor } from '../models'
import { int, mulberry32, pick } from '../rand'

const HANDLES = ['Ashmere', 'Brinewick', 'Coalfen', 'Dunmarrow', 'Emberlyn', 'Fernhollow', 'Galecrest', 'Hearthmoor', 'Ivystone', 'Juniperwell', 'Kestwyn', 'Larkspire', 'Mirebrook', 'Nettlefield', 'Oakhurst', 'Pellmoor', 'Quillfen', 'Rookwater']
const DECKS: { name: string; colors: ManaColor[] }[] = [
  { name: 'Mono-Red Aggro', colors: ['R'] }, { name: 'Blue-Black Control', colors: ['U', 'B'] },
  { name: 'White Weenie', colors: ['W'] }, { name: 'Black-Green Midrange', colors: ['B', 'G'] },
  { name: 'Blue-Red Tempo', colors: ['U', 'R'] }, { name: 'Green Stompy', colors: ['G'] },
]

export function makeLadder(id: string, name: string, season: string, seed: number, startIso: string): Ladder {
  const rand = mulberry32(seed)
  const handles = [...HANDLES].sort(() => rand() - 0.5).slice(0, 9)
  const base: Omit<LadderPlayer, 'wins' | 'losses'>[] = [
    { id: `${id}-you`, name: 'LabPlayer#20481', rating: 1500, deckName: 'Ember Rush', colors: ['R'], you: true },
    ...handles.map((h, i) => {
      const d = pick(rand, DECKS)
      return { id: `${id}-p${i}`, name: `${h}#${int(rand, 1000, 9999)}`, rating: int(rand, 1350, 1700), deckName: d.name, colors: d.colors }
    }),
  ]
  const matches: LegacyLadderMatch[] = []
  const start = Date.parse(startIso)
  for (let i = 0; i < 30; i++) {
    const a = base[Math.floor(rand() * base.length)]
    let b = a
    while (b === a) b = base[Math.floor(rand() * base.length)]
    const pA = 1 / (1 + 10 ** ((b.rating - a.rating) / 400))
    matches.push({ id: `${id}-m${i}`, a: a.id, b: b.id, winner: rand() < pA ? a.id : b.id, playedAt: new Date(start + i * 18 * 3_600_000).toISOString() })
  }
  const players: LadderPlayer[] = base.map((p) => {
    const wins = matches.filter((m) => m.winner === p.id).length
    const losses = matches.filter((m) => (m.a === p.id || m.b === p.id) && m.winner !== p.id).length
    return { ...p, wins, losses, rating: p.rating + (wins - losses) * 12 }
  })
  return { id, name, season, players, matches }
}
