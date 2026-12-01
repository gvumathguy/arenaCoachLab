import { Link } from 'react-router'
import '../../components/button.css'
import '../formats.css'
import '../settings/settings.css'

export function TutorialPage() {
  return (
    <section className="container fmt">
      <header className="fmt__head">
        <p className="eyebrow">Tutorial</p>
        <h1>Set up Arena Coach</h1>
        <p className="fmt__lede">Three steps, about two minutes. In the Lab, Sync uses a made-up log, so you can skip straight to step 3.</p>
      </header>
      <ol className="tut">
        <li aria-label="Step 1"><div><h2>Turn on Detailed Logs</h2><p className="muted">In Arena: Options → Account → check <strong>Detailed Logs (Plugin Support)</strong>, then restart Arena.</p></div></li>
        <li aria-label="Step 2"><div><h2>Find Player.log</h2><p className="muted">Windows: <code>%AppData%\..\LocalLow\Wizards Of The Coast\MTGA\Player.log</code>. macOS: <code>~/Library/Logs/Wizards Of The Coast/MTGA/Player.log</code>.</p></div></li>
        <li aria-label="Step 3"><div><h2>Press Sync</h2><p className="muted">Play a few games, then press Sync on the dashboard. New games land on their decks.</p><Link className="btn btn--primary" to="/app" style={{ marginTop: 12, textDecoration: 'none' }}>Go to Sync</Link></div></li>
      </ol>
    </section>
  )
}
