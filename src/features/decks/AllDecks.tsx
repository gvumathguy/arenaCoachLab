import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { deckAccent } from '../../core/mana'
import type { Deck } from '../../core/models'
import { searchGrouped } from './deckPicker'

const OPEN = { duration: 0.18, ease: [0.23, 1, 0.32, 1] as const }
const CLOSE = { duration: 0.12, ease: 'easeIn' as const }

/**
 * Every deck in one searchable list, grouped by format. Opened by an "All decks"
 * button on desktop, or on phones by a switcher that shows the open deck.
 * Rendered in a portal so page transitions can't offset it.
 */
export function AllDecks({ decks, currentId, onPick, trigger, record, label = 'All decks', title = 'All decks' }: {
  decks: Deck[]
  currentId: string
  onPick: (d: Deck) => void
  trigger: 'button' | 'switcher'
  /** The open deck's record, shown on the phone switcher. */
  record?: string
  /** The button's text (default "All decks"; the Coach says which deck it's on). */
  label?: string
  /** The list's heading. */
  title?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const titleId = useId()
  const current = decks.find((d) => d.id === currentId)
  const groups = searchGrouped(decks, query)

  function close() {
    setOpen(false)
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    setQuery('')
    searchRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  return (
    <>
      {trigger === 'button' ? (
        <button ref={triggerRef} type="button" className="all-decks-btn" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.6" /><path d="m10.5 10.5 3 3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
          {label}
        </button>
      ) : (
        current && (
          <button ref={triggerRef} type="button" className="deck-switcher" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}>
            <span className="deck-tab__dot" style={{ ['--deck-g' as string]: deckAccent(current.colors).gradient }} aria-hidden="true" />
            <span className="deck-switcher__name">{current.name}</span>
            <span className="deck-switcher__meta">{current.format}{record ? ` · ${record}` : ''}</span>
            <svg className="deck-switcher__chev" width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        )
      )}
      {createPortal(
        <AnimatePresence>
          {open && (
            <div className="all-decks">
              <motion.div className="all-decks__scrim" initial={{ opacity: 0 }} animate={{ opacity: 1, transition: OPEN }} exit={{ opacity: 0, transition: CLOSE }} onClick={close} />
              <motion.div
                className="all-decks__panel"
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1, transition: OPEN }}
                exit={{ opacity: 0, scale: 0.98, transition: CLOSE }}
              >
                <div className="all-decks__head">
                  <h2 id={titleId} className="all-decks__title">{title}</h2>
                  <button type="button" className="all-decks__close" aria-label="Close" onClick={close}>
                    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                  </button>
                </div>
                <input
                  ref={searchRef}
                  type="search"
                  className="all-decks__search"
                  aria-label="Search decks"
                  placeholder="Search decks"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <div className="all-decks__list">
                  {groups.length === 0 && <p className="all-decks__empty">No decks match “{query.trim()}”</p>}
                  {groups.map((g) => (
                    <section key={g.format} className="all-decks__group">
                      <h3 className="all-decks__fmt">{g.format}</h3>
                      <ul>
                        {g.decks.map((d) => (
                          <li key={d.id}>
                            <button
                              type="button"
                              className="all-decks__deck"
                              aria-current={d.id === currentId ? 'true' : undefined}
                              onClick={() => {
                                onPick(d)
                                close()
                              }}
                            >
                              <span className="deck-tab__dot" style={{ ['--deck-g' as string]: deckAccent(d.colors).gradient }} aria-hidden="true" />
                              {d.name}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
