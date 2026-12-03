/**
 * Turn-by-turn games from Arena's GRE messages (Detailed Logs on): what the
 * live app's game_parser.dart reads, plus a replay of each turn as the player
 * saw it. Only what the player could know is kept: their own hand, both
 * battlefields, graveyards, exile, life and library counts, every card the
 * opponent showed. The opponent's hand is a count; libraries are counts.
 *
 * It also records what Arena offered the player when they had priority
 * (ActionsAvailableReq: a land to play, spells it marked castable), which is
 * what the play flags compare against. Pure; never throws on odd shapes.
 */

type Json = Record<string, unknown>
const isMap = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isStr = (v: unknown): v is string => typeof v === 'string'
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])
const map = (v: unknown): Json => (isMap(v) ? v : {})

export interface ReplayCard {
  grpId: number
  land?: boolean
  creature?: boolean
  tapped?: boolean
  token?: boolean
}

export type ReplayEvent =
  | { who: 'me' | 'opp'; kind: 'draw' | 'land' | 'cast' | 'discard'; grpId?: number }
  /** A card taken off the battlefield, the stack or the hand by the other side's card. */
  | { who: 'me' | 'opp'; kind: 'removed'; grpId?: number; how: string; by?: number }
  /** Damage to a player (`who` was hit). */
  | { who: 'me' | 'opp'; kind: 'damage'; amount: number; by?: number }

export interface ReplayTurn {
  /** Arena's turn number (both players' turns count). */
  turn: number
  /** The player's own turn. */
  mine: boolean
  /** End-of-turn state: [you, them]. */
  life: [number, number]
  hand: number[]
  oppHand: number
  library: [number, number]
  battlefield: [ReplayCard[], ReplayCard[]]
  graveyard: [number[], number[]]
  exile: [number[], number[]]
  events: ReplayEvent[]
  /**
   * Your turns, when the log shows Arena's offers: whether Arena offered a land
   * to play this turn, and what it marked castable the last time you had
   * priority in a main phase: `castable` the sorcery-speed spells, `instants`
   * the instants you could afford then (holding those is a plan, not a miss).
   */
  offered?: { land: boolean; castable: number[]; instants?: number[] }
  /** Combat this turn: who attacked, who blocked what, and on your turns which creatures Arena said could attack. */
  combat?: Combat
}

export interface Combat {
  attackers: { grpId: number; side: 'me' | 'opp' }[]
  /** Each blocker and the attackers (grpIds) it blocked. */
  blocks: { grpId: number; side: 'me' | 'opp'; blocking: number[] }[]
  /** Your turns: the creatures Arena offered as attackers (DeclareAttackersReq). */
  couldAttack?: number[]
}

export interface GameReplay {
  matchId: string
  gameNumber: number
  onPlay?: boolean
  mulligans: number
  oppMulligans: number
  openingHand: number[]
  openingLands: number
  turns: ReplayTurn[]
  /** How it ended: from the game-over state, or the match's result when that's the only record (a concession). */
  result?: { won: boolean | null; reason?: string }
}

/** One game: summary numbers plus its replay. */
export interface ArenaGame {
  matchId: string
  gameNumber: number
  seat: number
  /** Null when the game never finished in this log. */
  won: boolean | null
  complete: boolean
  endReason?: string
  onPlay?: boolean
  startedAt?: string
  endedAt?: string
  /** The 60/40/100 Arena connected with this game, or the client submitted for it after sideboarding. */
  deckCards: number[]
  /** The sideboard sent with that list (empty when the log gives none). */
  sideCards: number[]
  /** Arena's `gameInfo.matchWinCondition` (`MatchWinCondition_Best2of3`, `MatchWinCondition_SingleElimination`). */
  matchWinCondition?: string
  turns: number
  myTurns: number
  mulligans: number
  oppMulligans: number
  openingHand: number[]
  openingLands: number
  /** [turn, grpId] */
  drawn: [number, number][]
  cast: [number, number][]
  oppCast: [number, number][]
  landDrops: [number, number][]
  /** Opponent cards seen (public), distinct. */
  oppCards: number[]
  life: [number, number]
  replay: GameReplay
}

interface Obj {
  grp: number
  owner: number
  controller: number
  types: string[]
  tapped: boolean
  token: boolean
  ability: boolean
  visible: boolean
}
interface Zone {
  type: string
  owner?: number
  ids: number[]
}

