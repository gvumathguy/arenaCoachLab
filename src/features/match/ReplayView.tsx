import { useMemo, type ReactNode } from 'react'
import { CardName } from '../../components/CardName'
import { playFlags, type PlayFlag } from '../../core/analysis/playFlags'
import { openingHandText } from '../../core/analysis/matchReport'
import { cardType } from '../../core/cards/cardInfo'
import type { GameReplay, ReplayEvent, ReplayTurn } from '../../core/log/gameLog'
import { useCards } from '../../core/services/appServices'
import { pairedTurn } from '../../core/models'
import { ProLock } from '../account/ProLock'
import type { DeckRole } from '../../core/analysis/deckRole'

type Names = { name: (id: number) => string; isLand: (id: number) => boolean; isInstant: (id: number) => boolean; hasFlash: (id: number) => boolean }

/**
 * The game as a short story, one line per turn: what each side played and
 * cast, what died, the damage, and life after the turn. Questionable plays and
 * keeps are highlighted on the turn they happened; a hand only appears when it
 * explains one (the land you didn't play). Nothing hidden is shown.
 */
export function ReplayView({ replay, flagLimit = Infinity, role, limited }: { replay: GameReplay; flagLimit?: number; role?: DeckRole; limited?: boolean }) {
  const cards = useCards()
  const names: Names = useMemo(
    () => ({
      name: (id: number) => cards.byId(id)?.name ?? `Card #${id}`,
      isLand: (id: number) => {
        const c = cards.byId(id)
        return c ? cardType(c.typeLine) === 'land' : false
      },
      // Instant timing: instants, and cards with flash (The Wandering Emperor).
      isInstant: (id: number) => /\bInstant\b/.test(cards.byId(id)?.typeLine ?? '') || !!cards.hasFlash?.(id),
      hasFlash: (id: number) => !!cards.hasFlash?.(id),
    }),
    [cards],
  )
  const allFlags = useMemo(() => playFlags(replay, names, { role, limited }), [replay, names, role, limited])
  // Free: the count and the first flag(s) written out; Pro: all of them.
  const shown = allFlags.slice(0, flagLimit)
  const hidden = allFlags.length - shown.length
  const turns = replay.turns
  const keepFlags = shown.filter((f) => f.kind === 'risky-keep')
  const keptLands = replay.openingHand.filter((id) => names.isLand(id)).length
  if (!turns.length) return null
  const r = replay.result
  const lastTurn = turns[turns.length - 1].turn

  return (
    <div className="panel-card replay" data-testid="replay">
      <h2 className="panel-card__h">Play by play</h2>
      <p className="muted replay__lede">
        {replay.onPlay == null ? 'Turn by turn' : replay.onPlay ? 'You were on the play' : 'You were on the draw'}
        {allFlags.length ? <> · <strong>{allFlags.length}</strong> {allFlags.length === 1 ? 'thing' : 'things'} worth a look</> : ' · nothing flagged'}
      </p>
      {hidden > 0 && <ProLock compact title={`${hidden} more ${hidden === 1 ? 'flag' : 'flags'} in this game`}>Every play flag, on every game, is part of Pro.</ProLock>}

      {/* Before turn 1: the mulligans and the hand you kept (a risky keep is flagged here). */}
      {/* Only when the log has it: no hand and no mulligan recorded shouldn't read as "Kept 7". */}
      {(replay.openingHand.length > 0 || replay.mulligans > 0 || replay.oppMulligans > 0) && (
      <div className={`pbp__turn is-mine pbp__open ${keepFlags.length ? 'is-flagged' : ''}`} data-testid="opening-hand">
        <span className="pbp__t">Opening hand</span>
        <div className="pbp__body">
          <p className="pbp__what">
            {openingHandText(replay.mulligans ?? 0, replay.oppMulligans ?? 0)}
            {replay.openingHand.length > 0 && <> · {keptLands} {keptLands === 1 ? 'land' : 'lands'}: <Cards ids={replay.openingHand} names={names} /></>}
          </p>
          {keepFlags.map((f, k) => <Flag key={k} f={f} hand={[]} names={names} />)}
        </div>
        <span />
      </div>
      )}
      <ol className="pbp" aria-label="Play by play">
        {turns.map((t) => {
          const flags = shown.filter((f) => f.turn === t.turn && f.kind !== 'risky-keep')
          const ending = t.turn === lastTurn && r ? endingText(r) : null
          const story = summary(t, names)
          return (
            <li key={t.turn} className={`pbp__turn ${t.mine ? 'is-mine' : 'is-theirs'} ${flags.length ? 'is-flagged' : ''}`}>
              <span className="pbp__t">Turn <span className="num">{pairedTurn(t.turn)}</span> · {t.mine ? 'You' : 'Them'}</span>
              <div className="pbp__body">
                <p className="pbp__what">{story.length ? story.map((s, k) => <span key={k}>{k ? ' · ' : ''}{s}</span>) : <span className="muted">No plays</span>}</p>
                {ending && <p className={`pbp__end ${r?.won ? 'is-w' : 'is-l'}`}>{ending}</p>}
                {flags.map((f, k) => <Flag key={k} f={f} hand={t.hand} names={names} />)}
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

/** A flag on its turn; a missed land drop shows the land that stayed in hand, a risky keep the hand kept. */
function Flag({ f, hand, names }: { f: PlayFlag; hand: number[]; names: Names }) {
  const show = f.kind === 'missed-land' ? hand.filter((id) => names.isLand(id)) : f.kind === 'risky-keep' ? hand : []
  return (
    <div className={`pbp__flag pbp__flag--${f.tone}`}>
      <span>{f.text}</span>
      {show.length > 0 && <span className="pbp__hand">{f.kind === 'risky-keep' ? 'Kept: ' : 'In hand: '}<Cards ids={show} names={names} /></span>}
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
