import type { CardEntry, Deck, SpellKind } from '../../core/models'
import { SPELL_KINDS } from '../../core/models'
import { spellKind } from '../../core/cards/cardInfo'
import { useCards } from '../../core/services/appServices'
import type { CardService } from '../../core/services/cardService'
import { CardName } from '../../components/CardName'
import { COLORLESS, MANA, sortColors } from '../../core/mana'

/** The fill for a card's pip: its color, a split for multicolor, gray for colorless. */
export function pipFill(c: CardEntry): string | undefined {
  if (c.type === 'land') return undefined
  const fills = sortColors(c.colors).map((x) => MANA[x].fill)
  if (fills.length === 0) return COLORLESS
  if (fills.length === 1) return fills[0]
  const step = 360 / fills.length
  return `conic-gradient(${fills.map((f, i) => `${f} ${i * step}deg ${(i + 1) * step}deg`).join(', ')})`
}

/** A small dot in the card's own colors (a hollow ring for lands), so the list carries the deck's colors. */
function CardPip({ card }: { card: CardEntry }) {
  const fill = pipFill(card)
  const label = card.type === 'land' ? 'Land' : card.colors.length ? sortColors(card.colors).map((x) => MANA[x].name).join(' and ') : 'Colorless'
  return <span className={`card-pip ${fill ? '' : 'card-pip--land'}`} style={fill ? { background: fill } : undefined} role="img" aria-label={label} title={label} />
}

type Group = 'creature' | SpellKind | 'other' | 'land'

const LABEL: Record<Group, string> = {
  creature: 'Creatures',
  instant: 'Instants',
  sorcery: 'Sorceries',
  enchantment: 'Enchantments',
  artifact: 'Artifacts',
  planeswalker: 'Planeswalkers',
  battle: 'Battles',
  other: 'Other',
  land: 'Lands',
}

/** Display order: creatures, each spell type, anything unclassified, lands. */
export const GROUP_ORDER: Group[] = ['creature', ...SPELL_KINDS, 'other', 'land']

/**
 * A card's group. Noncreature spells use their saved kind, or the card list's
 * type line (decks saved before kinds existed); a spell neither knows is "Other".
 */
export function groupOf(c: CardEntry, cards?: CardService): Group {
  if (c.type === 'creature' || c.type === 'land') return c.type
  return c.kind ?? spellKind(cards?.byName(c.name)?.typeLine) ?? 'other'
}

/** The main deck in type groups (only groups with cards show); the sideboard stays one list. */
export function DeckList({ deck }: { deck: Deck }) {
  const cards = useCards()
  return (
    <div className="decklist">
      {GROUP_ORDER.map((g) => {
        const inGroup = deck.cards.filter((c) => groupOf(c, cards) === g)
        if (inGroup.length === 0) return null
        const count = inGroup.reduce((n, c) => n + c.count, 0)
        return (
          <div key={g} className="decklist__group">
            <h3 className="decklist__h">{LABEL[g]} <span className="num">{count}</span></h3>
            <ul>
              {inGroup.map((c) => (
                <li key={c.name}><span className="decklist__n num">{c.count}</span><CardPip card={c} /><CardName name={c.name} /></li>
              ))}
            </ul>
          </div>
        )
      })}
      {deck.sideboard && deck.sideboard.length > 0 && (
        <div className="decklist__group">
          <h3 className="decklist__h">Sideboard <span className="num">{deck.sideboard.reduce((n, c) => n + c.count, 0)}</span></h3>
          <ul>
            {deck.sideboard.map((c) => (
              <li key={c.name}><span className="decklist__n num">{c.count}</span><CardPip card={c} /><CardName name={c.name} /></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