class GameBuilder {
  turn = 0
  phase = ''
  startingSeat?: number
  life = new Map<number, number>()
  mulligans = new Map<number, number>()
  objects = new Map<number, Obj>()
  zones = new Map<number, Zone>()
  openingHand: number[] | null = null
  openingLands = 0
  turnOwner = new Map<number, number>()
  turnsOut = new Map<number, ReplayTurn>()
  seen = new Set<number>()
  revealed = new Set<number>()
  drawn: [number, number][] = []
  cast: [number, number][] = []
  oppCast: [number, number][] = []
  landDrops: [number, number][] = []
  result?: Json
  startedAt?: string
  endedAt?: string
  deckCards: number[] = []
  sideCards: number[] = []
  matchWinCondition?: string
  offersSeen = false
  // This turn's offers (your turns only).
  offerLand = false
  offerCastable: number[] = []
  offerInstants: number[] = []
  // This turn's combat, by instance id.
  attackers = new Map<number, { grpId: number; side: 'me' | 'opp' }>()
  blockers = new Map<number, { grpId: number; side: 'me' | 'opp'; attackerIds: number[] }>()
  couldAttack: number[] | null = null
  readonly matchId: string
  readonly gameNumber: number
  constructor(matchId: string, gameNumber: number) {
    this.matchId = matchId
    this.gameNumber = gameNumber
  }
}

/** Feeds GRE messages; `games()` returns every game so far (finished first, then any in progress). */
export class GameLogReader {
  private seat?: number
  private game?: GameBuilder
  private done: ArenaGame[] = []
  private lastDeck: number[] = []
  private lastSide: number[] = []
  /** Games already over: Arena repeats the game-over state (game complete, then match complete); later messages for them are ignored. */
  private finished = new Set<string>()

  /** One `greToClientEvent`; `at` is the log line's time. */
  gre(ev: unknown, at?: Date) {
    for (const raw of arr(map(ev).greToClientMessages)) {
      try {
        this.message(map(raw), at)
      } catch {
        /* skip a malformed message */
      }
    }
  }

  /**
   * A client-to-GRE message. Between games of a Bo3 the client answers Arena's
   * SubmitDeckReq with the deck it chose (ClientMessageType_SubmitDeckResp): that
   * list is the next game's deck. Anything else, or no cards, changes nothing.
   */
  client(ev: unknown) {
    try {
      const raw = map(ev).payload
      let payload: unknown = raw
      if (isStr(raw) && raw.trimStart().startsWith('{')) {
        try {
          payload = JSON.parse(raw)
        } catch {
          return
        }
      }
      const p = map(payload)
      if (p.type !== 'ClientMessageType_SubmitDeckResp') return
      const dc = arr(map(map(p.submitDeckResp).deck).deckCards).filter(isNum)
      if (!dc.length) return
      this.lastDeck = dc
      this.lastSide = arr(map(map(p.submitDeckResp).deck).sideboardCards).filter(isNum)
      // The next game may already have begun (no turn yet): it takes the new list too.
      if (this.game && this.game.gameNumber > 1 && this.game.turn === 0) {
        this.game.deckCards = dc
        this.game.sideCards = this.lastSide
      }
    } catch {
      /* skip a malformed message */
    }
  }

  games(): ArenaGame[] {
    const all = [...this.done]
    if (this.game && this.game.turn > 0) all.push(this.build(this.game))
    return dedupeGames(all)
  }

