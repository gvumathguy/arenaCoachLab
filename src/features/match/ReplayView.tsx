import { useMemo, useState } from 'react'
import { CardName } from '../../components/CardName'
import { playFlags } from '../../core/analysis/playFlags'
import { cardType } from '../../core/cards/cardInfo'
import type { GameReplay, ReplayCard, ReplayEvent, ReplayTurn } from '../../core/log/gameLog'
import { useCards } from '../../core/services/appServices'
import { ProLock } from '../account/ProLock'

type Names = { name: (id: number) => string; isLand: (id: number) => boolean }

/**
 * A game turn by turn, as you saw it: your hand, both battlefields,
 * graveyards and exile at the end of each turn, what happened, and the play
 * flags for that turn. The opponent's hand is a count: nothing hidden is shown.
 */
export function ReplayView({ replay, flagLimit = Infinity }: { replay: GameReplay; flagLimit?: number }) {
  const cards = useCards()
  const names: Names = useMemo(
    () => ({
      name: (id: number) => cards.byId(id)?.name ?? `Card #${id}`,
      isLand: (id: number) => {
        const c = cards.byId(id)
        return c ? cardType(c.typeLine) === 'land' : false
      },
    }),
    [cards],
  )
  const allFlags = useMemo(() => playFlags(replay, names), [replay, names])
  // Free: the count and the first flag(s) written out; Pro: all of them.
  const flags = allFlags.slice(0, flagLimit)
  const hidden = allFlags.length - flags.length
  const [i, setI] = useState(0)
  const turns = replay.turns
  if (!turns.length) return null
  const t = turns[Math.min(i, turns.length - 1)]
  const mineIndex = turns.slice(0, i + 1).filter((x) => x.mine).length
  const here = flags.filter((f) => f.turn === t.turn)
  // The last turn ends with how the game ended (a concession often has no other trace).
  const last = i >= turns.length - 1
  const r = replay.result
  const ending = last && r ? endingText(r) : null
  const go = (turn: number) => setI(Math.max(0, turns.findIndex((x) => x.turn === turn)))

  return (
    <div className="panel-card replay" data-testid="replay">
      <h2 className="panel-card__h">Replay</h2>
      <p className="muted replay__lede">
        {replay.onPlay == null ? '' : replay.onPlay ? 'On the play' : 'On the draw'}
        {replay.mulligans ? ` · mulliganed to ${7 - replay.mulligans}` : ' · kept seven'}
        {replay.oppMulligans ? ` · they mulliganed to ${7 - replay.oppMulligans}` : ''}
        {' · opening hand: '}
        {replay.openingHand.length ? <CardList ids={replay.openingHand} names={names} inline /> : 'not in the log'}
      </p>

      {allFlags.length > 0 && (
        <div className="replay__flags">
          <h3 className="matchp__h3">Worth a look <span className="muted num">{allFlags.length}</span></h3>
          <ul aria-label="Play flags">
            {flags.map((f, k) => (
              <li key={k} className={`flag flag--${f.tone}`}>
                <button type="button" className="flag__turn num" onClick={() => go(f.turn)} aria-label={`Go to turn ${f.turn}`}>T{f.turn}</button>
                <span>{f.text}</span>
              </li>
            ))}
          </ul>
          {hidden > 0 && <ProLock compact title={`${hidden} more ${hidden === 1 ? 'flag' : 'flags'} in this game`}>Every play flag, on every game, is part of Pro.</ProLock>}
        </div>
      )}

      <div className="replay__nav" role="group" aria-label="Turn">
        <button type="button" className="chip chip--sm" aria-label="Previous turn" disabled={i === 0} onClick={() => setI(i - 1)}>‹</button>
        <input type="range" min={0} max={turns.length - 1} value={i} onChange={(e) => setI(Number(e.target.value))} aria-label="Turn" aria-valuetext={`Turn ${t.turn}`} />
        <button type="button" className="chip chip--sm" aria-label="Next turn" disabled={i >= turns.length - 1} onClick={() => setI(i + 1)}>›</button>
        <p className="replay__where" aria-live="polite">
          <strong>Turn {t.turn}</strong> · {t.mine ? `your turn (your ${ordinal(mineIndex)})` : 'their turn'}
          <span className="num replay__life"> · life {t.life[0]} – {t.life[1]}</span>
        </p>
      </div>

      {here.length > 0 && (
        <ul className="replay__here" aria-label="Flags this turn">
          {here.map((f, k) => <li key={k} className={`flag flag--${f.tone}`}>{f.text}</li>)}
        </ul>
      )}

      <div className="replay__grid">
        <section aria-label="What happened">
          <h3 className="replay__h">What happened</h3>
          {t.events.length || ending ? (
            <ol className="replay__events">
              {t.events.map((e, k) => <li key={k}><EventLine e={e} names={names} /></li>)}
              {ending && <li className={`replay__end replay__end--${replay.result?.won ? 'w' : 'l'}`}>{ending}</li>}
            </ol>
          ) : <p className="muted">Nothing logged this turn.</p>}
        </section>
        <section aria-label="Your hand">
          <h3 className="replay__h">Your hand <span className="muted num">{t.hand.length}</span></h3>
          {t.hand.length ? <CardList ids={t.hand} names={names} /> : <p className="muted">Empty</p>}
          <p className="muted replay__small">Their hand: <span className="num">{t.oppHand}</span> {t.oppHand === 1 ? 'card' : 'cards'} · libraries <span className="num">{t.library[0]}</span> / <span className="num">{t.library[1]}</span></p>
        </section>
        <Board title="Your battlefield" cards={t.battlefield[0]} names={names} />
        <Board title="Their battlefield" cards={t.battlefield[1]} names={names} />
        <Piles t={t} names={names} />
      </div>
      <p className="muted replay__small">End of turn. Only what you could see: their hand is a count, libraries are counts.</p>
    </div>
  )
}

