import { useEffect } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { useParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { formatPercent, formatRecord } from '../../core/stats'
import { useServices, useShare } from '../../core/services/appServices'
import '../formats.css'
import './social.css'

/** A shared profile, as someone with the link sees it. */
export function PublicProfilePage() {
  const { shareId = '' } = useParams()
  const { share } = useServices()
  useShare()
  const p = share.view(shareId)
  const found = !!p
  useEffect(() => {
    if (found) share.recordView(shareId)
  }, [share, shareId, found])
  if (!p) {
    return (
      <section className="container fmt">
        <PageHeader title="Not shared" sub="Arena Coach profile" sync={false} />
        <p className="muted">This profile isn’t shared, or the link was replaced.</p>
      </section>
    )
  }
  return (
    <section className="container fmt">
      <PageHeader sync={false} title={p.displayName} sub={<>Arena Coach profile · updated {new Date(p.updatedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</>} tint="petrol" />
      {p.record && (
        <div className="profile__stats">
          <div className="panel-card"><p className="muted">Win rate</p><p className="profile__big num">{formatPercent(p.record.winRate)}</p></div>
          <div className="panel-card"><p className="muted">Record</p><p className="profile__big num">{formatRecord({ draws: 0, ...p.record })}</p></div>
          <div className="panel-card"><p className="muted">Games</p><p className="profile__big num">{p.record.games}</p></div>
        </div>
      )}
      {p.decks && p.decks.length > 0 && (
        <div className="panel-card">
          <h2 className="panel-card__h">Decks</h2>
          <ul className="plans-list">
            {p.decks.map((d) => <li key={d.name}><span><ManaPips colors={d.colors} size={14} /> {d.name} <span className="muted">· {d.format}</span></span><span className="num">{formatRecord({ draws: 0, ...d })}</span></li>)}
          </ul>
        </div>
      )}
    </section>
  )
}
