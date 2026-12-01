import { motion } from 'motion/react'
import { useRef, type KeyboardEvent } from 'react'
import { deckAccent } from '../../core/mana'
import type { Deck } from '../../core/models'

/**
 * One tab per deck. The selected indicator slides between tabs in the deck's own color
 * (shared layout = spatial consistency). Arrow keys move and select, as WAI-ARIA tabs do.
 */
export function DeckTabs({ decks, selectedId, onSelect }: { decks: Deck[]; selectedId: string; onSelect: (id: string) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  function onKey(e: KeyboardEvent, index: number) {
    const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    const jump = e.key === 'Home' ? 0 : e.key === 'End' ? decks.length - 1 : null
    if (!delta && jump === null) return
    e.preventDefault()
    const next = jump ?? (index + delta + decks.length) % decks.length
    refs.current[next]?.focus()
    onSelect(decks[next].id)
  }

  return (
    <div className="deck-tabs" role="tablist" aria-label="Decks">
      {decks.map((d, i) => {
        const selected = d.id === selectedId
        const accent = deckAccent(d.colors)
        return (
          <button
            key={d.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="tab"
            id={`tab-${d.id}`}
            aria-selected={selected}
            aria-controls="deck-panel"
            tabIndex={selected ? 0 : -1}
            className={`deck-tab ${selected ? 'is-on' : ''}`}
            style={{ ['--accent' as string]: accent.solid, ['--accent-g' as string]: accent.gradient }}
            onClick={() => onSelect(d.id)}
            onKeyDown={(e) => onKey(e, i)}
          >
            <span className="deck-tab__dot" aria-hidden="true" />
            {d.name}
            {selected && (
              <motion.span
                layoutId="deck-tab-indicator"
                className="deck-tab__indicator"
                transition={{ type: 'spring', duration: 0.35, bounce: 0.12 }}
              />
            )}
          </button>
        )
      })}
    </div>
  )
}
