import { useEffect, useState } from 'react'
import { useAutoSync, useLogSource, useSyncPhase } from '../../core/services/appServices'
import { useReducedMotion } from 'motion/react'

export type CountdownState = 'counting' | 'syncing' | 'paused'

export interface Countdown {
  state: CountdownState
  /** 0–1 through the wait (0 when not counting). */
  fraction: number
  /** How bright the brass glow is (0–1): faint after a sync, brightening as the next nears. */
  glow: number
  secondsLeft: number
  label: string
  /** Why it's paused: the folder needs a click to allow access again, or the tab is hidden. */
  pausedFor?: 'permission' | 'hidden'
}

/**
 * The glow's brightness `f` of the way through the wait: an accelerating ramp,
 * faint for most of it and bright in the last seconds (live app's SyncGlow.at).
 */
export const glowAt = (f: number) => 0.08 + 0.92 * Math.pow(Math.min(1, Math.max(0, f)), 2.5)
/** The one still level under reduced motion. */
export const STILL_GLOW = 0.25

/**
 * The countdown to the next automatic sync, while auto-sync is on and has a
 * folder to watch (an uploaded file never grows, so there's nothing to wait for).
 * Null otherwise. Ticks once a second; CSS smooths the bar between ticks.
 */
export function useSyncCountdown(): Countdown | null {
  const auto = useAutoSync()
  const kind = useLogSource()
  const phase = useSyncPhase()
  const still = useReducedMotion()
  const [now, setNow] = useState(() => Date.now())
  const shown = !!auto?.running && kind === 'folder'
  const counting = shown && auto!.cycleStart != null && !auto!.paused
  useEffect(() => {
    if (!counting) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [counting, auto?.cycleStart])
  if (!shown || !auto) return null
  const busy = phase === 'reading' || phase === 'parsing' || phase === 'merging'
  if (busy || (auto.cycleStart == null && !auto.paused)) return { state: 'syncing', fraction: 0, glow: 1, secondsLeft: 0, label: 'Syncing…' }
  if (auto.paused) {
    const pausedFor = auto.paused === 'permission' ? 'permission' : 'hidden'
    return { state: 'paused', pausedFor, fraction: 0, glow: 0, secondsLeft: 0, label: pausedFor === 'permission' ? 'Auto-sync paused: press Sync to allow access' : 'Auto-sync paused (tab hidden)' }
  }
  const f = auto.progressAt(now) ?? 0
  const total = Math.round(auto.intervalMs / 1000)
  const secondsLeft = Math.min(total, Math.max(1, Math.ceil((1 - f) * total)))
  return { state: 'counting', fraction: f, glow: still ? STILL_GLOW : glowAt(f), secondsLeft, label: `Next sync in ${secondsLeft}s` }
}
