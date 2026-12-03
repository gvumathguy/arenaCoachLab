import { useEffect, useMemo, useState } from 'react'
import { Sheet } from '../../components/Sheet'
import {
  CRASH_ISSUE_CAP, CRASH_NOTE_MAX, CRASH_OCCURRENCES, CRASH_SCAN_CAP, CRASH_STATES, EXPORT_CAP, HEALTH_MAX_PAGE, RANGE_PRESETS, crashStateLabel, customRange, effectiveIssue,
  exportCsv, exportFileName, exportJson, groupCrashes, presetRange, rangeLabel, withState,
  type CrashIssue, type CrashIssueDoc, type CrashState, type ExportFormat, type HealthRange,
} from '../../core/admin/health'
import { safe, statCounts, statFlag, statN, statSeries, statStrings, statUpdatedAt, pickCount, type AbuseRow, type AdminData, type ErrorReport } from '../../core/admin/model'
import type { TroubleReport } from '../../core/admin/trouble'
import { Card, Chip, Kpis, NewChip, RankedList, SeriesBars, Sub, fmtAgo, fmtCount, useAdminCtx } from './parts'

const STALE_MS = 35 * 60_000
const isoDay = (ms?: number) => (ms == null ? '' : new Date(ms).toISOString().slice(0, 10))

/** The range chips (live HealthRangePicker): presets and custom UTC days. Shared with Trouble makers. */
export function RangePicker({ range, onRange, label = 'Range' }: { range: HealthRange; onRange: (r: HealthRange) => void; label?: string }) {
  const { now } = useAdminCtx()
  return (
    <div className="admin-range" role="group" aria-label={label}>
      <div className="admin-chips">
        {RANGE_PRESETS.map((p) => <Chip key={p.id} on={range.preset === p.id} onClick={() => onRange(presetRange(p.id, now()))}>{p.label}</Chip>)}
      </div>
      {range.preset === 'custom' && (
        <div className="admin-row">
          <span className="admin-muted">Days to show (UTC)</span>
          <label className="field admin-inline"><span>From</span><input type="date" value={isoDay(range.start)} onChange={(e) => e.target.value && onRange(customRange(Date.parse(`${e.target.value}T00:00:00Z`), range.end! - 86_400_000))} /></label>
          <label className="field admin-inline"><span>To</span><input type="date" value={isoDay(range.end! - 86_400_000)} onChange={(e) => e.target.value && onRange(customRange(range.start!, Date.parse(`${e.target.value}T00:00:00Z`)))} /></label>
        </div>
      )}
    </div>
  )
}