  private message(msg: Json, at?: Date) {
    const type = msg.type
    const seats = arr(msg.systemSeatIds).filter(isNum)
    if (type === 'GREMessageType_ConnectResp') {
      const dc = arr(map(map(msg.connectResp).deckMessage).deckCards).filter(isNum)
      if (dc.length) {
        this.lastDeck = dc
        this.lastSide = arr(map(map(msg.connectResp).deckMessage).sideboardCards).filter(isNum)
      }
      if (seats.length === 1) this.seat = seats[0]
      return
    }
    if (type === 'GREMessageType_ActionsAvailableReq') {
      this.offers(map(msg.actionsAvailableReq))
      return
    }
    if (type === 'GREMessageType_DeclareAttackersReq') {
      // Arena asks you to attack and lists the creatures that can.
      const g = this.game
      const req = map(msg.declareAttackersReq)
      if (g && !g.result && g.turnOwner.get(g.turn) === this.me()) {
        const ids = [...arr(req.qualifiedAttackers), ...arr(req.attackers)].map((a) => map(a).attackerInstanceId).filter(isNum)
        g.couldAttack = [...new Set(ids.map((id) => g.objects.get(id)?.grp).filter(isNum))]
      }
      return
    }
    if (type !== 'GREMessageType_GameStateMessage' && type !== 'GREMessageType_QueuedGameStateMessage') return
    if (seats.length === 1) this.seat = seats[0]
    const gsm = map(msg.gameStateMessage)
    const info = map(gsm.gameInfo)
    const mid = isStr(info.matchID) ? info.matchID : this.game?.matchId
    const gnum = isNum(info.gameNumber) ? info.gameNumber : (this.game?.gameNumber ?? 1)
    if (!mid) return
    if (this.finished.has(`${mid}#${gnum}`)) return
    const winCondition = isStr(info.matchWinCondition) ? info.matchWinCondition : undefined
    if (!this.game || this.game.matchId !== mid || this.game.gameNumber !== gnum) {
      if (this.game && this.game.turn > 0 && !this.game.result) this.done.push(this.build(this.game))
      this.game = new GameBuilder(mid, gnum)
      this.game.startedAt = at?.toISOString()
      this.game.deckCards = this.lastDeck
      this.game.sideCards = this.lastSide
    }
    if (winCondition) this.game.matchWinCondition = winCondition
    this.state(this.game, gsm, info, at)
  }

  private me = () => this.seat ?? 1
  private opp = () => (this.me() === 1 ? 2 : 1)

  /** What Arena offered while the player had priority (only their own requests are logged). */
  private offers(req: Json) {
    const g = this.game
    if (!g || g.result || g.turnOwner.get(g.turn) !== this.me()) return
    g.offersSeen = true
    const actions = arr(req.actions).map(map)
    if (actions.some((a) => a.actionType === 'ActionType_Play')) g.offerLand = true
    if (g.phase === 'Phase_Main1' || g.phase === 'Phase_Main2') {
      const castable = new Set<number>()
      const instants = new Set<number>()
      for (const a of actions) {
        if (a.actionType !== 'ActionType_Cast' || !isNum(a.grpId)) continue
        const o = isNum(a.instanceId) ? g.objects.get(a.instanceId) : undefined
        if (o?.types.includes('CardType_Instant')) instants.add(a.grpId)
        else castable.add(a.grpId)
      }
      g.offerCastable = [...castable]
      g.offerInstants = [...instants]
    }
  }

