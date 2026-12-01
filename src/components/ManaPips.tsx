import { sortColors } from '../core/mana'
import type { ManaColor } from '../core/models'
import './manaPips.css'

/** Our own simple pips (colored circle + letter). Not the official mana symbols. */
export function ManaPips({ colors, size = 18 }: { colors: ManaColor[]; size?: number }) {
  const sorted = sortColors(colors)
  return (
    <span className="pips" style={{ ['--pip' as string]: `${size}px` }} aria-label={sorted.length ? `Colors: ${sorted.join('')}` : 'Colorless'}>
      {(sorted.length ? sorted : (['C'] as const)).map((c) => (
        <span key={c} className={`pip pip--${c.toLowerCase()}`} aria-hidden="true">{c}</span>
      ))}
    </span>
  )
}
