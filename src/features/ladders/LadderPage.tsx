import { PageHeader } from '../../components/PageHeader'
import { RungsArt } from '../../components/HeaderArt'
import { Link, useParams } from 'react-router'
import { useLadders } from '../../core/services/appServices'
import '../../components/chip.css'
import '../analysis/analysis.css'
import '../formats.css'
import './ladders.css'
import '../../components/sheet.css'
import { LadderNotFound } from './LadderNotFound'
import { nowMs } from '../../core/clock'
import { isOver } from '../../core/ladders/rules'
import { LadderStatusProvider, StatusLine } from './parts/status'
import { Standings } from './parts/Standings'
import { Membership } from './parts/Membership'
import { Results } from './parts/Results'
import { Manage } from './parts/Manage'
import { YourMatches } from './parts/YourMatches'
import { ReadyToPlay } from './parts/ReadyToPlay'
import { JoinLeave } from './parts/JoinLeave'
import { ResultsInbox } from './parts/ResultsInbox'
import { ModDisputes } from './parts/ModDisputes'

/** A ladder: standings, the Manage panel (requests, results, the organizer's controls) and your matches. */
export function LadderPage() {
  const { ladderId = '' } = useParams()
  const ladder = useLadders().find((l) => l.id === ladderId)
  if (!ladder) return <LadderNotFound />
  const ended = isOver(ladder, nowMs())
  return (
    <section className="container fmt">
      <Link className="matchp__back" to="/app/ladders"><span aria-hidden="true">←</span> Ladders</Link>
      <PageHeader title={ladder.name} sub={<>{ladder.season}{ended ? ' · ended' : ''}</>} art={<RungsArt />} />
      <Standings ladder={ladder} />
      {/* A new status line (and fresh forms) per ladder; the roster's size resets the forms' picks. */}
      <LadderStatusProvider key={ladder.id}>
        <div className="panel-card">
          <h2 className="panel-card__h">Manage</h2>
          {ended ? <p className="muted">This ladder has ended; the standings are final.</p> : (
            <div className="ladder-admin" key={ladder.players.length}>
              <ResultsInbox ladder={ladder} />
              <Membership ladder={ladder} />
              <Results ladder={ladder} />
              <ModDisputes ladder={ladder} />
              <Manage ladder={ladder} />
              <ReadyToPlay ladder={ladder} />
              <JoinLeave ladder={ladder} />
              <StatusLine />
            </div>
          )}
        </div>
        {/* Inside the provider: a mod's correction reports through the status line. */}
        <YourMatches ladder={ladder} />
      </LadderStatusProvider>
    </section>
  )
}
