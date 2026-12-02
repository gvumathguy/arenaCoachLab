import { Link, useParams, useSearchParams } from 'react-router'
import { Lines } from '../../components/charts/Lines'
import { couldDoBetter, gameLine, moments } from '../../core/analysis/matchReport'
import { matchOutcome } from '../../core/analysis/util'
import { useDataSource, useOpponentLabels, usePro, useReplay, useServices } from '../../core/services/appServices'
import { FREE } from '../../core/billing/tiers'
import { ProLock } from '../account/ProLock'
import { ReplayView } from './ReplayView'
import { PageHeader } from '../../components/PageHeader'
import { ManaPips } from '../../components/ManaPips'
import { OpponentName } from '../../components/OpponentName'
import { opponentLabel } from '../../core/analysis/formatProfile'
import './match.css'

const DAY = new Intl.DateTimeFormat(undefined, { year: 'numeric', month: 'short', day: 'numeric' })

export function MatchPage() {
  const { matchId = '' } = useParams()
  const { decks } = useServices()
  const label = useOpponentLabels()
  const games = label(decks.getMatch(matchId))
  // The chosen game lives in the URL (?game=<gameNo>), so a link can open a match on a given game.
  const [params, setParams] = useSearchParams()
  const sel = Math.max(0, games.findIndex((x) => String(x.gameNo ?? 1) === params.get('game')))
  const setSel = (i: number) => setParams((p) => { const n = new URLSearchParams(p); n.set('game', String(games[i].gameNo ?? 1)); return n }, { replace: true })
  const g = games[Math.min(sel, games.length - 1)]
  const deck = decks.getDeck(games[0].deckId)!
  // Arena's match result when the games carry it (a game can be missing, or the opponent left).
  const outcome = matchOutcome(games)
  const won = outcome === 'win'
  const wins = games.filter((x) => x.won).length
  const draws = games.filter((x) => x.draw).length
  const losses = games.length - wins - draws
  // Arena's result against the game score: the match ended early (someone left between games).
  const left = outcome === 'win' && wins <= losses ? 'opponent left' : outcome === 'loss' && wins >= losses && wins + losses > 0 ? 'you left' : undefined
  const tl = g.timeline
  const oppColors = [...new Set(games.flatMap((x) => x.opponentColors))]
  // The title names their deck; when nothing of it was seen, who they were.
  const opp = { ...games[0], opponentColors: oppColors }
  const deckKnown = !!opp.opponentArchetype || !!opp.opponentDeckType || oppColors.length > 0
  const who = games[0].opponentName?.split('#')[0]
  const swings = tl ? moments(g).filter((m) => /dealt|took/.test(m.text)).map((m) => [m.turn - 1.5, m.turn - 0.5] as [number, number]) : []
  const { replay, loading } = useReplay(g.id)
  const own = useDataSource() === 'player'
  const pro = usePro()
  // Free: full replays of the newest games; older ones keep their summary and charts.
  const recent = new Set([...decks.allMatches()].sort((a, b) => b.playedAt.localeCompare(a.playedAt)).slice(0, FREE.recentReplays).map((m) => m.id))
  const replayOpen = pro || recent.has(g.id)

  return (
    <section className="container matchp">
      <Link className="matchp__back" to={`/app/decks/${deck.id}`}><span aria-hidden="true">←</span> {deck.name}</Link>
      <PageHeader
        tint={won ? 'win' : outcome === 'draw' ? 'petrol' : 'loss'}
        title={<>{won ? 'Won' : outcome === 'draw' ? 'Drew' : 'Lost'}{outcome === 'draw' && !wins && !losses ? '' : ` ${wins}–${losses}${draws ? `–${draws}` : ''}`}{left ? ` (${left})` : ''} vs {deckKnown ? <OpponentName name={opponentLabel(opp)} type={opp.opponentDeckType} /> : who ?? 'opponent'}</>}
      >
        <div className="matchp__chips">
          <span className="pill">{games[0].bo ?? 'Bo1'}</span>
          <span className="pill">{DAY.format(new Date(games[0].playedAt))}</span>
          <span className="pill">{deck.name}</span>
          {deckKnown && who && <span className="pill">Opponent {who}</span>}
          {oppColors.length > 0 && <span className="pill matchp__opp">They showed <ManaPips colors={oppColors} size={14} /></span>}
        </div>
      </PageHeader>

      <div className="panel-card">
        <h2 className="panel-card__h">Match summary</h2>
        <ul className="matchp__lines">{games.map((x) => <li key={x.id}><strong>Game {x.gameNo ?? 1}:</strong> {gameLine(x)}</li>)}</ul>
        <h3 className="matchp__h3">What you could do better</h3>
        <ul className="matchp__better">{couldDoBetter(games).map((t) => <li key={t}>{t}</li>)}</ul>
        {games.some((x) => x.sideboard) && (
          <p className="matchp__sb">Sideboarding: {games.filter((x) => x.sideboard).map((x) => `game ${x.gameNo}: +${x.sideboard!.in.join(', +')} / −${x.sideboard!.out.join(', −')}`).join('; ')}</p>
        )}
      </div>

      <div className="matchp__games" role="tablist" aria-label="Games">
        {games.map((x, i) => (
          <button key={x.id} type="button" role="tab" aria-selected={i === sel} className={`mgame ${i === sel ? 'is-on' : ''} ${x.won ? 'is-w' : x.draw ? 'is-d' : 'is-l'}`} onClick={() => setSel(i)}>
            <span>Game {x.gameNo ?? 1}</span><strong>{x.won ? 'Won' : x.draw ? 'Drew' : 'Lost'}</strong><small>{x.turns ? `${x.turns} turns` : x.bo === 'Bo3' && x.gameWins != null ? `${x.gameWins}–${x.gameLosses} in games` : ''}</small>
          </button>
        ))}
      </div>

      {replay && !replayOpen ? (
        <div className="panel-card"><h2 className="panel-card__h">Replay</h2><ProLock title="Replays of older games are part of Pro">Your newest {FREE.recentReplays} games always have their replay on the free plan. This game’s summary and charts stay below.</ProLock></div>
      ) : replay ? <ReplayView key={g.id} replay={replay} /> : own && !loading && (
        <div className="panel-card" data-testid="no-replay">
          <h2 className="panel-card__h">Replay</h2>
          <p className="muted">{tl
            ? 'This game’s turn-by-turn replay isn’t saved in this browser (replays stay on the computer that synced them).'
            : 'No turn-by-turn detail for this game: the log it came from didn’t have it. With Detailed Logs on in Arena (Options › Account › Detailed Logs (Plugin Support)), your next games get a full replay.'}</p>
        </div>
      )}

      {tl && <>
      <div className="matchp__charts" role="tabpanel">
        <div className="panel-card"><h2 className="panel-card__h">Life</h2><p className="muted matchp__cap">Both life totals at the end of each of your turns. Shaded: a turn with a big swing.</p><Lines label="Life by turn" xName="Your turn" series={[{ name: 'You', values: tl.life.map(([y]) => y) }, { name: 'Them', values: tl.life.map(([, t]) => t) }]} bands={swings} height={200} /></div>
        <div className="panel-card"><h2 className="panel-card__h">Board</h2><p className="muted matchp__cap">Creatures and other non-land permanents each side controls: who is ahead on board.</p><Lines label="Board by turn" xName="Your turn" series={[{ name: 'You', values: tl.board.map(([y]) => y) }, { name: 'Them', values: tl.board.map(([, t]) => t) }]} height={180} /></div>
        <div className="panel-card"><h2 className="panel-card__h">Cards in hand</h2><p className="muted matchp__cap">Hand sizes: running out of cards first usually means running out of options first.</p><Lines label="Hand size by turn" xName="Your turn" series={[{ name: 'Your hand', values: tl.hand.map(([y]) => y) }, { name: 'Their hand', values: tl.hand.map(([, t]) => t) }]} height={180} /></div>
      </div>

      <div className="panel-card">
        <h2 className="panel-card__h">Key moments</h2>
        <ul className="moments">{moments(g).map((m, i) => <li key={i} className={`moment moment--${m.tone}`}><span className="moment__t">Your turn {m.turn}</span> {m.text}</li>)}</ul>
      </div>

      {/* Games with a play by play tell their turns there. */}
      {!replay && <div className="panel-card">
        <h2 className="panel-card__h">Turn by turn</h2>
        <ol className="turns" aria-label="Turn by turn">
          {tl.life.map(([y, t], i) => (
            <li key={i} className="turn">
              <span className="turn__n num">T{i + 1}</span>
              <span>{(g.landsByTurn?.[i] ?? 0) > (g.landsByTurn?.[i - 1] ?? 0) || i === 0 ? 'Land drop' : 'No land'} · board {tl.board[i][0]} vs {tl.board[i][1]} · hand {tl.hand[i][0]} vs {tl.hand[i][1]}</span>
              <span className="turn__life num">Life {y} – {t}</span>
            </li>
          ))}
        </ol>
      </div>}
      </>}
    </section>
  )
}