/** Crash issues: identical crashes grouped, each Open / In works / Closed with a note; a closed one seen again on a new build reopens as Regressed (live CrashIssuesList). */
function CrashIssues({ reports, truncated, states, onStates, fresh }: { reports: ErrorReport[]; truncated: boolean; states: Record<string, CrashIssueDoc>; onStates: (s: Record<string, CrashIssueDoc>) => void; fresh: Set<string> }) {
  const { admin, notify, now } = useAdminCtx()
  const issues = useMemo(() => groupCrashes(reports).slice(0, CRASH_ISSUE_CAP), [reports])
  const [filter, setFilter] = useState<CrashState | 'active' | 'all'>('active')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [editing, setEditing] = useState<{ fp: string; text: string } | null>(null)
  const eff = (i: CrashIssue) => effectiveIssue(i, states[i.fingerprint])
  const count = (s?: CrashState) => issues.filter((i) => !s || eff(i).state === s).length
  const shown = issues.filter((i) => filter === 'all' || (filter === 'active' ? eff(i).state !== 'closed' : eff(i).state === filter))
  async function save(next: Record<string, CrashIssueDoc>, done: string) {
    try {
      await admin.saveCrashIssues(next)
      onStates({ ...states, ...next })
      notify(done)
    } catch (e) {
      notify(`Couldn’t save: ${e instanceof Error ? e.message : String(e)}`, true)
    }
  }
  const setState = (list: CrashIssue[], s: CrashState) => save(Object.fromEntries(list.map((i) => [i.fingerprint, withState(i, states[i.fingerprint], s, now())])), `Issue set to ${crashStateLabel(s)}`)
  const toggle = (set: Set<string>, k: string) => { const n = new Set(set); if (n.has(k)) n.delete(k); else n.add(k); return n }
  return (
    <div className="admin-crashes">
      <Sub>Crash log</Sub>
      <div className="admin-chips" role="group" aria-label="Crash issue state">
        <Chip on={filter === 'active'} onClick={() => setFilter('active')}>Active ({issues.length - count('closed')})</Chip>
        <Chip on={filter === 'all'} onClick={() => setFilter('all')}>All ({count()})</Chip>
        {CRASH_STATES.map((s) => <Chip key={s.id} on={filter === s.id} onClick={() => setFilter(s.id)}>{s.label} ({count(s.id)})</Chip>)}
      </div>
      {selected.size > 0 && (
        <div className="admin-row">
          <strong>{selected.size} selected:</strong>
          {CRASH_STATES.map((s) => <button key={s.id} type="button" className="chip chip--sm" onClick={() => { void setState(issues.filter((i) => selected.has(i.fingerprint)), s.id); setSelected(new Set()) }}>Set {s.label}</button>)}
          <button type="button" className="chip chip--sm" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}
      {shown.length === 0 ? <p className="admin-muted">{issues.length ? 'No issues in this state.' : 'No crash issues in this range.'}</p> : (
        <>
          <button type="button" className="chip chip--sm" onClick={() => setSelected(new Set(shown.map((i) => i.fingerprint)))}>Select all shown</button>
          <ul className="admin-list" aria-label="Crash issues">
            {shown.map((i) => {
              const d = eff(i)
              const fp = i.fingerprint
              return (
                <li key={fp} className="admin-list__row admin-list__row--col">
                  <div className="admin-row">
                    <input type="checkbox" aria-label={`Select ${safe(i.message, 60)}`} checked={selected.has(fp)} onChange={() => setSelected((s) => toggle(s, fp))} />
                    <code className="admin-code admin-grow">{safe(i.message, 300)}</code>
                    {i.reports.some((r) => fresh.has(r.id)) && <NewChip />}
                    {d.regressed && <span className="admin-regressed">Regressed{d.closedBuild ? ` (closed in ${safe(d.closedBuild, 40)})` : ''}</span>}
                    <label className="field admin-inline"><span className="visually-hidden">State</span>
                      <select value={d.state} aria-label={`State of ${safe(i.message, 60)}`} onChange={(e) => void setState([i], e.target.value as CrashState)}>{CRASH_STATES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select>
                    </label>
                  </div>
                  <span className="admin-muted">{[`${fmtCount(i.count)} crash${i.count === 1 ? '' : 'es'}`, `${fmtCount(i.users)} account${i.users === 1 ? '' : 's'}`, `first ${fmtAgo(i.firstSeen, now())}`, `last ${fmtAgo(i.lastSeen, now())}`, i.builds.length ? `build${i.builds.length === 1 ? '' : 's'} ${i.builds.slice(0, 3).map((b) => safe(b, 40)).join(', ')}${i.builds.length > 3 ? ` +${i.builds.length - 3}` : ''}` : '', i.sections.length ? `in ${i.sections.slice(0, 3).map((s) => safe(s, 40)).join(', ')}` : ''].filter(Boolean).join(' · ')}</span>
                  {d.note && editing?.fp !== fp && <p className="admin-note">{safe(d.note, CRASH_NOTE_MAX)}</p>}
                  {editing?.fp === fp ? (
                    <form className="admin-row" onSubmit={(e) => { e.preventDefault(); void save({ [fp]: { ...(states[fp] ?? d), note: editing.text.slice(0, CRASH_NOTE_MAX) } }, 'Note saved'); setEditing(null) }}>
                      <label className="field admin-grow"><span>Note</span><textarea rows={2} maxLength={CRASH_NOTE_MAX} placeholder="What we know, who is on it, the fix…" value={editing.text} onChange={(e) => setEditing({ fp, text: e.target.value })} /></label>
                      <button type="button" className="chip chip--sm" onClick={() => setEditing(null)}>Cancel</button>
                      <button type="submit" className="chip chip--sm connect__primary">Save</button>
                    </form>
                  ) : null}
                  <div className="admin-row">
                    <button type="button" className="chip chip--sm" aria-expanded={expanded.has(fp)} onClick={() => setExpanded((s) => toggle(s, fp))}>{expanded.has(fp) ? 'Hide crashes' : `Show ${fmtCount(i.count)} crashes`}</button>
                    {editing?.fp !== fp && <button type="button" className="chip chip--sm" onClick={() => setEditing({ fp, text: d.note })}>{d.note ? 'Edit note' : 'Add note'}</button>}
                  </div>
                  {expanded.has(fp) && (
                    <ul className="admin-occurrences">
                      {i.reports.slice(0, CRASH_OCCURRENCES).map((r) => (
                        <li key={r.id}>
                          <span className="admin-muted">{[r.createdAt ? new Date(r.createdAt).toLocaleString() : '', safe(r.platform, 40), safe(r.appVersion, 40), safe(r.section, 40), r.uid].filter(Boolean).join(' · ')}</span>
                          {r.stack && <pre className="admin-stack">{r.stack.slice(0, 4000)}</pre>}
                        </li>
                      ))}
                      {i.count > CRASH_OCCURRENCES && <li className="admin-muted">The newest {CRASH_OCCURRENCES} of {fmtCount(i.count)}: the crash log below has them all.</li>}
                    </ul>
                  )}
                </li>
              )
            })}
          </ul>
        </>
      )}
      <p className="admin-muted">The same crash is one issue: grouped by its message (a web build’s stack frames change every build){truncated ? `, from the newest ${CRASH_SCAN_CAP} crash reports in this range` : ''}. Tap one for each occurrence and its stack trace. A closed issue seen again on a new build reopens as Regressed.</p>
    </div>
  )
}

/** The Export (live HealthExportDialog): CSV or JSON of exactly the range, secrets redacted. */
function ExportSheet({ range, trouble, states, onClose }: { range: HealthRange; trouble?: TroubleReport; states: Record<string, CrashIssueDoc>; onClose: () => void }) {
  const { admin, notify, now } = useAdminCtx()
  const [format, setFormat] = useState<ExportFormat>('csv')
  const [busy, setBusy] = useState(false)
  const [read, setRead] = useState(0)
  async function all<T>(page: (cursor: unknown) => Promise<{ items: T[]; cursor?: unknown }>) {
    const out: T[] = []
    let cursor: unknown
    let more = true
    while (more && out.length < EXPORT_CAP) {
      const p = await page(cursor)
      out.push(...p.items)
      setRead((r) => r + p.items.length)
      cursor = p.cursor
      more = cursor != null
    }
    return { items: out.slice(0, EXPORT_CAP), truncated: more }
  }
  async function download() {
    setBusy(true)
    setRead(0)
    try {
      const [c, f, counts] = await Promise.all([all((k) => admin.crashPage(range, HEALTH_MAX_PAGE, k)), all((k) => admin.flaggedPage(range, HEALTH_MAX_PAGE, k)), admin.countHealth(range)])
      const issueStates = Object.fromEntries(groupCrashes(c.items).map((i) => [i.fingerprint, effectiveIssue(i, states[i.fingerprint])]))
      const x = { range, exportedAt: now(), crashes: c.items, flagged: f.items, crashTotal: counts.crashes, flaggedTotal: counts.flagged, truncated: c.truncated || f.truncated, trouble: trouble && trouble.range === range ? trouble : undefined, issueStates }
      const blob = new Blob([format === 'csv' ? exportCsv(x) : exportJson(x)], { type: format === 'csv' ? 'text/csv' : 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = exportFileName(x, format)
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 1000)
      notify(`Exported ${c.items.length + f.items.length + (x.trouble?.rows.length ?? 0)} records: ${a.download}`)
      onClose()
    } catch (e) {
      notify(`Export failed: ${e instanceof Error ? e.message : String(e)}`, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet open title="Export crash reports and logs" onClose={onClose}>
      <p>Range: {rangeLabel(range)}</p>
      <div className="admin-chips" role="group" aria-label="Format">
        <Chip on={format === 'csv'} onClick={() => setFormat('csv')}>CSV</Chip>
        <Chip on={format === 'json'} onClick={() => setFormat('json')}>JSON</Chip>
      </div>
      <p className="admin-muted">Times in ISO-8601 UTC. Account ids as stored; API keys, tokens, auth headers and email addresses in the text are redacted. Read in pages of {HEALTH_MAX_PAGE}. Each crash carries its issue, state, note and whether it regressed.{trouble?.rows.length ? ' Trouble makers rows carry each account’s gamer tag and email.' : ''}</p>
      {busy && <p className="admin-muted" role="status">Read {fmtCount(read)} records…</p>}
      <div className="admin-row admin-row--end">
        <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="chip chip--sm connect__primary" disabled={busy} onClick={() => void download()}>{busy ? 'Exporting…' : 'Download'}</button>
      </div>
    </Sheet>
  )
}

/** The Health log (live HealthLog): the range, counts, crash issues, flagged accounts, Export. */
function HealthLog({ range, onRange, trouble, reloadKey, fresh }: { range: HealthRange; onRange: (r: HealthRange) => void; trouble?: TroubleReport; reloadKey: number; fresh: Set<string> }) {
  const { admin, now } = useAdminCtx()
  const [counts, setCounts] = useState<{ crashes?: number; flagged?: number } | null>(null)
  const [reports, setReports] = useState<{ items: ErrorReport[]; truncated: boolean }>({ items: [], truncated: false })
  const [flagged, setFlagged] = useState<{ items: AbuseRow[]; cursor?: unknown }>({ items: [] })
  const [states, setStates] = useState<Record<string, CrashIssueDoc>>({})
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)
  useEffect(() => {
    let live = true
    setCounts(null)
    setError('')
    void (async () => {
      try {
        const [c, f] = await Promise.all([admin.countHealth(range), admin.flaggedPage(range, 50)])
        const items: ErrorReport[] = []
        let cursor: unknown
        do {
          const p = await admin.crashPage(range, HEALTH_MAX_PAGE, cursor)
          items.push(...p.items)
          cursor = p.cursor
        } while (cursor != null && items.length < CRASH_SCAN_CAP)
        const st = await admin.crashIssues(groupCrashes(items).slice(0, CRASH_ISSUE_CAP).map((i) => i.fingerprint))
        if (!live) return
        setCounts(c)
        setFlagged(f)
        setReports({ items, truncated: cursor != null })
        setStates(st)
      } catch (e) {
        if (live) setError(e instanceof Error ? e.message : String(e))
      }
    })()
    return () => { live = false }
  }, [admin, range, reloadKey])
  async function more() {
    const p = await admin.flaggedPage(range, 50, flagged.cursor)
    setFlagged((f) => ({ items: [...f.items, ...p.items], cursor: p.cursor }))
  }
  return (
    <div className="admin-healthlog">
      <Sub>Crash log and flagged accounts</Sub>
      <RangePicker range={range} onRange={onRange} label="Health range" />
      <div className="admin-row">
        <span role="status">{counts ? `${fmtCount(counts.crashes)} crash reports · ${fmtCount(counts.flagged)} flagged accounts · ${rangeLabel(range)}` : error ? 'Counts unavailable' : 'Counting…'}</span>
        <button type="button" className="chip chip--sm" onClick={() => setExporting(true)}>Export</button>
      </div>
      {error && <p className="admin-error">Couldn’t read the logs: {error}</p>}
      <CrashIssues reports={reports.items} truncated={reports.truncated} states={states} onStates={setStates} fresh={fresh} />
      <Sub>Flagged accounts</Sub>
      {flagged.items.length === 0 ? <p className="admin-muted">No flagged accounts in this range.</p> : (
        <ul className="admin-list" aria-label="Flagged accounts">
          {flagged.items.map((r) => (
            <li key={r.uid} className="admin-list__row"><span className="admin-list__main"><span className="admin-list__title">{r.uid} {fresh.has(r.uid) && <NewChip />}</span><span className="admin-muted">{safe(r.category, 40)} · {safe(r.source, 40)}{r.flags > 0 ? ` · ${r.flags} today` : ''} · {fmtAgo(r.at, now())}</span></span></li>
          ))}
        </ul>
      )}
      {flagged.cursor != null && <button type="button" className="chip chip--sm" onClick={() => void more()}>Load more</button>}
      <p className="admin-muted">Times in this list are local; the range and the export are UTC.</p>
      {exporting && <ExportSheet range={range} trouble={trouble} states={states} onClose={() => setExporting(false)} />}
    </div>
  )
}

/** Admin › Health and crashes (live _HealthCard). */
export function HealthCard({ data, range, onRange, trouble, reloadKey, fresh }: { data: AdminData; range: HealthRange; onRange: (r: HealthRange) => void; trouble?: TroubleReport; reloadKey: number; fresh: Set<string> }) {
  const { now } = useAdminCtx()
  const h = data.stats.health, a = data.stats.abuse
  const ran = statUpdatedAt(h)
  const stale = !ran || now() - Date.parse(ran) > STALE_MS
  const hostingOk = statFlag(h, 'hosting.ok')
  const problems = statStrings(h, 'problems')
  const v = (live: string, stat: string) => pickCount(data, live, 'health', stat)
  const ab = (live: string, stat: string) => data.live[live] ?? statN(a, stat)
  return (
    <Card id="admin-health" title="Health and crashes" sub="Site status, crash reports (from players’ browsers) and abusive prompts" tone="loss">
      <Kpis items={[
        { label: 'Website', value: hostingOk === false ? 'Down' : 'Up', sub: hostingOk == null ? 'this page loaded' : `HTTP ${fmtCount(statN(h, 'hosting.status'))} in ${fmtCount(statN(h, 'hosting.latencyMs'))} ms`, tone: hostingOk === false ? 'loss' : 'win' },
        { label: 'Data pipeline', value: !ran ? 'Not deployed' : stale ? 'Stale' : 'Running', sub: !ran ? 'Cloud Functions not deployed' : `last run ${fmtAgo(ran, now())}`, tone: !ran || stale || problems.length ? 'warn' : 'win' },
        { label: 'Crashes (1 h)', value: fmtCount(v('errorsHour', 'errorsHour')), sub: 'reports' },
        { label: 'Crashes (24 h)', value: fmtCount(v('errors24h', 'errorsDay')), sub: 'reports' },
        { label: 'Crashes (7 days)', value: fmtCount(v('errorsWeek', 'errorsWeek')), sub: 'reports' },
      ]} />
      {problems.length > 0 && <><Sub>Pipeline problems</Sub>{problems.map((p) => <p key={p} className="admin-warn">{safe(p, 200)}</p>)}</>}
      {h && <><Sub>Crash reports per day (14 days)</Sub><SeriesBars points={statSeries(h)} what="crash reports" /></>}
      <Sub>Abusive prompt attempts</Sub>
      <Kpis items={[
        { label: 'Last 24 h', value: fmtCount(ab('abuse24h', 'users24h')), sub: 'accounts flagged' },
        { label: 'Last 7 days', value: fmtCount(ab('abuse7d', 'users7d')), sub: 'accounts flagged' },
        { label: 'Last 30 days', value: fmtCount(ab('abuse30d', 'users30d')), sub: 'accounts flagged' },
        { label: 'Attempts (30 days)', value: fmtCount(statN(a, 'attempts30d')), sub: a ? 'blocked messages' : 'needs the pipeline' },
      ]} />
      {a && <RankedList entries={statCounts(a, 'byCategory')} what="flags" />}
      <p className="admin-muted">Account, category and time only: the text of a flagged message is never stored. Flags come from the Coach and support chat functions, so this stays empty until they are deployed.</p>
      <HealthLog range={range} onRange={onRange} trouble={trouble} reloadKey={reloadKey} fresh={fresh} />
    </Card>
  )
}
