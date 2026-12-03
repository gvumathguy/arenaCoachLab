import { useEffect, useState } from 'react'
import type { Flag } from '../core/analysis/highlight'

export type { Flag }

/**
 * Stat highlights, option A "Tint and chip" (mockups/stat-highlights/SPEC.md): a flagged tile gets
 * a whisper of colour in its surface and edge (`flagClass` on the tile root), a labelled chip and
 * its number (`.hl-num`) in the same colour. Brass for standout, --warn for needs work. The chip's
 * word is the signal; colour never stands alone. Styles: src/styles/highlight.css.
 */
export const flagClass = (f: Flag) => (f === 'standout' ? 'hl-tile is-standout' : f === 'weak' ? 'hl-tile is-weak' : '')

const SPARK = 'M12 3.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z'
const DOWN = 'M3 7l6.5 6.5 4-4L21 17M21 11v6h-6'

/**
 * The chip settles in once, when a page first shows its flags; a filter change re-renders it still.
 * Which page last showed chips, and when (a per-path clock, read in render and written in an effect).
 */
const shown = { page: '', at: 0 }
const ENTRANCE_MS = 900
const pageKey = () => (typeof window === 'undefined' ? '' : `${window.location.pathname}${window.location.hash.split('?')[0]}`)
const now = () => (typeof performance === 'undefined' ? Date.now() : performance.now())

function useEntrance(): boolean {
  const [enter] = useState(() => shown.page !== pageKey() || now() - shown.at < ENTRANCE_MS)
  useEffect(() => {
    const k = pageKey()
    if (shown.page !== k) { shown.page = k; shown.at = now() }
  }, [])
  return enter
}

/** "Standout" with a spark, or "Needs work" with a down trend; nothing with no flag. `why` is the full sentence (title and screen readers). */
export function HighlightChip({ flag, why }: { flag: Flag; why: string }) {
  const enter = useEntrance()
  if (!flag) return null
  const word = flag === 'standout' ? 'Standout' : 'Needs work'
  return (
    <span className={`hl-chip hl-chip--${flag}`} title={why || undefined} data-enter={enter ? '' : undefined}>
      <svg className="hl-ico" viewBox="0 0 24 24" aria-hidden="true"><path d={flag === 'standout' ? SPARK : DOWN} /></svg>
      <span aria-hidden={why ? true : undefined}>{word}</span>
      {why && <span className="visually-hidden">{why}</span>}
    </span>
  )
}

/** "Early · 10 of 20": a stat below its minimum sample says how far along it is. */
export function EarlyLine({ text }: { text: string | null }) {
  return text ? <span className="hl-early">{text}</span> : null
}
