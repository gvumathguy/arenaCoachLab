import type { Deck, LimitedRun, ManaColor } from '../models'
import { inventNames } from './names'
import { mulberry32 } from '../rand'

// Invented set names.
const SETS = ['Shards of Ember', 'Tidewrack Isles', 'Hollowmere', 'Gearfall Expanse']

type DemoKind = 'Premier Draft' | 'Quick Draft' | 'Sealed'

const GEMS: Record<DemoKind, number[]> = {
  'Premier Draft': [50, 100, 250, 1000, 1400, 1600, 1800, 2200],
  'Quick Draft': [50, 100, 200, 300, 450, 650, 850, 950],
  Sealed: [200, 400, 600, 1200, 1400, 1600, 2000, 2200],
}

/** Win/loss order for a run: ends on the 7th win or the 3rd loss unless `active`. */
export function runResults(wins: number, losses: number, active: boolean, seed: number): boolean[] {
  const rand = mulberry32(seed)
  const seq: boolean[] = []
  let w = 0, l = 0
  // The game that ends a finished run is its last: a win at 7 wins, else a loss at 3 losses.
  const endsOnWin = !active && wins === 7
  const headW = endsOnWin ? wins - 1 : wins
  const headL = !active && !endsOnWin ? losses - 1 : losses
  while (w < headW || l < headL) {
    const winNext = l >= headL || (w < headW && rand() < headW / (headW + headL))
    winNext ? w++ : l++
    seq.push(winNext)
  }
  if (!active) seq.push(endsOnWin)
  return seq
}

function picks(colors: ManaColor[], seed: number): LimitedRun['picks'] {
  const names = inventNames(seed, 42)
  return names.map((card, i) => ({
    pack: (Math.floor(i / 14) + 1) as 1 | 2 | 3,
    pick: (i % 14) + 1,
    card,
    colors: i % 5 === 4 ? [] : [colors[i % colors.length]],
  }))
}

interface RunSpec { id: string; kind: DemoKind; set: number; wins: number; losses: number; active: boolean; deck: Deck; startedAt: string }

export function makeRun(s: RunSpec, seed: number): LimitedRun {
  return {
    id: s.id,
    setName: SETS[s.set],
    kind: s.kind,
    startedAt: s.startedAt,
    wins: s.wins,
    losses: s.losses,
    gems: s.active ? 0 : GEMS[s.kind][s.wins],
    active: s.active,
    deckId: s.deck.id,
    picks: picks(s.deck.colors.length ? s.deck.colors : ['W'], seed),
  }
}
