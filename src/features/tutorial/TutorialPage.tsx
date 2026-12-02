import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import '../../components/button.css'
import '../formats.css'
import '../settings/settings.css'

export function TutorialPage() {
  return (
    <section className="container fmt">
      <PageHeader title="Set up Arena Coach" sub="Tutorial · three steps, about two minutes" lede="Your log is read in this browser and never uploaded." tint="petrol" />
      <ol className="tut">
        <li aria-label="Step 1"><div><h2>Turn on Detailed Logs</h2><p className="muted">In Arena: Options → Account → check <strong>Detailed Logs (Plugin Support)</strong>, then restart Arena.</p></div></li>
        <li aria-label="Step 2"><div><h2>Find Player.log</h2><p className="muted">Windows: <code>%AppData%\..\LocalLow\Wizards Of The Coast\MTGA\Player.log</code>. macOS: <code>~/Library/Logs/Wizards Of The Coast/MTGA/Player.log</code>.</p></div></li>
        <li aria-label="Step 3"><div><h2>Connect it and play</h2><p className="muted">Connect Arena’s game log in Settings, then play a game. Your stats start with your first game. With the MTGA folder connected and auto-sync on, each game shows up when its match ends.</p><Link className="btn btn--primary" to="/app/settings#arena-log" style={{ marginTop: 12, textDecoration: 'none' }}>Connect the Arena log</Link></div></li>
      </ol>
    </section>
  )
}
