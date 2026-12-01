import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { isDoubleFaced, scryfallCardUrl, scryfallImageUrl } from '../core/cards/cardInfo'
import { useCards } from '../core/services/appServices'
import './cardName.css'

/** How long the mouse rests on a name before its card shows (a quick pass over a list shows nothing). */
export const HOVER_DELAY_MS = 250
const PREVIEW = { w: 220, h: 306 }

/**
 * A card name that shows the card: hover (after a short rest), focus or tap
 * opens a popover with Scryfall's image, a flip for double-faced cards and an
 * "Open on Scryfall" link. Names the card list doesn't know (the demo data's
 * made-up cards) stay plain text. Port of the live app's CardNameLink.
 */
export function CardName({ name, className }: { name: string; className?: string }) {
  const cards = useCards()
  const info = cards.byName(name)
  if (!info) return <span className={className}>{name}</span>
  return <KnownCard name={info.name} label={name} className={className} />
}

function KnownCard({ name, label, className }: { name: string; label: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [back, setBack] = useState(false)
  const [failed, setFailed] = useState(false)
  const [pos, setPos] = useState<CSSProperties>({})
  const anchor = useRef<HTMLButtonElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const id = useId()
  const dfc = isDoubleFaced(name)

  const clear = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }
  useEffect(() => clear, [])

  // Place beside the name, flipping to the other side or above when it would leave the screen.
  useLayoutEffect(() => {
    if (!open || !anchor.current) return
    const r = anchor.current.getBoundingClientRect()
    const vw = window.innerWidth
    const vh = window.innerHeight
    const w = PREVIEW.w + 16
    const h = PREVIEW.h + 64
    let left = r.right + 12
    if (left + w > vw) left = Math.max(8, r.left - w - 12)
    if (left < 8) left = Math.max(8, Math.min(vw - w - 8, r.left))
    let top = r.top - 40
    if (vw < 560) top = r.bottom + 8
    top = Math.max(8, Math.min(vh - h - 8, top))
    setPos({ left, top })
  }, [open])

  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setPinned(false)
        anchor.current?.focus()
      }
    }
    const away = (e: PointerEvent) => {
      const t = e.target as Node
      if (anchor.current?.contains(t) || document.getElementById(id)?.contains(t)) return
      setOpen(false)
      setPinned(false)
    }
    window.addEventListener('keydown', key)
    window.addEventListener('pointerdown', away)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('pointerdown', away)
    }
  }, [open, id])

  return (
    <>
      <button
        ref={anchor}
        type="button"
        className={`card-name ${className ?? ''}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-haspopup="dialog"
        onPointerEnter={(e) => {
          if (e.pointerType !== 'mouse') return
          clear()
          timer.current = setTimeout(() => setOpen(true), HOVER_DELAY_MS)
        }}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'mouse') return
          clear()
          if (!pinned) timer.current = setTimeout(() => setOpen(false), 120)
        }}
        onClick={() => {
          clear()
          setPinned((p) => !p || !open)
          setOpen((o) => !(o && pinned))
        }}
      >
        {label}
      </button>
      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              id={id}
              role="dialog"
              aria-label={name}
              className="card-pop"
              style={pos}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98, transition: { duration: 0.1 } }}
              transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
              onPointerEnter={clear}
              onPointerLeave={(e) => {
                if (e.pointerType === 'mouse' && !pinned) setOpen(false)
              }}
            >
              {failed ? (
                <div className="card-pop__missing" style={{ width: PREVIEW.w, height: PREVIEW.h }}>{name}<small>Image unavailable</small></div>
              ) : (
                <img
                  key={back ? 'b' : 'f'}
                  src={scryfallImageUrl(name, back)}
                  alt={back ? `${name} (back face)` : name}
                  width={PREVIEW.w}
                  height={PREVIEW.h}
                  loading="lazy"
                  onError={() => setFailed(true)}
                />
              )}
              <div className="card-pop__row">
                {dfc && (
                  <button type="button" className="card-pop__btn" onClick={() => setBack((b) => !b)}>{back ? 'Front face' : 'Flip'}</button>
                )}
                <a className="card-pop__btn" href={scryfallCardUrl(name)} target="_blank" rel="noreferrer noopener">Open on Scryfall</a>
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}
