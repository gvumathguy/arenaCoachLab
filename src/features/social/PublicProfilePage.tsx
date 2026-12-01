import { useEffect } from 'react'
import { useParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { formatPercent } from '../../core/stats'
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
        <header className="fmt__head"><p className="eyebrow">Profile</p><h1>Not shared</h1></header>
        <p className="muted">This profile isn’t shared, or the link was replaced.</p>
      </section>
    )
  }
  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Arena Coach profile</p>
        <h1>{p.displayName}</h1>
        <p className="muted">Updated {new Date(p.updatedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</p>
      </header>
      {p.record && (
        <div className="profile__stats">
          <div className="panel-card"><p className="muted">Win rate</p><p className="profile__big num">{formatPercent(p.record.winRate)}</p></div>
          <div className="panel-card"><p className="muted">Record</p><p className="profile__big num">{p.record.wins}–{p.record.losses}</p></div>
          <div className="panel-card"><p className="muted">Games</p><p className="profile__big num">{p.record.games}</p></div>
        </div>
      )}
      {p.decks && p.decks.length > 0 && (
        <div className="panel-card">
          <h2 className="panel-card__h">Decks</h2>
          <ul className="plans-list">
            {p.decks.map((d) => <li key={d.name}><span><ManaPips colors={d.colors} size={14} /> {d.name} <span className="muted">· {d.format}</span></span><span className="num">{d.wins}–{d.losses}</span></li>)}
          </ul>
        </div>
      )}
    </section>
  )
}
