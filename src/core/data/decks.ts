import type { CardEntry, Deck, ManaColor } from '../models'
import { inventNames } from './names'

const c = (name: string, count: number, colors: ManaColor[], type: CardEntry['type']): CardEntry => ({ name, count, colors, type })

const BASIC: Record<ManaColor, string> = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' }

/** A deck from invented names: `creatures` and `spells` 4-ofs (the last fills the remainder), then basics. */
function constructed(id: string, name: string, format: Deck['format'], colors: ManaColor[], seed: number, lands: number): Deck {
  const nonland = 60 - lands
  const names = inventNames(seed, 12)
  const cards: CardEntry[] = []
  let left = nonland
  names.forEach((n, i) => {
    if (left <= 0) return
    const count = Math.min(left, i % 3 === 2 ? 3 : 4)
    cards.push(c(n, count, [colors[i % colors.length]], i < 6 ? 'creature' : 'spell'))
    left -= count
  })
  const perColor = Math.floor(lands / colors.length)
  colors.forEach((col, i) => cards.push(c(BASIC[col], i === colors.length - 1 ? lands - perColor * (colors.length - 1) : perColor, [], 'land')))
  return { id, name, format, colors, cards }
}

function limited(id: string, name: string, colors: ManaColor[], seed: number): Deck {
  const names = inventNames(seed, 23)
  const cards = names.map((n, i) => c(n, 1, [colors[i % colors.length]], i < 15 ? 'creature' : 'spell'))
  colors.forEach((col, i) => cards.push(c(BASIC[col], i === 0 ? 9 : 8, [], 'land')))
  return { id, name, format: 'Limited', colors, cards }
}

/** Brawl: the commander, 61 singletons and 38 basics = 100. */
function brawl(id: string, commander: string, colors: ManaColor[], seed: number): Deck {
  const names = inventNames(seed, 61, new Set([commander]))
  const cards = [c(commander, 1, colors, 'creature'), ...names.map((n, i) => c(n, 1, [colors[i % colors.length]], i < 30 ? 'creature' : 'spell'))]
  const per = Math.floor(38 / colors.length)
  colors.forEach((col, i) => cards.push(c(BASIC[col], i === colors.length - 1 ? 38 - per * (colors.length - 1) : per, [], 'land')))
  return { id, name: commander, format: 'Brawl', colors, cards }
}

export const EXTRA_DECKS: Deck[] = [
  constructed('gilded-bastion', 'Gilded Bastion', 'Standard', ['W'], 101, 22),
  constructed('mindsilt', 'Mindsilt Tempo', 'Historic', ['U', 'B'], 102, 23),
  constructed('thornwake', 'Thornwake Ramp', 'Explorer', ['R', 'G'], 103, 25),
  limited('skyforge', 'Skyforge Draft', ['W', 'U'], 201),
  limited('ashfall', 'Ashfall Sealed', ['B', 'R'], 202),
  brawl('brawl-matron', 'Verdant Matron', ['G', 'W'], 301),
  brawl('brawl-ixa', 'Stormcaller Ixa', ['U', 'R'], 302),
  brawl('brawl-vesk', 'Vesk, Grave Tutor', ['B'], 303),
  brawl('brawl-orin', 'Orin of the Forge', ['R', 'W'], 304),
]