function endingText(r: NonNullable<GameReplay['result']>): string {
  if (r.won == null) return 'The game ended in a draw'
  if (r.reason === 'Concede') return r.won ? 'They conceded: you won' : 'You conceded'
  if (r.reason === 'Timeout') return r.won ? 'They ran out of time: you won' : 'You ran out of time'
  return r.won ? 'You won the game' : 'They won the game'
}

const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`

function CardList({ ids, names, inline }: { ids: number[]; names: Names; inline?: boolean }) {
  // Same card twice reads "Forest ×2".
  const counts = new Map<number, number>()
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1)
  const items = [...counts].sort((a, b) => Number(names.isLand(a[0])) - Number(names.isLand(b[0])))
  if (inline) return <>{items.map(([id, n], k) => <span key={id}>{k ? ', ' : ''}<CardName name={names.name(id)} grpId={id} />{n > 1 ? ` ×${n}` : ''}</span>)}</>
  return (
    <ul className="replay__cards">
      {items.map(([id, n]) => <li key={id}><CardName name={names.name(id)} grpId={id} />{n > 1 && <span className="muted num"> ×{n}</span>}</li>)}
    </ul>
  )
}

function Board({ title, cards, names }: { title: string; cards: ReplayCard[]; names: Names }) {
  const lands = cards.filter((c) => c.land)
  const others = cards.filter((c) => !c.land)
  const untapped = lands.filter((c) => !c.tapped).length
  return (
    <section aria-label={title}>
      <h3 className="replay__h">{title}</h3>
      {others.length ? (
        <ul className="replay__cards">
          {others.map((c, k) => (
            <li key={k} className={c.tapped ? 'is-tapped' : ''}>
              {c.token ? <span>{names.name(c.grpId).startsWith('Card #') ? 'Token' : `${names.name(c.grpId)} (token)`}</span> : <CardName name={names.name(c.grpId)} grpId={c.grpId} />}
              {c.tapped && <span className="muted"> · tapped</span>}
            </li>
          ))}
        </ul>
      ) : <p className="muted">No creatures or other permanents</p>}
      <p className="muted replay__small">
        <span className="num">{lands.length}</span> {lands.length === 1 ? 'land' : 'lands'}{lands.length ? <> (<span className="num">{untapped}</span> untapped): <CardList ids={lands.map((c) => c.grpId)} names={names} inline /></> : ''}
      </p>
    </section>
  )
}

function Piles({ t, names }: { t: ReplayTurn; names: Names }) {
  const piles: [string, number[]][] = [['Your graveyard', t.graveyard[0]], ['Their graveyard', t.graveyard[1]], ['Your exile', t.exile[0]], ['Their exile', t.exile[1]]]
  return (
    <section aria-label="Graveyards and exile" className="replay__piles">
      <h3 className="replay__h">Graveyards and exile</h3>
      {piles.map(([label, ids]) => (
        <details key={label}>
          <summary>{label} <span className="muted num">{ids.length}</span></summary>
          {ids.length ? <CardList ids={ids} names={names} /> : <p className="muted">Empty</p>}
        </details>
      ))}
    </section>
  )
}

function EventLine({ e, names }: { e: ReplayEvent; names: Names }) {
  const you = e.who === 'me'
  const card = (id?: number) => (id != null ? <CardName name={names.name(id)} grpId={id} /> : <>a card</>)
  switch (e.kind) {
    case 'draw':
      return you ? <>You drew {card(e.grpId)}</> : <>They drew a card</>
    case 'land':
      return <>{you ? 'You' : 'They'} played {card(e.grpId)}</>
    case 'cast':
      return <>{you ? 'You' : 'They'} cast {card(e.grpId)}</>
    case 'discard':
      return <>{you ? 'You' : 'They'} discarded {card(e.grpId)}</>
    case 'removed': {
      const how = { Destroy: 'destroyed', Exile: 'exiled', Sacrifice: 'sacrificed', Countered: 'countered', SBA_Damage: 'died to damage', SBA_ZeroToughness: 'died (0 toughness)', SBA_Deathtouch: 'died to deathtouch' }[e.how] ?? 'removed'
      return <>{you ? 'Your' : 'Their'} {card(e.grpId)} {how === 'died to damage' || how.startsWith('died') ? how : `was ${how}`}{e.by != null ? <> by {card(e.by)}</> : null}</>
    }
    case 'damage':
      return <>{you ? 'You took' : 'They took'} <span className="num">{e.amount}</span>{e.by != null ? <> from {card(e.by)}</> : null}</>
  }
}