  private state(g: GameBuilder, gsm: Json, info: Json, at?: Date) {
    const me = this.me()
    const ti = map(gsm.turnInfo)
    if (isNum(ti.turnNumber) && ti.turnNumber > 0) {
      if (ti.turnNumber !== g.turn) this.closeTurn(g)
      g.turn = ti.turnNumber
    }
    // Real logs often send the active player without repeating the turn number.
    if (g.turn > 0 && isNum(ti.activePlayer)) {
      g.turnOwner.set(g.turn, ti.activePlayer)
      if (g.startingSeat == null && g.turn === 1) g.startingSeat = ti.activePlayer
    }
    if (isStr(ti.phase)) g.phase = ti.phase

    for (const id of arr(gsm.diffDeletedInstanceIds)) if (isNum(id)) g.objects.delete(id)
    for (const raw of arr(gsm.gameObjects)) {
      const o = map(raw)
      if (!isNum(o.instanceId)) continue
      const t = o.type
      if (t === 'GameObjectType_Ability') {
        const src = isNum(o.parentId) ? g.objects.get(o.parentId) : undefined
        const grp = isNum(o.objectSourceGrpId) ? o.objectSourceGrpId : src?.grp
        if (grp != null) g.objects.set(o.instanceId, { grp, owner: isNum(o.controllerSeatId) ? o.controllerSeatId : (src?.owner ?? 0), controller: src?.controller ?? 0, types: [], tapped: false, token: false, ability: true, visible: true })
        continue
      }
      if (t !== 'GameObjectType_Card' && t !== 'GameObjectType_SplitCard' && t !== 'GameObjectType_Token') continue
      const grp = isNum(o.overlayGrpId) && o.overlayGrpId ? o.overlayGrpId : o.grpId
      if (!isNum(grp) || !grp) continue
      const owner = isNum(o.ownerSeatId) ? o.ownerSeatId : 0
      const visible = owner === me || o.visibility === 'Visibility_Public'
      g.objects.set(o.instanceId, {
        grp,
        owner,
        controller: isNum(o.controllerSeatId) ? o.controllerSeatId : owner,
        types: arr(o.cardTypes).filter(isStr),
        tapped: o.isTapped === true,
        token: t === 'GameObjectType_Token',
        ability: false,
        visible,
      })
      if (owner && owner !== me && o.visibility === 'Visibility_Public' && t !== 'GameObjectType_Token') g.revealed.add(grp)
      // Combat: an attacking creature carries an attack state; a blocker a block state and the attackers it blocks.
      const side = (isNum(o.controllerSeatId) ? o.controllerSeatId : owner) === me ? 'me' : 'opp'
      if (isStr(o.attackState) && /Attacking|Declared/.test(o.attackState)) g.attackers.set(o.instanceId, { grpId: grp, side })
      const blocking = arr(map(o.blockInfo).attackerIds).filter(isNum)
      if (isStr(o.blockState) && /Blocking|Declared/.test(o.blockState) && !/Blocked/.test(o.blockState) && blocking.length) {
        g.blockers.set(o.instanceId, { grpId: grp, side, attackerIds: blocking })
      }
    }

    for (const raw of arr(gsm.players)) {
      const p = map(raw)
      const s = p.systemSeatNumber
      if (!isNum(s)) continue
      if (isNum(p.lifeTotal)) g.life.set(s, p.lifeTotal)
      if (isNum(p.mulliganCount) && p.mulliganCount > (g.mulligans.get(s) ?? 0)) g.mulligans.set(s, p.mulliganCount)
    }

    for (const raw of arr(gsm.zones)) {
      const z = map(raw)
      if (!isNum(z.zoneId) || !isStr(z.type)) continue
      g.zones.set(z.zoneId, { type: z.type, owner: isNum(z.ownerSeatId) ? z.ownerSeatId : undefined, ids: arr(z.objectInstanceIds).filter(isNum) })
    }

    if (!g.openingHand && g.turn === 1 && ti.phase === 'Phase_Beginning') {
      const hand = this.zoneCards(g, 'ZoneType_Hand', me)
      g.openingHand = hand.map((o) => o.grp)
      g.openingLands = hand.filter((o) => o.types.includes('CardType_Land')).length
    }

    for (const raw of arr(gsm.annotations)) this.annotation(g, map(raw))

    if (g.turn > 0) g.turnsOut.set(g.turn, this.snapshot(g))

    if (info.stage === 'GameStage_GameOver' && !g.result) {
      const results = arr(info.results).map(map).filter((r) => r.scope === 'MatchScope_Game')
      if (results.length) {
        g.result = results[results.length - 1]
        g.endedAt = at?.toISOString()
        this.closeTurn(g)
        this.done.push(this.build(g))
        this.finished.add(`${g.matchId}#${g.gameNumber}`)
        this.game = undefined
      }
    }
  }

  private zoneCards(g: GameBuilder, type: string, owner?: number): Obj[] {
    const out: Obj[] = []
    for (const z of g.zones.values()) {
      if (z.type !== type || (owner != null && z.owner != null && z.owner !== owner)) continue
      for (const id of z.ids) {
        const o = g.objects.get(id)
        if (o && !o.ability && (owner == null || o.owner === owner || z.type === 'ZoneType_Battlefield')) out.push(o)
      }
    }
    return out
  }

