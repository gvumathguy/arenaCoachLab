import type { CardEntry, Deck, SpellKind } from '../../core/models'
import { SPELL_KINDS } from '../../core/models'
import { spellKind } from '../../core/cards/cardInfo'
import { useCards } from '../../core/services/appServices'
import type { CardService } from '../../core/services/cardService'
import { CardName } from '../../components/CardName'
import { COLORLESS, MANA } from '../../core/mana'
import { parseManaCost, type ManaSymbol } from '../../core/cards/manaCost'

/** The fill for one cost symbol: its color, a split for hybrid, gray for generic. */
export function symbolFill(sym: ManaSymbol): string {
  if (sym.kind === 'generic') return COLORLESS
  if (sym.kind === 'split') return `linear-gradient(135deg, ${COLORLESS} 50%, ${MANA[sym.color].fill} 50%)`
  const fills = sym.colors.map((x) => MANA[x].fill)
  return fills.length === 1 ? fills[0] : `linear-gradient(135deg, ${fills[0]} 50%, ${fills[1]} 50%)`
}

const symbolLabel = (sym: ManaSymbol): string =>
  sym.kind === 'generic' ? (/^\d+$/.test(sym.text) ? `${sym.text} generic` : sym.text)
  : sym.kind === 'split' ? `${sym.text} or ${MANA[sym.color].name}`
  : `${sym.colors.map((x) => MANA[x].name).join(' or ')}${sym.phyrexian ? ' (Phyrexian)' : ''}`

/** The card’s mana cost as pips at the right end of its row, as in Arena: {2}{W}{W} is a gray "2" and two white pips. Lands show none. */
export function ManaCost({ cost }: { cost?: string }) {
  const syms = parseManaCost(cost)
  if (!syms.length) return null
  return (
    <span className="mana-cost" role="img" aria-label={`Mana cost: ${syms.map(symbolLabel).join(', ')}`}>
      {syms.map((sym, i) => (
        <span key={i} className={`mana-sym mana-sym--${sym.kind}`} style={{ background: symbolFill(sym) }} aria-hidden="true">
          {sym.kind === 'generic' ? sym.text : sym.kind === 'split' ? <span className="mana-sym__half">{sym.text}</span> : sym.phyrexian ? 'ϕ' : null}
        </span>
      ))}
    </span>
  )
}

/** A card's cost: saved with the card, or from the card list (decks saved before costs were kept). */
const costOf = (c: CardEntry, cards: CardService) => (c.type === 'land' ? undefined : c.manaCost ?? cards.byName(c.name)?.manaCost)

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
                <li key={c.name}><span className="decklist__n num">{c.count}</span><CardName name={c.name} className="decklist__name" /><ManaCost cost={costOf(c, cards)} /></li>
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
              <li key={c.name}><span className="decklist__n num">{c.count}</span><CardName name={c.name} className="decklist__name" /><ManaCost cost={costOf(c, cards)} /></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
