import type { CardEntry, Deck, ManaColor, SpellKind } from '../../core/models'
import { SPELL_KINDS } from '../../core/models'
import { spellKind } from '../../core/cards/cardInfo'
import { useCards } from '../../core/services/appServices'
import type { CardService } from '../../core/services/cardService'
import { CardName } from '../../components/CardName'
import { MANA } from '../../core/mana'
import { parseManaCost, type ManaSymbol } from '../../core/cards/manaCost'

/** Pip colors: a cool mid-gray for generic mana and a brighter white, so the two never read alike. */
export const PIP_GENERIC = '#9EA3AB'
export const PIP_WHITE = '#FFF9E3'
const pipColor = (c: ManaColor) => (c === 'W' ? PIP_WHITE : MANA[c].fill)

const symbolLabel = (sym: ManaSymbol): string =>
  sym.kind === 'generic' ? (/^\d+$/.test(sym.text) ? `${sym.text} generic` : sym.text)
  : sym.kind === 'split' ? `${sym.text} or ${MANA[sym.color].name}`
  : `${sym.colors.map((x) => MANA[x].name).join(' or ')}${sym.phyrexian ? ' (Phyrexian)' : ''}`

/** One cost symbol as a 16-unit SVG: exact centering for its number, halves for hybrid and {2/W}. */
function Symbol({ sym }: { sym: ManaSymbol }) {
  const halves = sym.kind === 'split' ? [PIP_GENERIC, pipColor(sym.color)] : sym.kind === 'colored' && sym.colors.length > 1 ? sym.colors.map(pipColor) : null
  const fill = sym.kind === 'generic' ? PIP_GENERIC : sym.kind === 'colored' ? pipColor(sym.colors[0]) : PIP_GENERIC
  const text = sym.kind === 'generic' ? sym.text : sym.kind === 'split' ? sym.text : sym.phyrexian ? 'ϕ' : ''
  const small = text.length > 1
  return (
    <svg className={`mana-sym mana-sym--${sym.kind}`} viewBox="0 0 16 16" aria-hidden="true" data-fill={fill}>
      {halves ? (
        <>
          <path d="M8 0.5 A7.5 7.5 0 0 0 2.7 13.3 L13.3 2.7 A7.5 7.5 0 0 0 8 0.5 Z" fill={halves[0]} />
          <path d="M13.3 2.7 L2.7 13.3 A7.5 7.5 0 0 0 13.3 2.7 Z" fill={halves[1]} />
        </>
      ) : (
        <circle cx="8" cy="8" r="7.5" fill={fill} />
      )}
      <circle cx="8" cy="8" r="7.5" fill="none" stroke="rgb(0 0 0 / 0.35)" strokeWidth="1" />
      {text && (
        <text x={sym.kind === 'split' ? 5.6 : 8} y={sym.kind === 'split' ? 6.2 : 8} textAnchor="middle" dominantBaseline="central" fontSize={sym.kind === 'split' ? 6.5 : small ? 8 : 10.5}>{text}</text>
      )}
    </svg>
  )
}

/** The card’s mana cost as pips at the right end of its row, as in Arena: {2}{W}{W} is a gray "2" and two white pips. Lands show none. */
export function ManaCost({ cost }: { cost?: string }) {
  const syms = parseManaCost(cost)
  if (!syms.length) return null
  return (
    <span className="mana-cost" role="img" aria-label={`Mana cost: ${syms.map(symbolLabel).join(', ')}`}>
      {syms.map((sym, i) => <Symbol key={i} sym={sym} />)}
    </span>
  )
}

/** A card's cost: saved with the card, or from the card list (decks saved before costs were kept). */
const costOf = (c: CardEntry, cards: CardService) =>
  c.type === 'land' ? undefined : c.manaCost ?? (c.grpId != null ? cards.byId(c.grpId)?.manaCost : undefined) ?? cards.byName(c.name)?.manaCost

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
      {deck.cards.some((c) => c.commander) && (
        <div className="decklist__group">
          <h3 className="decklist__h">Commander</h3>
          <ul>
            {deck.cards.filter((c) => c.commander).map((c) => (
              <li key={c.name}><span className="decklist__n num">{c.count}</span><CardName name={c.name} grpId={c.grpId} className="decklist__name" /><ManaCost cost={costOf(c, cards)} /></li>
            ))}
          </ul>
        </div>
      )}
      {GROUP_ORDER.map((g) => {
        const inGroup = deck.cards.filter((c) => !c.commander && groupOf(c, cards) === g)
        if (inGroup.length === 0) return null
        const count = inGroup.reduce((n, c) => n + c.count, 0)
        return (
          <div key={g} className="decklist__group">
            <h3 className="decklist__h">{LABEL[g]} <span className="num">{count}</span></h3>
            <ul>
              {inGroup.map((c) => (
                <li key={c.name}><span className="decklist__n num">{c.count}</span><CardName name={c.name} grpId={c.grpId} className="decklist__name" /><ManaCost cost={costOf(c, cards)} /></li>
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
              <li key={c.name}><span className="decklist__n num">{c.count}</span><CardName name={c.name} grpId={c.grpId} className="decklist__name" /><ManaCost cost={costOf(c, cards)} /></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
