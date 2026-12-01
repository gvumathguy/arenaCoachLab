import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { Link } from 'react-router'
import { CardName } from '../../components/CardName'
import { cardType } from '../../core/cards/cardInfo'
import { rankPack } from '../../core/log/draftLog'
import { LiveDraft } from '../../core/services/liveDraft'
import { useCards, usePlan, useServices } from '../../core/services/appServices'
import { ConnectLog } from '../sync/ConnectLog'
import '../formats.css'
import '../settings/settings.css'
import './overlay.css'

/** The Limited overlay: watches Player.log while you draft and ranks the pack on screen. */
export function OverlayPage() {
  const billing = usePlan()
  const entitled = billing.has('limited_overlay')
  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Overlay</p>
        <h1>Limited overlay</h1>
        <p className="fmt__lede">Keep this open beside Arena while you draft: it reads the log every second and ranks the pack on screen. (The live app still lists the overlay as coming soon.)</p>
      </header>
      {entitled ? <LiveOverlay /> : (
        <div className="panel-card">
          <p>The overlay is part of the <strong>Limited Overlay</strong> plan ($9.99 a month).</p>
          <Link className="chip chip--sm connect__primary" to="/app/plans">See plans</Link>
        </div>
      )}
    </section>
  )
}

function LiveOverlay() {
  const { logs } = useServices()
  const cards = useCards()
  const live = useMemo(() => new LiveDraft(logs), [logs])
  useSyncExternalStore(live.subscribe, live.snapshot)
  useEffect(() => {
    live.start()
    return () => live.stop()
  }, [live])
  const s = live.state()
  const info = (grpId: number) => {
    const c = cards.byId(grpId)
    return { grpId, name: c?.name ?? `Card #${grpId}`, colors: c?.colors ?? [], manaValue: c?.manaValue, type: cardType(c?.typeLine) }
  }
  if (live.status === 'no-source' || live.status === 'needs-permission') {
    return (
      <div className="panel-card">
        <p>{live.status === 'no-source' ? 'Connect the MTGA folder so the overlay can follow the log as it grows.' : 'Press Sync once on the dashboard so the browser can read the folder again.'}</p>
        <ConnectLog compact />
      </div>
    )
  }
  if (!s) return <div className="panel-card"><p className="badge badge--live">Watching</p><p>Waiting for a draft. Start a Draft or Sealed event in Arena; the pack appears here.</p></div>
  const picked = s.picked.map(info)
  const ranked = rankPack(s.pack.map(info), picked)
  const colorCount = new Map<string, number>()
  for (const p of picked) for (const c of p.colors) colorCount.set(c, (colorCount.get(c) ?? 0) + 1)
  return (
    <div className="overlay-live">
      <div className="panel-card">
        <p className="eyebrow">{s.sealed ? 'Sealed pool' : `${s.setCode ?? 'Draft'} · Pack ${s.packNumber}, pick ${s.pickNumber}`}</p>
        {s.complete ? (
          <p>{s.sealed ? `Your pool: ${picked.length} cards.` : `Draft complete: ${picked.length} cards picked.`} Build your deck in Arena; the games will show under Limited after a Sync.</p>
        ) : ranked.length ? (
          <ol className="overlay-picks" aria-label="Pack, best first">
            {ranked.map((c, i) => (
              <li key={`${c.grpId}-${i}`} className={c.fits ? '' : 'is-off'}>
                <span className={`dot dot--${c.colors[0] ?? 'C'}`} aria-hidden="true" />
                <CardName name={c.name} grpId={c.grpId} />
                <span className="muted">{c.fits ? 'fits' : 'off-color'}</span>
              </li>
            ))}
          </ol>
        ) : <p className="muted">Between packs…</p>}
        <p className="muted overlay-note">Order: your colors first, then curve and creatures. A rough guide; the live app ranks with 17lands win rates.</p>
      </div>
      <div className="panel-card">
        <h2 className="panel-card__h">Your picks <span className="num muted">{picked.length}</span></h2>
        <p className="muted">{[...colorCount].sort((a, b) => b[1] - a[1]).map(([c, n]) => `${c} ${n}`).join(' · ') || 'No picks yet'}</p>
        <ul className="overlay-pool">{picked.slice(-15).reverse().map((c, i) => <li key={`${c.grpId}-${i}`}><CardName name={c.name} grpId={c.grpId} /></li>)}</ul>
      </div>
    </div>
  )
}
