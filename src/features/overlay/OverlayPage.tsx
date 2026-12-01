import '../formats.css'
import '../settings/settings.css'

export function OverlayPage() {
  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Overlay</p>
        <h1>Limited overlay</h1>
        <p className="fmt__lede">Coming soon, as in the live app: a small window over Arena during a draft that shows each card's pick rating and how it fits your colors.</p>
      </header>
      <div className="panel-card overlay-mock" aria-label="Overlay preview">
        <p className="badge badge--live">Coming soon</p>
        <ul className="overlay-picks">
          {[['Harbor Volley', 'A-', 'U'], ['Ashen Decree', 'B+', 'B'], ['Moss Familiar', 'B', 'G']].map(([c, r, col]) => (
            <li key={c}><span className={`dot dot--${col}`} /><span>{c}</span><strong>{r}</strong></li>
          ))}
        </ul>
        <p className="muted">Ratings here are made up.</p>
      </div>
    </section>
  )
}