  private annotation(g: GameBuilder, a: Json) {
    const types = arr(a.type)
    const transfer = types.includes('AnnotationType_ZoneTransfer')
    const damage = types.includes('AnnotationType_DamageDealt')
    if (!transfer && !damage) return
    if (isNum(a.id)) {
      if (g.seen.has(a.id)) return
      g.seen.add(a.id)
    }
    const details: Record<string, unknown> = {}
    for (const d of arr(a.details).map(map)) {
      const vs = arr(d.valueString)
      const vi = arr(d.valueInt32)
      details[String(d.key)] = vs.length ? vs[0] : vi.length ? vi[0] : undefined
    }
    const me = this.me()
    const who = (seat: number) => (seat === me ? 'me' : 'opp') as 'me' | 'opp'
    const source = isNum(a.affectorId) ? g.objects.get(a.affectorId) : undefined
    const affected = arr(a.affectedIds).filter(isNum)
    const turn = this.current(g)
    if (damage) {
      for (const target of affected) {
        if (target !== 1 && target !== 2) continue
        const amount = isNum(details.damage) ? details.damage : 0
        if (amount > 0) turn.events.push({ who: who(target), kind: 'damage', amount, by: source?.grp })
      }
      return
    }
    const cat = details.category
    for (const iid of affected) {
      const o = g.objects.get(iid)
      if (!o) continue
      const w = who(o.owner)
      const grp = o.visible ? o.grp : undefined
      if (cat === 'Draw') {
        if (w === 'me') g.drawn.push([g.turn, o.grp])
        turn.events.push({ who: w, kind: 'draw', grpId: w === 'me' ? o.grp : undefined })
      } else if (cat === 'PlayLand') {
        if (w === 'me') g.landDrops.push([g.turn, o.grp])
        turn.events.push({ who: w, kind: 'land', grpId: o.grp })
        if (w === 'me') this.staleOffers(g)
      } else if (cat === 'CastSpell') {
        ;(w === 'me' ? g.cast : g.oppCast).push([g.turn, o.grp])
        turn.events.push({ who: w, kind: 'cast', grpId: o.grp })
        if (w === 'me') this.staleOffers(g)
      } else if (cat === 'Discard') {
        turn.events.push({ who: w, kind: 'discard', grpId: grp })
      } else if (isStr(cat) && ['Destroy', 'Exile', 'Sacrifice', 'Countered', 'SBA_Damage', 'SBA_ZeroToughness', 'SBA_Deathtouch'].includes(cat)) {
        const from = isNum(details.zone_src) ? g.zones.get(details.zone_src)?.type : undefined
        if (from && !['ZoneType_Battlefield', 'ZoneType_Stack', 'ZoneType_Hand'].includes(from)) continue
        turn.events.push({ who: w, kind: 'removed', grpId: grp, how: cat, by: source && source.owner !== o.owner ? source.grp : undefined })
      }
    }
  }

  /**
   * You acted after Arena's last offer (cast a spell, played a land): that offer
   * no longer says what you could do when you passed (the card is gone, the mana
   * spent). Only a later offer counts; Arena sends none when nothing is left.
   */
  private staleOffers(g: GameBuilder) {
    if (g.turnOwner.get(g.turn) !== this.me()) return
    g.offerCastable = []
    g.offerInstants = []
  }

  /** The replay entry for the turn in progress (created on first use). */
  private current(g: GameBuilder): ReplayTurn {
    // Before turn 1 (opening hand, mulligans): no replay row; the events go nowhere.
    if (g.turn <= 0) return this.snapshot(g)
    let t = g.turnsOut.get(g.turn)
    if (!t) {
      t = this.snapshot(g)
      g.turnsOut.set(g.turn, t)
    }
    return t
  }

  private snapshot(g: GameBuilder): ReplayTurn {
    const me = this.me()
    const opp = this.opp()
    const prev = g.turnsOut.get(g.turn)
    const card = (o: Obj): ReplayCard => ({ grpId: o.grp, ...(o.types.includes('CardType_Land') ? { land: true } : {}), ...(o.types.includes('CardType_Creature') ? { creature: true } : {}), ...(o.tapped ? { tapped: true } : {}), ...(o.token ? { token: true } : {}) })
    const bf = this.zoneCards(g, 'ZoneType_Battlefield')
    const pile = (type: string, seat: number) => this.zoneCards(g, type, seat).filter((o) => o.visible && !o.token).map((o) => o.grp)
    const count = (type: string, seat: number) => {
      for (const z of g.zones.values()) if (z.type === type && z.owner === seat) return z.ids.length
      return 0
    }
    return {
      turn: g.turn,
      mine: g.turnOwner.get(g.turn) === me,
      life: [g.life.get(me) ?? 20, g.life.get(opp) ?? 20],
      hand: this.zoneCards(g, 'ZoneType_Hand', me).map((o) => o.grp),
      oppHand: count('ZoneType_Hand', opp),
      library: [count('ZoneType_Library', me), count('ZoneType_Library', opp)],
      battlefield: [bf.filter((o) => o.controller === me).map(card), bf.filter((o) => o.controller !== me && o.visible).map(card)],
      graveyard: [pile('ZoneType_Graveyard', me), pile('ZoneType_Graveyard', opp)],
      exile: [pile('ZoneType_Exile', me), pile('ZoneType_Exile', opp)],
      events: prev?.events ?? [],
      ...(prev?.offered ? { offered: prev.offered } : {}),
      ...(this.combatOf(g) ? { combat: this.combatOf(g) } : {}),
    }
  }

