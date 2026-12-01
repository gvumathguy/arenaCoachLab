import { currentRank, previousRank, rankDetail, rankName } from '../../core/ranks'
import type { RankInfo, RankLadder } from '../../core/models'
import { useMatches, useServices } from '../../core/services/appServices'
import './ranks.css'

/** This season's rank and last season's final rank on one of Arena's two ladders. */
export function RankStrip({ ladder }: { ladder: RankLadder }) {
  const { decks } = useServices()
  useMatches() // re-render after a Sync
  const history = decks.ranks()
  const cur = currentRank(history, ladder)
  const prev = previousRank(history, ladder)
  return (
    <section className="rank-strip" aria-label={`${ladder} rank`}>
      <RankCell label="This season" r={cur} empty={`No ${ladder} rank yet. Play a ranked ${ladder === 'Limited' ? 'draft or sealed' : 'constructed'} match and Sync.`} />
      <RankCell label="Last season" r={prev} empty={cur ? 'Not recorded: sync during a season and its final rank is kept here.' : '—'} />
      <p className="rank-strip__note muted">{ladder === 'Constructed' ? 'Arena ranks every constructed format on one ladder.' : 'One ladder for all ranked drafts and sealed.'}</p>
    </section>
  )
}

function RankCell({ label, r, empty }: { label: string; r?: RankInfo; empty: string }) {
  return (
    <div className="rank-cell">
      <p className="rank-cell__label">{label}{r?.season != null ? <span className="muted"> · season {r.season}</span> : null}</p>
      {r ? (
        <div className="rank-cell__body">
          <span className={`rank-gem rank-gem--${r.tier.toLowerCase()}`} aria-hidden="true">{r.tier[0]}</span>
          <div>
            <p className="rank-cell__name">{rankName(r)}</p>
            <p className="rank-cell__sub muted">{rankDetail(r)}{r.won != null && r.lost != null ? ` · ${r.won}–${r.lost}` : ''}</p>
          </div>
        </div>
      ) : (
        <p className="muted rank-cell__empty">{empty}</p>
      )}
    </div>
  )
}
