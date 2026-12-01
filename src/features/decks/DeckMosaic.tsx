import { useEffect, useState } from 'react'
import { CardName } from '../../components/CardName'
import { ART_COLS, artTiles } from '../../core/cards/artPalette'
import type { Deck } from '../../core/models'

/** The deck's most-played spells with an Arena id: most copies first, then the costlier card. */
export function signatureCards(deck: Deck, n = 3) {
  return deck.cards
    .filter((c) => c.grpId != null && c.type !== 'land')
    .sort((a, b) => b.count - a.count || (b.manaValue ?? 0) - (a.manaValue ?? 0) || a.name.localeCompare(b.name))
    .slice(0, n)
}

/**
 * The deck page's backdrop: one coarse mosaic per signature card, its tiles
 * averaged from the card's art, so the page carries the deck's own palette and
 * the shape of its art without showing the art. Nothing until the colors load
 * (decks without Arena ids, the demo's made-up cards, keep the color wash).
 */
function useSignatureTiles(deck: Deck) {
  const cards = signatureCards(deck)
  const key = cards.map((c) => c.grpId).join(',')
  const [tiles, setTiles] = useState<{ key: string; sets: (string[] | null)[] }>({ key: '', sets: [] })
  useEffect(() => {
    let live = true
    if (!key) return
    void Promise.all(key.split(',').map((id) => artTiles(Number(id)))).then((sets) => {
      if (live) setTiles({ key, sets })
    })
    return () => {
      live = false
    }
  }, [key])
  return tiles.key === key ? cards.map((c, i) => ({ c, t: tiles.sets[i] })).filter((x): x is { c: (typeof cards)[number]; t: string[] } => !!x.t) : []
}

export function DeckMosaic({ deck }: { deck: Deck }) {
  const ready = useSignatureTiles(deck)
  if (!ready.length) return null
  return (
      <div className={`deck-mosaic deck-mosaic--${ready.length}`} aria-hidden="true">
        {ready.map(({ c, t }) => (
          <div key={c.grpId} className="deck-mosaic__panel" style={{ gridTemplateColumns: `repeat(${ART_COLS}, 1fr)` }}>
            {t.map((col, i) => <i key={i} style={{ background: col }} />)}
          </div>
        ))}
      </div>
  )
}

/** Which cards the backdrop's tones come from (hover a name for the card itself). */
export function DeckArtCredit({ deck }: { deck: Deck }) {
  const ready = useSignatureTiles(deck)
  if (!ready.length) return null
  return (
    <span className="deck-mosaic__credit">
      Background tones from {ready.map(({ c }, i) => (
        <span key={c.grpId}>{i ? (i === ready.length - 1 ? ' and ' : ', ') : ''}<CardName name={c.name} grpId={c.grpId} /></span>
      ))}
    </span>
  )
}
