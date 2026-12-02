import { useMemo, type ReactNode } from 'react'
import { CardName } from '../../components/CardName'
import { openingHandText } from '../../core/analysis/matchReport'
import { cardType } from '../../core/cards/cardInfo'
import type { GameReplay, ReplayEvent, ReplayTurn } from '../../core/log/gameLog'
import { useCards } from '../../core/services/appServices'
import { pairedTurn } from '../../core/models'

type Names = { name: (id: number) => string; isLand: (id: number) => boolean }

/**
 * The game as a short story, one line per turn: what each side played and
 * cast, what died, the damage, and life after the turn. Only what happened:
 * no advice or flags here (user, 2026-12-02). Nothing hidden is shown.
 */
export function ReplayView({ replay }: { replay: GameReplay }) {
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
  const turns = replay.turns
  const keptLands = replay.openingHand.filter((id) => names.isLand(id)).length
  if (!turns.length) return null
  const r = replay.result
  const lastTurn = turns[turns.length - 1].turn

  return (
    <div className="panel-card replay" data-testid="replay">
      <h2 className="panel-card__h">Play by play</h2>
      <p className="muted replay__lede">
        {replay.onPlay == null ? 'Turn by turn' : replay.onPlay ? 'You were on the play' : 'You were on the draw'}
      </p>

      {/* Before turn 1: the mulligans and the hand you kept. */}
      {/* Only when the log has it: no hand and no mulligan recorded shouldn't read as "Kept 7". */}
      {(replay.openingHand.length > 0 || replay.mulligans > 0 || replay.oppMulligans > 0) && (
      <div className="pbp__turn is-mine pbp__open" data-testid="opening-hand">
        <span className="pbp__t">Opening hand</span>
        <div className="pbp__body">
          <p className="pbp__what">
            {openingHandText(replay.mulligans ?? 0, replay.oppMulligans ?? 0)}
            {replay.openingHand.length > 0 && <> · {keptLands} {keptLands === 1 ? 'land' : 'lands'}: <Cards ids={replay.openingHand} names={names} /></>}
          </p>
        </div>
        <span />
      </div>
      )}
      <ol className="pbp" aria-label="Play by play">
        {turns.map((t) => {
          const ending = t.turn === lastTurn && r ? endingText(r) : null
          const story = summary(t, names)
          return (
            <li key={t.turn} className={`pbp__turn ${t.mine ? 'is-mine' : 'is-theirs'}`}>
              <span className="pbp__t">Turn <span className="num">{pairedTurn(t.turn)}</span> · {t.mine ? 'You' : 'Them'}</span>
              <div className="pbp__body">
                <p className="pbp__what">{story.length ? story.map((s, k) => <span key={k}>{k ? ' · ' : ''}{s}</span>) : <span className="muted">No plays</span>}</p>
                {ending && <p className={`pbp__end ${r?.won ? 'is-w' : 'is-l'}`}>{ending}</p>}
              </div>
              <span className="pbp__life num" title="Life after the turn: you – them">{t.life[0]}–{t.life[1]}</span>
            </li>
          )
        })}
      </ol>
      <p className="muted replay__small">Only what you could see: their hand and both libraries stay hidden. Life after each turn, yours first.</p>
    </div>
  )
}

function Cards({ ids, names }: { ids: number[]; names: Names }) {
  const counts = new Map<number, number>()
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1)
  return <>{[...counts].map(([id, n], k) => <span key={id}>{k ? ', ' : ''}<CardName name={names.name(id)} grpId={id} />{n > 1 ? ` ×${n}` : ''}</span>)}</>
}

/** A turn in a few phrases: lands and spells per side, what was removed, the damage. Draws are left out. */
function summary(t: ReplayTurn, names: Names): ReactNode[] {
  const out: ReactNode[] = []
  const card = (id?: number) => (id != null ? <CardName name={names.name(id)} grpId={id} /> : 'a card')
  const list = (ids: (number | undefined)[]) => ids.map((id, k) => <span key={k}>{k ? (k === ids.length - 1 ? ' and ' : ', ') : ''}{card(id)}</span>)
  for (const who of [t.mine ? 'me' : 'opp', t.mine ? 'opp' : 'me'] as const) {
    const ev = t.events.filter((e) => e.who === who)
    const lands = ev.filter((e) => e.kind === 'land').map((e) => (e as { grpId?: number }).grpId)
    const casts = ev.filter((e) => e.kind === 'cast').map((e) => (e as { grpId?: number }).grpId)
    const discards = ev.filter((e) => e.kind === 'discard').map((e) => (e as { grpId?: number }).grpId)
    const subject = who === 'me' ? 'You' : 'They'
    if (lands.length || casts.length) {
      out.push(<>{subject} {lands.length ? <>played {list(lands)}</> : null}{lands.length && casts.length ? ' and ' : ''}{casts.length ? <>cast {list(casts)}</> : null}</>)
    }
    if (discards.length) out.push(<>{subject} discarded {list(discards)}</>)
  }
  // Combat: who attacked, and who blocked whom.
  if (t.combat) {
    for (const who of ['me', 'opp'] as const) {
      const att = t.combat.attackers.filter((a) => a.side === who).map((a) => a.grpId)
      if (!att.length) continue
      const blocks = t.combat.blocks.filter((b) => b.side !== who)
      out.push(<>{who === 'me' ? 'You' : 'They'} attacked with {list(att)}{blocks.length ? <>; {who === 'me' ? 'they' : 'you'} blocked with {list(blocks.map((b) => b.grpId))}</> : null}</>)
    }
  }
  for (const e of t.events) {
    if (e.kind !== 'removed') continue
    const how = ({ Destroy: 'was destroyed', Exile: 'was exiled', Sacrifice: 'was sacrificed', Countered: 'was countered', SBA_Damage: 'died', SBA_ZeroToughness: 'died', SBA_Deathtouch: 'died' } as Record<string, string>)[e.how] ?? 'was removed'
    out.push(<>{e.who === 'me' ? 'Your' : 'Their'} {card(e.grpId)} {how}{e.by != null ? <> to {card(e.by)}</> : null}</>)
  }
  // Damage to each player, added up for the turn.
  for (const who of ['opp', 'me'] as const) {
    const total = t.events.reduce((n, e: ReplayEvent) => n + (e.kind === 'damage' && e.who === who ? e.amount : 0), 0)
    if (total) out.push(<>{who === 'me' ? 'You took' : 'They took'} <span className="num">{total}</span></>)
  }
  return out
}

function endingText(r: NonNullable<GameReplay['result']>): string {
  if (r.won == null) return 'The game ended in a draw'
  if (r.reason === 'Concede') return r.won ? 'They conceded: you won' : 'You conceded'
  if (r.reason === 'Timeout') return r.won ? 'They ran out of time: you won' : 'You ran out of time'
  return r.won ? 'You won the game' : 'They won the game'
}
