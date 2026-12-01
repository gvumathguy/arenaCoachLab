import { motion } from 'motion/react'

/** A single-percentage ring (the dribbble reference). The arc draws from 0 when the deck changes. */
export function WinRing({ rate, color }: { rate: number | null; color: string }) {
  const r = 34
  const c = 2 * Math.PI * r
  return (
    <svg className="ring" viewBox="0 0 80 80" aria-hidden="true">
      <circle cx="40" cy="40" r={r} className="ring__track" />
      <motion.circle
        cx="40" cy="40" r={r}
        className="ring__arc"
        stroke={color}
        strokeDasharray={c}
        initial={{ strokeDashoffset: c }}
        animate={{ strokeDashoffset: c * (1 - (rate ?? 0)) }}
        transition={{ duration: 0.7, ease: [0.23, 1, 0.32, 1] }}
      />
    </svg>
  )
}
