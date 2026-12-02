import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { isDoubleFaced, scryfallArenaImageUrl, scryfallCardUrl, scryfallImageUrl } from '../core/cards/cardInfo'
import { useCards } from '../core/services/appServices'
import { unscaleBox } from '../core/settings/uiScale'
import { currentUiScale } from '../hooks/useUiScale'
import './cardName.css'

/** How long the mouse rests on a name before its card shows (a quick pass over a list shows nothing). */
export const HOVER_DELAY_MS = 250
const PREVIEW = { w: 300, h: 418 }
/** The popover's padding and button row around the image. */
const CHROME = { w: 16, h: 64 }

type Box = { left: number; right: number; top: number; bottom: number }

/**
 * Where the preview goes: to the left of the panel that holds the name (the
 * decklist), vertically centered on the name, kept on screen. No room on the
 * left: to the right of the panel, then beside the name. Phones: under the name.
 */
export function placePreview(name: Box, panel: Box, vw: number, vh: number, size = PREVIEW): { left: number; top: number } {
  const w = size.w + CHROME.w
  const h = size.h + CHROME.h
  const gap = 16
  if (vw < 560) return { left: Math.max(8, Math.min(vw - w - 8, name.left)), top: Math.max(8, Math.min(vh - h - 8, name.bottom + 8)) }
  let left = panel.left - w - gap
  if (left < 8) left = panel.right + gap
  if (left + w > vw - 8) left = name.left - w - gap
  if (left < 8) left = Math.max(8, Math.min(vw - w - 8, name.right + gap))
  const mid = (name.top + name.bottom) / 2
  const top = Math.max(8, Math.min(vh - h - 8, mid - h / 2))
  return { left: Math.round(left), top: Math.round(top) }
}

/**
 * A card name that shows the card: hover (after a short rest), focus or tap
 * opens a popover with Scryfall's image, a flip for double-faced cards and an
 * "Open on Scryfall" link. Names the card list doesn't know (the demo data's
 * made-up cards) stay plain text. Port of the live app's CardNameLink.
 */
export function CardName({ name, grpId, className }: { name: string; grpId?: number; className?: string }) {
  const cards = useCards()
  const info = (grpId != null ? cards.byId(grpId) : undefined) ?? cards.byName(name)
  if (!info) return <span className={className}>{name}</span>
  return <KnownCard name={info.name} label={name} grpId={grpId} className={className} />
}

function KnownCard({ name, label, grpId, className }: { name: string; label: string; grpId?: number; className?: string }) {
  const [open, setOpen] = useState(false)
  const [pinned, setPinned] = useState(false)
  const [back, setBack] = useState(false)
  const [failed, setFailed] = useState(false)
  // By Arena id first; if Scryfall lacks that id, by name; then "Image unavailable".
  const [byName, setByName] = useState(grpId == null)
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

  // To the left of the decklist, centered on the name (see placePreview).
  useLayoutEffect(() => {
    if (!open || !anchor.current) return
    // Everything in the page's own px: boxes and the window are in screen px when Display size zooms the page.
    const scale = currentUiScale()
    const r = unscaleBox(anchor.current.getBoundingClientRect(), scale)
    const panel = unscaleBox((anchor.current.closest('.panel-card, .decklist') ?? anchor.current).getBoundingClientRect(), scale)
    setPos(placePreview(r, panel, window.innerWidth / scale, window.innerHeight / scale))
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
                  src={!byName && grpId != null ? scryfallArenaImageUrl(grpId, back) : scryfallImageUrl(name, back)}
                  alt={back ? `${name} (back face)` : name}
                  width={PREVIEW.w}
                  height={PREVIEW.h}
                  loading="lazy"
                  onError={() => (byName ? setFailed(true) : setByName(true))}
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