  /** This turn's combat so far, or undefined when nothing happened and no attack was offered. */
  private combatOf(g: GameBuilder): Combat | undefined {
    if (!g.attackers.size && !g.blockers.size && !g.couldAttack) return undefined
    return {
      attackers: [...g.attackers.values()],
      blocks: [...g.blockers.values()].map((b) => ({ grpId: b.grpId, side: b.side, blocking: b.attackerIds.map((id) => g.attackers.get(id)?.grpId ?? g.objects.get(id)?.grp).filter(isNum) })),
      ...(g.couldAttack ? { couldAttack: g.couldAttack } : {}),
    }
  }

  /** Files this turn's offers and combat on its replay entry, then clears them for the next turn. */
  private closeTurn(g: GameBuilder) {
    if (g.turn > 0 && g.offersSeen && g.turnOwner.get(g.turn) === this.me()) {
      const t = this.current(g)
      t.offered = { land: g.offerLand, castable: g.offerCastable, instants: g.offerInstants }
    }
    if (g.turn > 0) {
      const c = this.combatOf(g)
      if (c) this.current(g).combat = c
    }
    g.offerLand = false
    g.offerCastable = []
    g.offerInstants = []
    g.attackers.clear()
    g.blockers.clear()
    g.couldAttack = null
  }

  private build(g: GameBuilder): ArenaGame {
    const me = this.me()
    const opp = this.opp()
    // A draw: ResultType_Draw, or winningTeamId 0 (no team won).
    const draw = !!g.result && (g.result.result === 'ResultType_Draw' || g.result.winningTeamId === 0)
    const winner = g.result && !draw && isNum(g.result.winningTeamId) ? g.result.winningTeamId : undefined
    const reason = g.result && isStr(g.result.reason) ? g.result.reason.replace('ResultReason_', '') : undefined
    const turns = [...g.turnsOut.values()].sort((a, b) => a.turn - b.turn)
    const onPlay = g.startingSeat != null ? g.startingSeat === me : undefined
    const replay: GameReplay = {
      matchId: g.matchId,
      gameNumber: g.gameNumber,
      onPlay,
      mulligans: g.mulligans.get(me) ?? 0,
      oppMulligans: g.mulligans.get(opp) ?? 0,
      openingHand: g.openingHand ?? [],
      openingLands: g.openingLands,
      turns,
      ...(g.result ? { result: { won: winner == null ? null : winner === me, ...(reason ? { reason } : {}) } } : {}),
    }
    return {
      matchId: g.matchId,
      gameNumber: g.gameNumber,
      seat: me,
      won: g.result ? (winner == null ? null : winner === me) : null,
      complete: !!g.result,
      endReason: reason || undefined,
      onPlay,
      startedAt: g.startedAt,
      endedAt: g.endedAt,
      deckCards: g.deckCards,
      sideCards: g.sideCards,
      ...(g.matchWinCondition ? { matchWinCondition: g.matchWinCondition } : {}),
      turns: g.turn,
      myTurns: turns.filter((t) => t.mine).length,
      mulligans: replay.mulligans,
      oppMulligans: replay.oppMulligans,
      openingHand: replay.openingHand,
      openingLands: g.openingLands,
      drawn: g.drawn,
      cast: g.cast,
      oppCast: g.oppCast,
      landDrops: g.landDrops,
      oppCards: [...g.revealed].sort((a, b) => a - b),
      life: [g.life.get(me) ?? 20, g.life.get(opp) ?? 20],
      replay,
    }
  }
}

/** One copy per game (match and game number): a finished one over one cut short, then the one with more turns. */
export function dedupeGames(games: readonly ArenaGame[]): ArenaGame[] {
  const by = new Map<string, ArenaGame>()
  for (const g of games) {
    const k = `${g.matchId}#${g.gameNumber}`
    const old = by.get(k)
    if (!old || better(g, old)) by.set(k, g)
  }
  return [...by.values()]
}
const better = (a: ArenaGame, b: ArenaGame) => (a.complete !== b.complete ? a.complete : a.replay.turns.length > b.replay.turns.length || (a.replay.turns.length === b.replay.turns.length && a.turns > b.turns))
