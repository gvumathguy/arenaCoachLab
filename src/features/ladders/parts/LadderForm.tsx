import { useState } from 'react'
import { Sheet } from '../../../components/Sheet'
import { nowMs } from '../../../core/clock'
import { sanitize } from '../../../core/coachQuota'
import {
  addPhase, defaultStartsOn, editWarnings, formFromLadder, formToInput, ladderFormProblem, LADDER_SIZES, startsOnRange, startsOnUnchanged, LATE_PCT_CHOICES, LATE_RULE, MAX_PHASES, newLadderForm, PER_WEEK_CHOICES, SEASON_WEEKS,
  WAGER_RULE, weekChoices, type LadderFormValues,
} from '../../../core/ladders/form'
import { LADDER_FORMATS, RANK_TIERS } from '../../../core/ladders/rules'
import type { LadderAccess, LadderScoring, LadderSettings, RankTier } from '../../../core/models'
import type { LadderInput } from '../../../core/services/ladderService'
import { problem } from './ladderStatus'
import '../../../components/chip.css'

const sorted = (choices: readonly number[], also: number) => [...new Set([...choices, also])].sort((a, b) => a - b)

/**
 * Create a ladder / Edit ladder: the live app's form (LadderFormDialog), every
 * setting. `ladder` given: editing it (its start never moves; the season's
 * end and later formats are counted from that start). `onSave` gets the
 * settings and resolves once saved; a refusal shows in the sheet.
 */
export function LadderFormSheet({ open, onClose, ladder, onSave }: {
  open: boolean
  onClose: () => void
  ladder?: LadderSettings
  onSave: (input: LadderInput & { startsAt: string }) => Promise<void>
}) {
  return (
    <Sheet open={open} title={ladder ? 'Edit ladder' : 'Create a ladder'} onClose={onClose}>
      {/* Mounted with the sheet: each opening starts from the ladder as it is now. */}
      <LadderFormBody ladder={ladder} onClose={onClose} onSave={onSave} />
    </Sheet>
  )
}

