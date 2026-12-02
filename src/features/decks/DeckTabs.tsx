import { motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type MouseEvent } from 'react'
import { deckAccent } from '../../core/mana'
import { currentUiScale } from '../../hooks/useUiScale'
import type { Deck } from '../../core/models'

/** Past this many pixels a mouse press is a drag, and the click that ends it is dropped. */
const DRAG_SLOP = 5

/**
 * One tab per deck. The selected indicator slides between tabs in the deck's own color
 * (shared layout = spatial consistency). Arrow keys move and select, as WAI-ARIA tabs do.
 * When the decks don't fit, the strip scrolls by wheel, mouse drag, touch, or the arrow
 * buttons that appear on whichever side has hidden decks.
 */
export function DeckTabs({ decks, selectedId, onSelect }: { decks: Deck[]; selectedId: string; onSelect: (id: string) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const scroller = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; left: number; moved: boolean; id: number } | null>(null)
  const dragged = useRef(false)
  const [edges, setEdges] = useState({ left: false, right: false })
  const reduce = useReducedMotion()

  const measure = useCallback(() => {
    const el = scroller.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    const left = el.scrollLeft > 1
    const right = el.scrollLeft < max - 1
    setEdges((e) => (e.left === left && e.right === right ? e : { left, right }))
  }, [])

  useEffect(() => {
    const el = scroller.current
    if (!el) return
    measure()
    // A vertical wheel scrolls the strip sideways while it has somewhere to go.
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return
      e.preventDefault()
      el.scrollLeft += e.deltaY
    }
    el.addEventListener('scroll', measure, { passive: true })
    el.addEventListener('wheel', onWheel, { passive: false })
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    ro?.observe(el)
    return () => {
      el.removeEventListener('scroll', measure)
      el.removeEventListener('wheel', onWheel)
      ro?.disconnect()
    }
  }, [measure, decks.length])

  // Keep the open deck in view (after a format change, a search pick or a deep link).
  useEffect(() => {
    const i = decks.findIndex((d) => d.id === selectedId)
    refs.current[i]?.scrollIntoView?.({ inline: 'nearest', block: 'nearest' })
  }, [decks, selectedId])

  function scrollBy(dir: -1 | 1) {
    const el = scroller.current
    el?.scrollBy?.({ left: dir * el.clientWidth * 0.8, behavior: reduce ? 'auto' : 'smooth' })
  }

  function onPointerDown(e: PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || e.button !== 0 || !scroller.current) return
    drag.current = { x: e.clientX, left: scroller.current.scrollLeft, moved: false, id: e.pointerId }
  }
  function onPointerMove(e: PointerEvent<HTMLDivElement>) {
    const d = drag.current
    const el = scroller.current
    if (!d || !el) return
    const dx = e.clientX - d.x
    if (!d.moved && Math.abs(dx) > DRAG_SLOP) {
      d.moved = true
      el.setPointerCapture?.(d.id)
      el.classList.add('is-dragging')
    }
    if (d.moved) el.scrollLeft = d.left - dx / currentUiScale()
  }
  function onPointerUp() {
    const d = drag.current
    drag.current = null
    if (!d?.moved) return
    dragged.current = true
    scroller.current?.classList.remove('is-dragging')
  }
  function onClickCapture(e: MouseEvent) {
    if (!dragged.current) return
    dragged.current = false
    e.preventDefault()
    e.stopPropagation()
  }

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
    <div className={`deck-strip ${edges.left ? 'has-left' : ''} ${edges.right ? 'has-right' : ''}`}>
      {edges.left && (
        <button type="button" className="deck-strip__arrow deck-strip__arrow--left" aria-label="Scroll decks left" onClick={() => scrollBy(-1)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      )}
      <div
        ref={scroller}
        className="deck-tabs"
        role="tablist"
        aria-label="Decks"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onClickCapture={onClickCapture}
      >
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
              style={{ ['--deck' as string]: accent.solid, ['--deck-g' as string]: accent.gradient }}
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
      {edges.right && (
        <button type="button" className="deck-strip__arrow deck-strip__arrow--right" aria-label="Scroll decks right" onClick={() => scrollBy(1)}>
          <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      )}
    </div>
  )
}
