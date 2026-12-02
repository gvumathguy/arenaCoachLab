import { AnimatePresence, motion } from 'motion/react'
import { useServices, useSyncPhase } from '../../core/services/appServices'
import type { SyncPhase } from '../../core/services/syncService'
import type { CSSProperties } from 'react'
import { useSyncCountdown } from '../sync/useSyncCountdown'
import { AutoSyncToggle } from '../sync/AutoSyncToggle'
import '../sync/sync.css'

const STEPS: { phase: SyncPhase; label: string }[] = [
  { phase: 'reading', label: 'Reading Player.log' },
  { phase: 'parsing', label: 'Finding new games' },
  { phase: 'merging', label: 'Adding them to your decks' },
]

/**
 * The big Sync button. Sync is rare (a few times a day), so it earns a real sequence:
 * the label swaps per phase, a three-segment bar fills, and the result lands with the numbers.
 */
export function SyncButton() {
  const { sync } = useServices()
  const phase = useSyncPhase()
  const busy = phase === 'reading' || phase === 'parsing' || phase === 'merging'
  const stepIndex = STEPS.findIndex((s) => s.phase === phase)
  const label = busy ? STEPS[stepIndex].label : phase === 'saved' ? 'Sync again' : 'Sync'
  // Auto-sync's countdown: the icon turns slowly and glows brass as the next sync nears.
  const cd = useSyncCountdown()

  return (
    <div className="sync">
      <button
        type="button"
        className={`sync__btn ${busy ? 'is-busy' : ''} ${cd ? `is-auto is-${cd.state}` : ''}`}
        style={cd ? ({ '--glow': cd.glow.toFixed(3) } as CSSProperties) : undefined}
        title={cd ? `${cd.label} · Auto-sync on (Settings › Arena log)` : undefined}
        aria-busy={busy}
        aria-label={busy ? `Syncing: ${label}` : label}
        onClick={() => {
          if (!busy) void sync.sync()
        }}
      >
        {busy ? (
          <span className="sync__icon sync__icon--spin" aria-hidden="true" />
        ) : (
          <svg className="sync__icon" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M16 8a6 6 0 0 0-10.6-3M4 12a6 6 0 0 0 10.6 3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M5.5 1.8v3.4H9M14.5 18.2v-3.4H11" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        <span className="sync__label-wrap">
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.span
              key={label}
              className="sync__label"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            >
              {label}
            </motion.span>
          </AnimatePresence>
        </span>
      </button>
      {cd && !busy ? (
        <div className={`sync__countdown is-${cd.state}`} aria-hidden="true">
          {/* One line per wait (keyed), so it fills smoothly and restarts without sliding back. */}
          <span key={cd.state === 'counting' ? 'c' : cd.state} style={{ transform: `scaleX(${cd.state === 'counting' ? cd.fraction : cd.state === 'syncing' ? 1 : 0})` }} />
        </div>
      ) : (
        <div className="sync__bar" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s.phase} className={`sync__seg ${busy && i <= stepIndex ? 'is-on' : ''} ${phase === 'saved' ? 'is-done' : ''}`} />
          ))}
        </div>
      )}
      <p className="sync__status" role="status">
        <AnimatePresence mode="wait" initial={false}>
          {phase === 'saved' && (
            <motion.span key="saved" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.24 }}>
              Synced · {sync.lastAdded === 0 ? 'no new games' : `${sync.lastAdded} new ${sync.lastAdded === 1 ? 'game' : 'games'}`}
              {sync.report ? ` · ${sync.report.decks} decks, ${sync.report.games} games in the log` : ''}
            </motion.span>
          )}
        </AnimatePresence>
      </p>
      <AutoSyncToggle cd={busy ? null : cd} />
    </div>
  )
}
