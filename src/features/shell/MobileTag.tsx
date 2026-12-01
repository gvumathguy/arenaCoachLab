import { useEffect, useId, useRef, useState } from 'react'
import { useIsMobile } from '../../hooks/useIsMobile'

/**
 * Beside the logo on a phone or tablet: a small "Mobile" mark that explains,
 * on a tap, what the phone can't do (read Arena's log), so missing syncs and
 * play by play don't look like bugs.
 */
export function MobileTag() {
  const mobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const id = useId()
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false) }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('pointerdown', away)
    window.addEventListener('keydown', key)
    return () => {
      window.removeEventListener('pointerdown', away)
      window.removeEventListener('keydown', key)
    }
  }, [open])
  if (!mobile) return null
  return (
    <span className="mobile-tag" ref={ref}>
      <button type="button" className="brand__tag brand__tag--mobile" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <svg viewBox="0 0 12 16" width="8" height="11" aria-hidden="true"><rect x="1" y="1" width="10" height="14" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" /><circle cx="6" cy="12.2" r="0.9" fill="currentColor" /></svg>
        Mobile
      </button>
      {open && (
        <span className="mobile-tag__pop" id={id} role="note">
          <strong>You’re on a phone or tablet.</strong> Arena’s log lives on the computer you play on, so syncing, auto-sync, the draft overlay and new play by play happen there. Here you can look through everything already synced.
        </span>
      )}
    </span>
  )
}
