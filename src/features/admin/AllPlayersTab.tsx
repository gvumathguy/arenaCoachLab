import { useMemo, useState } from 'react'
import { Bars } from '../../components/charts/Bars'
import {
  ARCHETYPES_PER_FORMAT, CARD_MIN_GAMES, DECK_MIN_PLAYERS, DEFAULT_PLAYERS_FILTER, MATCHUP_GROUPS, PLAYERS_PERIODS, aggregateSummaries, boardRate, summaryFormats,
  type BoardRow, type MatchupMatrix, type PlayersFilter,
} from '../../core/admin/allPlayers'
import { MAX_SUMMARIES, safe, type PlayerSummaries } from '../../core/admin/model'
import { Card, Chip, Kpis, Sub, fmtAgo, fmtCount, fmtPct, useAdminCtx } from './parts'
import { PlanControl, useComp } from './PlanControl'

const dur = (s: number | null) => (s == null ? '—' : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`)

function Board({ rows, label, empty }: { rows: BoardRow[]; label: string; empty: string }) {
  if (!rows.length) return <p className="admin-muted">{empty}</p>
  return (
    <div className="a-table-wrap">
      <table className="a-table" aria-label={label}>
        <thead><tr><th scope="col">Name</th><th scope="col">Games</th><th scope="col">Win rate</th><th scope="col">Players</th></tr></thead>
        <tbody>{rows.map((r) => <tr key={r.name}><td>{safe(r.name, 60)}</td><td className="num">{fmtCount(r.games)}</td><td className="num">{fmtPct(boardRate(r))}</td><td className="num">{fmtCount(r.players)}</td></tr>)}</tbody>
      </table>
    </div>
  )
}
function Matrix({ m, label }: { m: MatchupMatrix; label: string }) {
  return (
    <div className="a-table-wrap">
      <table className="a-table admin-matrix" aria-label={label}>
        <thead><tr><th scope="col">Played \ Faced</th>{m.cols.map((c) => <th key={c} scope="col">{safe(c, 30)}</th>)}</tr></thead>
        <tbody>{m.rows.map((r) => <tr key={r}><th scope="row">{safe(r, 30)}</th>{m.cols.map((c) => { const x = m.cells[`${r} vs ${c}`]; return <td key={c} className="num">{x ? `${fmtPct(boardRate(x))} (${x.games})` : '—'}</td> })}</tr>)}</tbody>
      </table>
    </div>
  )
}

/** Admin › All players (live all_players.dart): every player's summary added up; filters work on what was read, with no more reads. */
export function AllPlayersTab({ data, loading, error, onRefresh, refreshedAt }: { data?: PlayerSummaries; loading: boolean; error?: string; onRefresh: () => void; refreshedAt?: number }) {
  const { now } = useAdminCtx()
  const [filter, setFilter] = useState<PlayersFilter>(DEFAULT_PLAYERS_FILTER)
  const [group, setGroup] = useState<string>('All formats')
  const [activity, setActivity] = useState<'daily' | 'weekly' | 'monthly'>('daily')
  const comp = useComp()
  const [compOnly, setCompOnly] = useState(false)
  // Complimentary: only the summaries of accounts with a complimentary plan (the uids are never shown).
  const docs = useMemo(() => (data && compOnly ? data.docs.filter((_, i) => !!comp.get(data.uids?.[i] ?? '')) : data?.docs), [data, compOnly, comp, comp.version])
  const o = useMemo(() => (docs ? aggregateSummaries(docs, filter, now()) : undefined), [docs, filter, now])
  const formats = useMemo(() => (docs ? summaryFormats(docs) : []), [docs])
  const estimate = docs?.length ?? 0
  return (
    <>
      <div className="admin-filters" role="group" aria-label="All players filters">
        <div className="admin-chips" role="group" aria-label="Period">{PLAYERS_PERIODS.map((p) => <Chip key={p.id} on={filter.period === p.id} onClick={() => setFilter({ ...filter, period: p.id })}>{p.label}</Chip>)}</div>
        <label className="field admin-inline"><span>Format</span><select value={filter.format ?? ''} onChange={(e) => setFilter({ ...filter, format: e.target.value || undefined })}><option value="">All formats</option>{formats.map((f) => <option key={f} value={f}>{f}</option>)}</select></label>
        <div className="admin-chips" role="group" aria-label="Bo1/Bo3">{(['all', 'Bo1', 'Bo3'] as const).map((b) => <Chip key={b} on={filter.bestOf === b} onClick={() => setFilter({ ...filter, bestOf: b })}>{b === 'all' ? 'All' : b}</Chip>)}</div>
        <Chip on={compOnly} onClick={() => setCompOnly((v) => !v)}>Complimentary</Chip>
        <button type="button" className="chip chip--sm" disabled={loading} onClick={onRefresh}>Refresh (≈{fmtCount(estimate || 1)} reads)</button>
      </div>
      {error && <p className="admin-error">Couldn’t read the player summaries: {error}</p>}
      {!o ? <p className="admin-muted">{loading ? 'Reading player summaries…' : 'Nothing yet.'}</p> : (
        <>
          <Card id="admin-allplayers" title="All players" sub={`Every player’s games, added up · ${PLAYERS_PERIODS.find((p) => p.id === filter.period)!.label}`} tone="petrol">
            <Kpis items={[
              { label: 'Players', value: fmtCount(o.players), sub: `of ${fmtCount(o.summaries)} summaries` },
              { label: 'Matches', value: fmtCount(o.totals.matches), sub: `${fmtPct(o.totals.matchWinRate)} won` },
              { label: 'Games', value: fmtCount(o.totals.games) },
              { label: 'Hours played', value: fmtCount(o.totals.seconds / 3600) },
              { label: 'Win rate', value: fmtPct(o.totals.winRate), sub: 'games' },
              { label: 'On the play', value: fmtPct(o.totals.playWinRate), sub: `On the draw ${fmtPct(o.totals.drawWinRate)}` },
              { label: 'Bo1 / Bo3', value: `${fmtPct(o.bo1Matches + o.bo3Matches ? o.bo1Matches / (o.bo1Matches + o.bo3Matches) : null)} / ${fmtPct(o.bo1Matches + o.bo3Matches ? o.bo3Matches / (o.bo1Matches + o.bo3Matches) : null)}`, sub: 'of matches' },
              { label: 'Average game', value: dur(o.totals.averageGame), sub: `Mulligans ${fmtPct(o.totals.mulliganRate)}` },
            ]} />
            <p className="admin-muted">Last refreshed {fmtAgo(refreshedAt, now())} · {fmtCount(o.summaries)} player summaries · Refresh reads about {fmtCount(estimate)} docs (one per player).{data?.truncated ? ` Only the first ${fmtCount(MAX_SUMMARIES)} players are counted: a scheduled rollup should replace this read.` : ''}</p>
            <p className="admin-muted">Each player’s app writes one small summary when it syncs; this reads all of them, so the cost grows with players. Totals across players; there is no list of games behind them.</p>
          </Card>
          {compOnly && (
            <Card id="admin-comp" title="Complimentary accounts" sub="Pro or Pro + Coach granted by an admin, no purchase">
              {comp.all().length === 0 ? <p className="admin-muted">No complimentary plans.</p> : (
                <ul className="admin-list" aria-label="Complimentary accounts">
                  {comp.all().map(([uid]) => <li key={uid} className="admin-list__row"><span className="admin-list__main"><span className="admin-list__title">{uid}</span></span><span className="admin-list__actions"><PlanControl uid={uid} who={uid} /></span></li>)}
                </ul>
              )}
            </Card>
          )}
          <Card id="admin-formats" title="By format" sub="Share of matches and game win rate">
            {o.formats.length === 0 ? <p className="admin-muted">No games in this view.</p> : (
              <div className="a-table-wrap"><table className="a-table" aria-label="By format"><thead><tr><th scope="col">Format</th><th scope="col">Matches</th><th scope="col">Share</th><th scope="col">Win rate</th><th scope="col">Players</th></tr></thead>
                <tbody>{o.formats.map((f) => <tr key={f.format}><td>{safe(f.format, 40)}</td><td className="num">{fmtCount(f.counts.matches)}</td><td className="num">{fmtPct(o.totals.matches ? f.counts.matches / o.totals.matches : null)}</td><td className="num">{fmtPct(f.counts.winRate)}</td><td className="num">{fmtCount(f.players)}</td></tr>)}</tbody></table></div>
            )}
          </Card>
          <Card id="admin-mostplayed" title="Most played" sub={`Games and win rate · ${filter.period === 'allTime' ? 'all time' : 'last 30 days'}`}>
            <Sub>Top {ARCHETYPES_PER_FORMAT} archetypes per format</Sub>
            {o.archetypesByFormat.length === 0 ? <p className="admin-muted">No archetype data yet: it comes from each player’s synced summary.</p> : o.archetypesByFormat.map(([f, rows]) => <div key={f}><h4 className="admin-sub">{safe(f, 40)}</h4><Board rows={rows} label={`${f} archetypes`} empty="" /></div>)}
            <Sub>Decks</Sub>
            <Board rows={o.decks} label="Decks" empty="No decks in this view." />
            <p className="admin-muted">A deck name shows once {DECK_MIN_PLAYERS} or more players use it; the rest count as Other.</p>
            <Sub>Commanders (Brawl)</Sub>
            <Board rows={o.commanders} label="Commanders" empty="No Brawl games in this view." />
            <Sub>Top cards</Sub>
            <p className="admin-muted">Win rate in games where the card was drawn · {CARD_MIN_GAMES}+ games</p>
            <Board rows={o.cards} label="Top cards" empty={`No card drawn in ${CARD_MIN_GAMES} or more games yet.`} />
          </Card>
          <Card id="admin-matchups" title="Matchups" sub={group === 'Brawl' || group === 'Competitive Brawl' ? 'Game win rate of the commander played (row) against the one faced (column)' : 'Game win rate of the archetype played (row) against the one faced (column)'}>
            <div className="admin-chips" role="group" aria-label="Matchups format">{['All formats', ...MATCHUP_GROUPS].map((g) => <Chip key={g} on={group === g} onClick={() => setGroup(g)}>{g}</Chip>)}</div>
            {(() => {
              const m = group === 'All formats' ? o.matchups : o.matchupsByGroup[group]
              return m && m.rows.length ? <Matrix m={m} label={`${group} matchups`} /> : <p className="admin-muted">{group === 'All formats' ? 'No constructed matchups in this view.' : `No ${group} matchups in this view yet.`}</p>
            })()}
          </Card>
          <Card id="admin-activity" title="Activity" sub="Games played, and by how many players">
            <div className="admin-chips" role="group" aria-label="Activity">
              <Chip on={activity === 'daily'} onClick={() => setActivity('daily')}>{filter.period === 'week' ? 'Per day (7 days)' : 'Per day (30 days)'}</Chip>
              <Chip on={activity === 'weekly'} onClick={() => setActivity('weekly')}>Per week (13 weeks)</Chip>
              <Chip on={activity === 'monthly'} onClick={() => setActivity('monthly')}>Per month</Chip>
            </div>
            {o[activity].length === 0 ? <p className="admin-muted">No games in this view.</p> : <Bars label="Games played" height={140} format={(v) => fmtCount(v)} data={o[activity].map((p) => ({ label: activity === 'monthly' ? p.key : p.key.slice(5), value: p.games, sub: `${p.players} player${p.players === 1 ? '' : 's'}` }))} />}
          </Card>
        </>
      )}
    </>
  )
}