function LadderFormBody({ ladder, onClose, onSave }: { ladder?: LadderSettings; onClose: () => void; onSave: (input: LadderInput & { startsAt: string }) => Promise<void> }) {
  const [f, setF] = useState<LadderFormValues>(() => (ladder ? formFromLadder(ladder) : newLadderForm()))
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  // Editing a season under way: what the change does, shown once before it is saved (any further change asks again).
  const [warned, setWarned] = useState<string[]>([])
  const set = (patch: Partial<LadderFormValues>) => { setF((v) => ({ ...v, ...patch })); setErr(''); setWarned([]) }
  const start = ladder ? Date.parse(ladder.startsAt) : nowMs()
  const range = startsOnRange(f, start, nowMs())
  const setPhase = (i: number, patch: Partial<LadderFormValues['phases'][number]>) => set({ phases: f.phases.map((p, k) => (k === i ? { ...p, ...patch } : p)) })
  const brawl = f.format.includes('Brawl') ? 'Brawl' : f.format
  const weeks = weekChoices(f.weeks)

  async function save() {
    const now = nowMs()
    const at = ladder ? start : now
    const wrong = ladderFormProblem(f, { start: at, now, current: ladder })
    if (wrong) return setErr(wrong)
    const clean = { ...f, name: sanitize(f.name, 60), season: sanitize(f.season, 40), description: sanitize(f.description, 500) }
    const made = formToInput(clean, at)
    // A start date left alone stays exactly as it is (the picker only holds minutes).
    const input = ladder && startsOnUnchanged(f, ladder) ? { ...made, joinBy: ladder.joinBy } : made
    const asks = ladder && !warned.length ? editWarnings(ladder, input, now) : []
    if (asks.length) return setWarned(asks)
    setBusy(true)
    try {
      await onSave(input)
    } catch (e) {
      setErr(problem(e))
      setBusy(false)
    }
  }

  return (
    <>
      <label className="field"><span>Name</span><input value={f.name} maxLength={60} onChange={(e) => set({ name: e.target.value })} /></label>
      <label className="field"><span>Rules or notes (optional)</span><textarea className="lform__about" rows={3} maxLength={500} value={f.description} onChange={(e) => set({ description: e.target.value })} /></label>
      <label className="field"><span>Season name</span><input value={f.season} maxLength={40} onChange={(e) => set({ season: e.target.value })} /></label>

      <label className="field"><span>{f.phases.length ? 'Format from week 1' : 'Format'}</span>
        <select value={f.format} onChange={(e) => set({ format: e.target.value })}>{LADDER_FORMATS.map((x) => <option key={x}>{x}</option>)}</select>
      </label>
      {f.phases.map((p, i) => (
        // Later formats, each from a week of the season.
        <div key={i} className="lform__phase">
          <label className="field"><span>Then</span>
            <select value={p.format} onChange={(e) => setPhase(i, { format: e.target.value })}>{LADDER_FORMATS.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
          <label className="field"><span>From week</span>
            <select value={Math.min(p.week, weeks[weeks.length - 1])} onChange={(e) => setPhase(i, { week: Number(e.target.value) })}>
              {weeks.map((k) => <option key={k} value={k}>Week {k + 1}</option>)}
            </select>
          </label>
          <button type="button" className="chip chip--sm lform__x" aria-label="Remove this phase" title="Remove this phase" onClick={() => set({ phases: f.phases.filter((_, k) => k !== i) })}>×</button>
        </div>
      ))}
      {f.phases.length < MAX_PHASES && f.weeks > 1 && (
        <button type="button" className="chip chip--sm lform__add" onClick={() => setF(addPhase)}>Add another format later in the season</button>
      )}

      <div className="lform__pair">
        <label className="field"><span>Matches</span>
          <select value={f.bestOf} onChange={(e) => set({ bestOf: e.target.value === '3' ? 3 : 1 })}><option value="1">Best of 1</option><option value="3">Best of 3</option></select>
        </label>
        <label className="field"><span>Who can join</span>
          <select value={f.access} onChange={(e) => set({ access: e.target.value as LadderAccess })}><option value="open">Anyone</option><option value="approve">You approve</option></select>
        </label>
      </div>
      <label className="field"><span>Ranking</span>
        <select value={f.scoring} onChange={(e) => set({ scoring: e.target.value as LadderScoring })}><option value="elo">Elo</option><option value="points">Points (3 per win)</option><option value="wager">Wager</option></select>
      </label>
      {f.scoring === 'wager' && <p className="lform__help">{WAGER_RULE}</p>}

      <div className="lform__pair">
        <label className="field"><span>Season length</span>
          <select value={f.weeks} onChange={(e) => set({ weeks: Number(e.target.value) })}>{sorted(SEASON_WEEKS, f.weeks).map((w) => <option key={w} value={w}>{w} week{w === 1 ? '' : 's'}</option>)}</select>
        </label>
        <label className="field"><span>Most players</span>
          <select value={f.maxPlayers} onChange={(e) => set({ maxPlayers: Number(e.target.value) })}>{sorted(LADDER_SIZES, f.maxPlayers).map((n) => <option key={n} value={n}>{n}</option>)}</select>
        </label>
      </div>

      <h3 className="lform__h">Constraints</h3>
      <div className="lform__pair">
        <label className="field"><span>Lowest rank to join</span>
          <select value={f.minRank ?? ''} onChange={(e) => set({ minRank: (e.target.value || null) as RankTier | null })}><option value="">Any rank</option>{RANK_TIERS.map((r) => <option key={r}>{r}</option>)}</select>
        </label>
        <label className="field"><span>Same opponent a week</span>
          <select value={f.perWeek} onChange={(e) => set({ perWeek: Number(e.target.value) })}>{sorted(PER_WEEK_CHOICES, f.perWeek).map((n) => <option key={n} value={n}>{n === 0 ? 'No limit' : `At most ${n}`}</option>)}</select>
        </label>
      </div>
      <label className="field"><span>Late entry penalty (after a 24-hour grace period)</span>
        <select value={f.latePct} aria-describedby="lform-late" onChange={(e) => set({ latePct: Number(e.target.value) })}>{sorted(LATE_PCT_CHOICES, f.latePct).map((n) => <option key={n} value={n}>{n === 0 ? 'No penalty' : `${n}% per day late`}</option>)}</select>
      </label>
      <p className="lform__help" id="lform-late">{LATE_RULE}</p>

      <label className="lform__check">
        <input type="checkbox" checked={f.requireLog} onChange={(e) => set({ requireLog: e.target.checked })} />
        <span><span className="lform__check-t">Matches must come from the Arena log</span><span className="lform__help">Players pick the synced match; no results typed by hand</span></span>
      </label>
      <label className="lform__check">
        <input type="checkbox" checked={f.requireDecklist} onChange={(e) => set({ requireDecklist: e.target.checked })} />
        <span><span className="lform__check-t">Decklist required to enter</span><span className="lform__help">Players paste their deck as Arena exports it (Export in the deck builder) when they join. It’s checked against {brawl} deck size and copy limits.</span></span>
      </label>
      {f.requireDecklist && (
        <label className="lform__check lform__check--in">
          <input type="checkbox" checked={f.decklistsPublic} onChange={(e) => set({ decklistsPublic: e.target.checked })} />
          <span><span className="lform__check-t">Players see each other’s decklists</span><span className="lform__help">{f.decklistsPublic ? 'Everyone on the ladder can open every list' : 'Only you and your mods see the lists'}</span></span>
        </label>
      )}

      {/* When the season starts: when the organizer says so, or on a date and time (their own local time). */}
      <label className="field"><span>Season starts</span>
        <select value={f.manual ? 'manual' : 'date'} onChange={(e) => set(e.target.value === 'manual' ? { manual: true, startsOn: '' } : { manual: false, startsOn: f.startsOn || defaultStartsOn(nowMs()) })}>
          <option value="manual">I start it</option><option value="date">On a date</option>
        </select>
      </label>
      {f.manual ? <p className="lform__help">Players join until you press Start season; matches count from then.</p> : (
        <>
          <label className="field"><span>Starts on</span><input type="datetime-local" value={f.startsOn} min={range.min} max={range.max} aria-describedby="lform-start" onChange={(e) => set({ startsOn: e.target.value })} /></label>
          <p className="lform__help" id="lform-start">{f.startsOn ? 'Your time. Matches count from then (invite-only ladders also close entries then).' : 'Pick a date and time'}</p>
        </>
      )}

      {err && <p className="field__err" role="alert">{err}</p>}
      {warned.length > 0 && (
        <div className="lform__warn" role="alert">
          <strong>Before you save</strong>
          <ul>{warned.map((w) => <li key={w}>{w}</li>)}</ul>
        </div>
      )}
      <div className="sheet__actions">
        <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="chip chip--sm connect__primary" disabled={busy} onClick={() => void save()}>{warned.length ? 'Save anyway' : ladder ? 'Save' : 'Create'}</button>
      </div>
    </>
  )
}
