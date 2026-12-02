import { AnimatePresence, motion } from 'motion/react'
import { useServices, useSyncPhase, useSyncState } from '../../core/services/appServices'
import type { SyncPhase } from '../../core/services/syncService'
import { ALLOW_EVERY_VISIT_TIP } from '../../core/syncProblems'
import { AutoSyncToggle, SyncStanding } from './AutoSyncToggle'
import './sync.css'

const STEPS: { phase: SyncPhase; label: string }[] = [
  { phase: 'reading', label: 'Reading Player.log' },
  { phase: 'parsing', label: 'Finding new games' },
  { phase: 'merging', label: 'Adding them to your decks' },
]

/** Sync in a section's header (every page but the dashboard, which has the big one): the button, what it found, the last-sync time and any standing warning. */
export const HeaderSync = () => <SyncButton compact />

/**
 * The big Sync button. Sync is rare (a few times a day), so it earns a real sequence:
 * the label swaps per phase, a three-segment bar fills, and the result lands with the numbers.
 */
export function SyncButton({ compact = false }: { compact?: boolean } = {}) {
  const { sync } = useServices()
  const phase = useSyncPhase()
  // Also follows the one-time tip (it arrives with the Sync's result).
  const { allowTip } = useSyncState()
  const busy = phase === 'reading' || phase === 'parsing' || phase === 'merging'
  const stepIndex = STEPS.findIndex((s) => s.phase === phase)
  const label = busy ? STEPS[stepIndex].label : phase === 'saved' ? 'Sync again' : 'Sync'

  return (
    <div className={`sync ${compact ? 'sync--compact' : ''}`} data-testid={compact ? 'header-sync' : undefined}>
      <button
        type="button"
        className={`sync__btn ${busy ? 'is-busy' : ''}`}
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
      {!compact && (
        <div className="sync__bar" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s.phase} className={`sync__seg ${busy && i <= stepIndex ? 'is-on' : ''} ${phase === 'saved' ? 'is-done' : ''}`} />
          ))}
        </div>
      )}
      {/* In a section header the line is there only when it has something to say (pages have their own status lines). */}
      {(!compact || phase === 'saved') && <p className="sync__status" role="status">
        <AnimatePresence mode="wait" initial={false}>
          {phase === 'saved' && (
            <motion.span key="saved" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.24 }}>
              Synced · {sync.lastAdded === 0 ? 'no new games' : `${sync.lastAdded} new ${sync.lastAdded === 1 ? 'game' : 'games'}`}
              {sync.report && !compact ? ` · ${sync.report.decks} decks, ${sync.report.games} games in the log` : ''}
            </motion.span>
          )}
        </AnimatePresence>
      </p>}
      {allowTip && (
        <p className="sync__tip">
          <span>{ALLOW_EVERY_VISIT_TIP}</span>
          <button type="button" className="sync__tip-x" aria-label="Close tip" onClick={() => sync.dismissAllowTip?.()}>×</button>
        </p>
      )}
      {compact ? <SyncStanding /> : <AutoSyncToggle />}
    </div>
  )
}
