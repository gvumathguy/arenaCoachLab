import { nowMs } from '../clock'
import { sanitize } from '../coachQuota'
import { YOU_ID } from '../data/ladders'
import {
  clampLatePct, daysLateAt, entered, started, involves, isOver, latePenaltyAt, LADDER_FORMATS, ladderStandings, matchesThisWeek, MAX_PLAYERS_CAP,
  MAX_RUNNING_LADDERS, modBy, RANK_TIERS, rankAllows, READY_FOR_MS, runBy, runningLaddersOf, startRating, takesEntries, takesMatches, validScore, validScores,
} from '../ladders/rules'
import { decklistFormatAt, decklistProblems, decklistTextProblem, makeDecklist, mayChangeDecklist, mayReadDecklists, parseArenaDecklist } from '../ladders/decklist'
import type {
  Ladder, LadderAccess, LadderDecklist, LadderEntry, LadderMatch, LadderPhase, LadderPlayer, LadderRecord, LadderScoring, LadderSettings, LadderStatus, ManaColor, RankTier,
} from '../models'
import { Listeners } from './listeners'

export { YOU_ID }

/** A ladder action that isn't allowed, in the live app's words. */
export class LadderError extends Error {}

/** Where ladders are saved (the app: localStorage). */
export interface LadderStore {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export const LADDERS_KEY = 'acl-ladders-v1'
const VERSION = 1

/** What the organizer sets when creating or editing a ladder. */
export interface LadderInput {
  name: string
  season?: string
  description?: string
  format?: string
  phases?: LadderPhase[]
  bestOf?: 1 | 3
  access?: LadderAccess
  scoring?: LadderScoring
  maxPlayers?: number
  startsAt?: string
  endsAt?: string
  joinBy?: string | null
  minRank?: RankTier | null
  maxPerOpponentWeek?: number
  latePenaltyPct?: number
  requireLog?: boolean
  requireDecklist?: boolean
  decklistsPublic?: boolean
}
export type LadderEdit = Partial<Omit<LadderInput, 'startsAt'>>

export interface ReportInput {
  opponentId: string
  winnerId: string
  score: string
  /** From the Arena log: the match's id and when it was played. */
  arenaMatchId?: string
  playedAt?: string
}

export interface LadderService {
  /** Every ladder, players with their standings (the same array until something changes). */
  list(): Ladder[]
  get(id: string): Ladder | undefined
  player(ladderId: string, playerId: string): LadderPlayer | undefined
  /** Admins and Organizers create ladders, at most 2 running at once (admins aside). */
  canCreate(): boolean
  /** Has the role to create (admin or Organizer), whatever the running limit: shows Create ladder. */
  mayCreate(): boolean
  /** Creates a ladder with you on it; resolves to its id. */
  create(input: LadderInput): Promise<string>
  update(id: string, edit: LadderEdit): Promise<void>
  setStatus(id: string, status: LadderStatus): Promise<void>
  /** Start season: entries close now and matches count from now. */
  startSeason(id: string): Promise<void>
  setLocked(id: string, locked: boolean): Promise<void>
  setMods(id: string, mods: string[]): Promise<void>
  deleteLadder(id: string): Promise<void>
  /** The ladder's link, saying who shared it (a Lab route). */
  inviteLink(id: string, by: string): string
  /** Joins (open) or asks to join (approve). `rank`: your Arena rank, for a ladder with a minimum. */
  join(id: string, opts?: { rank?: RankTier | null; arenaName?: string; decklist?: string }): Promise<void>
  /** The decklists you may read: your own; every player's when you run the ladder or its lists are public. */
  decklists(id: string): LadderDecklist[]
  /** Sends (or replaces) your decklist, pasted as Arena exports it; checked against the format being played. */
  submitDecklist(id: string, text: string): Promise<void>
  leave(id: string): Promise<void>
  removePlayer(id: string, playerId: string): Promise<void>
  approve(id: string, playerId: string): Promise<void>
  /** Lab only (no invite links yet): the organizer adds a made-up player by name. */
  addPlayer(id: string, name: string): Promise<void>
  reportMatch(id: string, input: ReportInput): Promise<void>
  /** The opponent confirms (or disputes) a pending result; a mod counts a disputed one. */
  confirm(id: string, matchId: string, ok: boolean): Promise<void>
  /** One of the two players enters the result as they saw it: agreeing entries confirm, different ones dispute. */
  enterResult(id: string, matchId: string, result: { winnerId: string; score: string }): Promise<void>
  raiseToMods(id: string, matchId: string): Promise<void>
  /** The creator, a mod or an admin corrects a result; it counts. */
  editMatch(id: string, matchId: string, result: { winnerId: string; score: string }): Promise<void>
  deleteMatch(id: string, matchId: string): Promise<void>
  /** "Ready to play" on this ladder for an hour, or off. */
  setReady(id: string, on: boolean): Promise<void>
  /** Back to the demo ladders; the saved copy goes. */
  reset(): void
  subscribe(fn: () => void): () => void
}

export interface LadderServiceOptions {
  /** Ladder ids to leave out of what was saved (the made-up ones, in production). */
  dropIds?: string[]
  store?: LadderStore
  now?: () => number
  /** Admin (from the auth service): runs every ladder, no running limit. */
  isAdmin?: () => boolean
  /** The Lab user is an Organizer unless told otherwise. */
  organizer?: boolean
  /** Your name and deck, for ladders you create or join. */
  you?: () => { name: string; deckName?: string; colors?: ManaColor[] }
  /** How long a made-up opponent takes to confirm your result (ms; 0: at once). */
  confirmDelayMs?: number
}

const RUNS = 'Only the organizer, a mod or an admin can do that.'
const OWNS = 'Only the organizer or an admin can do that.'
const DAY_MS = 86_400_000

interface Saved {
  v: number
  seq: number
  ladders: LadderRecord[]
}

/**
 * Ladders kept in this browser (live: Firestore `ladders/*`). Every check the
 * live Firestore rules make is made here, so the screens see the same
 * refusals; standings are worked out from the matches (core/ladders/rules).
 * Players other than you are made up: they confirm your results by themselves
 * after a short delay, until there is a backend.
 */
export class InMemoryLadderService implements LadderService {
  private records: LadderRecord[]
  private seq: number
  private cache: Ladder[] | null = null
  private listeners = new Listeners()
  private timers = new Set<ReturnType<typeof setTimeout>>()
  private readonly initial: LadderRecord[]
  private readonly now: () => number
  private readonly opts: LadderServiceOptions

  constructor(initial: LadderRecord[], opts: LadderServiceOptions = {}) {
    this.initial = initial
    this.opts = opts
    this.now = opts.now ?? nowMs
    const saved = this.load()
    const drop = new Set(opts.dropIds ?? [])
    this.records = (saved?.ladders ?? structuredClone(initial)).filter((r) => !drop.has(r.id))
    this.seq = saved?.seq ?? 0
    // Your results still waiting on a made-up opponent (the page was closed
    // before they confirmed) confirm themselves after a reload too.
    for (const r of this.records) {
      for (const m of r.matches) if (m.reporterId === YOU_ID && m.status === 'pending' && m.opponentId !== YOU_ID && !m.arenaMatchId) this.autoConfirm(r.id, m.id)
    }
  }

  // -- reads ----------------------------------------------------------------

  list = (): Ladder[] => (this.cache ??= this.records.map((r) => derive(r)))
  get = (id: string) => this.list().find((l) => l.id === id)
  player = (ladderId: string, playerId: string) => this.get(ladderId)?.players.find((p) => p.id === playerId)
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)

  canCreate(): boolean {
    if (this.admin()) return true
    return this.organizer() && runningLaddersOf(this.records, YOU_ID, this.now()) < MAX_RUNNING_LADDERS
  }

  mayCreate(): boolean {
    return this.admin() || this.organizer()
  }

  inviteLink(id: string, by: string): string {
    const name = by.trim()
    return `/app/ladders/${encodeURIComponent(id)}${name ? `?by=${encodeURIComponent(name)}` : ''}`
  }

  // -- ladders --------------------------------------------------------------

  async create(input: LadderInput): Promise<string> {
    if (!this.admin() && !this.organizer()) throw new LadderError('Only admins and Organizers can create ladders.')
    if (!this.canCreate()) throw new LadderError(`You can run ${MAX_RUNNING_LADDERS} ladders at once. End or delete one to start another.`)
    const now = this.now()
    const startsAt = input.startsAt ?? iso(now)
    const settings = checked({
      id: '', name: input.name, season: input.season?.trim() || 'Season 1', description: input.description ?? '',
      format: input.format ?? 'Standard', phases: input.phases ?? [], bestOf: input.bestOf ?? 1, access: input.access ?? 'open',
      scoring: input.scoring ?? 'elo', maxPlayers: input.maxPlayers ?? 32, startsAt, endsAt: input.endsAt ?? iso(Date.parse(startsAt) + 28 * DAY_MS),
      joinBy: input.joinBy ?? null, status: 'active', locked: false, ownerId: YOU_ID, ownerName: this.you().name, mods: [],
      minRank: input.minRank ?? null, maxPerOpponentWeek: input.maxPerOpponentWeek ?? 0, latePenaltyPct: input.latePenaltyPct ?? 5,
      requireLog: input.requireLog ?? false, requireDecklist: input.requireDecklist ?? false, decklistsPublic: input.decklistsPublic ?? false,
    })
    const id = `ladder-${++this.seq}`
    // The creator joins at once (an approve-entry ladder approves them too);
    // with a decklist required, they join with theirs like everyone.
    this.records = [...this.records, { ...settings, id, players: settings.requireDecklist ? [] : [this.entry(now, 'active')], matches: [] }]
    this.changed()
    return id
  }

  async update(id: string, edit: LadderEdit): Promise<void> {
    const l = this.runs(id)
    this.notOver(l)
    // What Edit ladder may change (the live rules' list): never the owner, the start, the status, the lock or the mods.
    const e = edit as Record<string, unknown>
    const picked = Object.fromEntries(EDITABLE.filter((k) => e[k] !== undefined).map((k) => [k, e[k]]))
    const next = checked({ ...l, ...picked })
    const active = l.players.filter((p) => p.status === 'active').length
    if (next.maxPlayers < active) throw new LadderError(`This ladder already has ${active} players. Remove some first, or keep room for them.`)
    this.put(id, () => next)
  }

  async setStatus(id: string, status: LadderStatus): Promise<void> {
    this.notOver(this.runs(id))
    if (!['active', 'paused', 'ended'].includes(status)) throw new LadderError('A ladder is active, paused or ended.')
    this.put(id, (r) => ({ ...r, status }))
  }

  async startSeason(id: string): Promise<void> {
    const l = this.runs(id)
    const now = this.now()
    if (isOver(l, now)) throw new LadderError('This ladder’s season is over.')
    if (started(l, now)) throw new LadderError('The season has already started.')
    this.put(id, (r) => ({ ...r, joinBy: iso(this.now()) }))
  }

  async setLocked(id: string, locked: boolean): Promise<void> {
    this.runs(id)
    this.put(id, (r) => ({ ...r, locked }))
  }

  async setMods(id: string, mods: string[]): Promise<void> {
    const l = this.owns(id)
    // Mods are players on the ladder (someone already a mod stays one); never anything but ids.
    const known = new Set([...l.players.map((p) => p.id), ...l.mods])
    if (!Array.isArray(mods) || !mods.every((m) => typeof m === 'string' && known.has(m))) throw new LadderError('Only players on the ladder can be mods.')
    if (mods.length > 20) throw new LadderError('A ladder can have at most 20 mods.')
    this.put(id, (r) => ({ ...r, mods: [...new Set(mods)] }))
  }

  async deleteLadder(id: string): Promise<void> {
    this.owns(id)
    this.records = this.records.filter((r) => r.id !== id)
    this.changed()
  }

  // -- players --------------------------------------------------------------

  decklists(id: string): LadderDecklist[] {
    const l = this.records.find((r) => r.id === id)
    if (!l?.requireDecklist) return []
    const all = mayReadDecklists(l, YOU_ID, this.admin())
    return (l.decklists ?? []).filter((d) => all || d.playerId === YOU_ID)
  }

  async submitDecklist(id: string, text: string): Promise<void> {
    const l = this.ladder(id)
    if (!l.requireDecklist) throw new LadderError('This ladder doesn’t take decklists.')
    if (!l.players.some((p) => p.id === YOU_ID)) throw new LadderError('Join the ladder first.')
    const now = this.now()
    if (isOver(l, now)) throw new LadderError('This ladder’s season is over.')
    if (!mayChangeDecklist(l, l.decklists?.find((d) => d.playerId === YOU_ID), now)) throw new LadderError('Decklists are locked in once play starts.')
    const mine = this.checkedDecklist(l, text)
    this.put(id, (r) => ({ ...r, decklists: [...(r.decklists ?? []).filter((d) => d.playerId !== YOU_ID), mine] }))
  }

  async join(id: string, opts: { rank?: RankTier | null; arenaName?: string; decklist?: string } = {}): Promise<void> {
    const l = this.ladder(id)
    if (l.players.some((p) => p.id === YOU_ID)) return
    if (!rankAllows(l, opts.rank ?? null)) throw new LadderError(`This ladder needs ${l.minRank} rank or higher. Sync after a ranked game to update your rank.`)
    this.entryCheck(l)
    // Decklist required: the entry comes with its decklist (the live rules' same-batch check).
    if (l.requireDecklist && !opts.decklist?.trim()) throw new LadderError('This ladder needs a decklist to enter.')
    const list = l.requireDecklist ? this.checkedDecklist(l, opts.decklist ?? '') : null
    // The organizer needs nobody's approval on their own ladder.
    const status = l.access === 'open' || runBy(l, YOU_ID) ? 'active' : 'pending'
    const entry = { ...this.entry(this.now(), status), ...(opts.arenaName ? { arenaName: opts.arenaName } : {}) }
    this.put(id, (r) => ({ ...r, players: [...r.players, entry], ...(list ? { decklists: [...(r.decklists ?? []).filter((d) => d.playerId !== YOU_ID), list] } : {}) }))
  }

  async leave(id: string): Promise<void> {
    const l = this.ladder(id)
    if (runBy(l, YOU_ID) && l.players.some((p) => p.id === YOU_ID)) throw new LadderError('The organizer can’t leave their own ladder. End the season or delete the ladder instead.')
    this.put(id, (r) => without(r, YOU_ID))
  }

  async removePlayer(id: string, playerId: string): Promise<void> {
    const l = playerId === YOU_ID ? this.ladder(id) : this.runs(id)
    if (playerId === l.ownerId) throw new LadderError('The organizer can’t be removed.')
    this.put(id, (r) => without(r, playerId))
  }

  async approve(id: string, playerId: string): Promise<void> {
    const l = this.runs(id)
    if (!l.players.some((p) => p.id === playerId && p.status === 'pending')) throw new LadderError('There’s no request from that player.')
    this.put(id, (r) => ({ ...r, players: r.players.map((p) => (p.id === playerId ? { ...p, status: 'active' as const } : p)) }))
  }

  async addPlayer(id: string, name: string): Promise<void> {
    const l = this.runs(id)
    const n = name.trim().slice(0, 60)
    if (!n) throw new LadderError('Enter their Arena name.')
    if (l.players.some((p) => p.name.toLowerCase() === n.toLowerCase())) throw new LadderError(`${n} is already on this ladder.`)
    this.entryCheck(l, true)
    const entry: LadderEntry = { id: `${id}-x${++this.seq}`, name: n, arenaName: n.split('#')[0], status: 'active', joinedAt: iso(this.now()), deckName: '—', colors: [] }
    this.put(id, (r) => ({ ...r, players: [...r.players, entry] }))
  }

  async setReady(id: string, on: boolean): Promise<void> {
    const l = this.ladder(id)
    if (!l.players.some((p) => p.id === YOU_ID && p.status === 'active')) throw new LadderError('Join the ladder first.')
    if (on && l.status === 'ended') throw new LadderError('This ladder has ended.')
    const readyUntil = on ? iso(this.now() + READY_FOR_MS) : undefined
    this.put(id, (r) => ({ ...r, players: r.players.map((p) => (p.id === YOU_ID ? withReady(p, readyUntil) : p)) }))
  }

  // -- matches --------------------------------------------------------------

  async reportMatch(id: string, input: ReportInput): Promise<void> {
    const l = this.ladder(id)
    const now = this.now()
    const active = (pid: string) => l.players.some((p) => p.id === pid && p.status === 'active')
    if (!active(YOU_ID)) throw new LadderError('Join the ladder first.')
    if (input.opponentId === YOU_ID || !active(input.opponentId)) throw new LadderError('Pick another player on the ladder.')
    if (input.winnerId !== YOU_ID && input.winnerId !== input.opponentId) throw new LadderError('The winner must be one of the two players.')
    if (!validScore(l.bestOf, input.score)) throw new LadderError(scoreHint(l.bestOf))
    if (!takesMatches(l, now)) throw new LadderError('This ladder isn’t taking results now (not started, paused or over).')
    const cap = l.maxPerOpponentWeek
    if (cap > 0 && matchesThisWeek(l.matches, YOU_ID, input.opponentId, now) >= cap) {
      throw new LadderError(`You’ve played this opponent ${cap} time${cap === 1 ? '' : 's'} this week, the ladder’s limit.`)
    }
    if (input.playedAt !== undefined) {
      const at = Date.parse(input.playedAt)
      // A log time: readable, and not in the future (a minute's clock drift allowed).
      if (!Number.isFinite(at) || at > now + 60_000) throw new LadderError('That match’s time can’t be read.')
    }
    if (l.requireLog && !input.arenaMatchId) throw new LadderError('Pick the match from your Arena log (this ladder requires it).')
    const m: LadderMatch = {
      id: `${id}-r${++this.seq}`, reporterId: YOU_ID, opponentId: input.opponentId, winnerId: input.winnerId, score: input.score,
      status: 'pending', reportedAt: iso(now),
      ...(input.arenaMatchId ? { arenaMatchId: input.arenaMatchId.slice(0, 80) } : {}),
      ...(input.playedAt ? { playedAt: input.playedAt } : {}),
    }
    this.put(id, (r) => ({ ...r, matches: [...r.matches, m] }))
    this.autoConfirm(id, m.id)
  }

  async confirm(id: string, matchId: string, ok: boolean): Promise<void> {
    const l = this.ladder(id)
    const m = this.match(l, matchId)
    // Only an approved player decides a result against them (firestore.rules activeLadderPlayer).
    const playing = l.players.some((p) => p.id === YOU_ID && p.status === 'active')
    if (m.opponentId === YOU_ID && m.status === 'pending' && playing) {
      this.putMatch(id, matchId, (x) => ({ ...x, status: ok ? 'confirmed' : 'disputed' }))
    } else if (ok && this.canRun(l)) {
      this.putMatch(id, matchId, (x) => ({ ...x, status: 'confirmed' }))
    } else {
      throw new LadderError('Only the opponent confirms a result; a mod settles a dispute.')
    }
  }

  async enterResult(id: string, matchId: string, result: { winnerId: string; score: string }): Promise<void> {
    const l = this.ladder(id)
    const m = this.match(l, matchId)
    if (!l.players.some((p) => p.id === YOU_ID && p.status === 'active')) throw new LadderError('Join the ladder first.')
    if (!involves(m, YOU_ID) || !involves(m, result.winnerId)) throw new LadderError('Only the two players enter this result.')
    if (m.status === 'confirmed' || (m.reporterId === YOU_ID && m.status !== 'disputed')) throw new LadderError('This result can’t be changed now.')
    if (!validScore(l.bestOf, result.score)) throw new LadderError(scoreHint(l.bestOf))
    this.putMatch(id, matchId, (x) => entered(x, YOU_ID, result.winnerId, result.score))
  }

  async raiseToMods(id: string, matchId: string): Promise<void> {
    const l = this.ladder(id)
    const m = this.match(l, matchId)
    if (!l.players.some((p) => p.id === YOU_ID && p.status === 'active')) throw new LadderError('Join the ladder first.')
    if (m.status !== 'disputed' || !involves(m, YOU_ID)) throw new LadderError('Only a disputed match’s players can raise it to the mods.')
    this.putMatch(id, matchId, (x) => ({ ...x, escalatedBy: YOU_ID }))
  }

  async editMatch(id: string, matchId: string, result: { winnerId: string; score: string }): Promise<void> {
    const l = this.runs(id)
    const m = this.match(l, matchId)
    if (!involves(m, result.winnerId)) throw new LadderError('The winner must be one of the two players.')
    if (!validScore(l.bestOf, result.score)) throw new LadderError(scoreHint(l.bestOf))
    this.putMatch(id, matchId, (x) => ({ ...x, winnerId: result.winnerId, score: result.score, status: 'confirmed', editedBy: YOU_ID }))
  }

  async deleteMatch(id: string, matchId: string): Promise<void> {
    const l = this.ladder(id)
    const m = this.match(l, matchId)
    if (!this.canRun(l) && m.reporterId !== YOU_ID) throw new LadderError(RUNS)
    this.put(id, (r) => ({ ...r, matches: r.matches.filter((x) => x.id !== matchId) }))
  }

  reset(): void {
    for (const t of this.timers) clearTimeout(t)
    this.timers.clear()
    this.records = structuredClone(this.initial)
    this.seq = 0
    try {
      this.opts.store?.removeItem(LADDERS_KEY)
    } catch {
      /* storage blocked: nothing saved anyway */
    }
    this.changed(false)
  }

  // -- helpers --------------------------------------------------------------

  private admin = () => this.opts.isAdmin?.() ?? false
  private organizer = () => this.opts.organizer ?? true
  private you = () => this.opts.you?.() ?? { name: 'LabPlayer#20481' }
  private canRun = (l: LadderSettings) => this.admin() || modBy(l, YOU_ID)

  /** A pasted decklist, checked against the format being played and made ready to save. */
  private checkedDecklist(l: LadderRecord, text: string): LadderDecklist {
    const format = decklistFormatAt(l, this.now())
    // Too long is refused whole: a list is never cut short and then saved as if it were complete.
    const tooLong = decklistTextProblem(text)
    if (tooLong) throw new LadderError(tooLong)
    const parsed = parseArenaDecklist(sanitize(text, text.length))
    const problems = decklistProblems(parsed, format)
    if (problems.length) throw new LadderError(problems[0])
    return makeDecklist(YOU_ID, parsed, format, iso(this.now()))
  }

  private entry(now: number, status: LadderEntry['status']): LadderEntry {
    const y = this.you()
    return { id: YOU_ID, name: y.name.slice(0, 60), status, joinedAt: iso(now), deckName: y.deckName ?? '—', colors: y.colors ?? [], you: true }
  }

  /** The same checks the rules make on a new entry (the organizer adding someone skips the entry deadline). */
  private entryCheck(l: LadderRecord, byOrganizer = false) {
    const now = this.now()
    if (isOver(l, now)) throw new LadderError('This ladder’s season is over.')
    if (!byOrganizer && !takesEntries(l, now)) throw new LadderError('This ladder isn’t taking new players.')
    if (l.players.filter((p) => p.status === 'active').length >= l.maxPlayers) throw new LadderError('Ladder full')
  }

  private ladder(id: string): LadderRecord {
    const l = this.records.find((r) => r.id === id)
    if (!l) throw new LadderError('That ladder is gone.')
    return l
  }
  /** A finished ladder stays as it ended: only an admin changes its status or settings. */
  private notOver(l: LadderRecord) {
    if (!this.admin() && isOver(l, this.now())) throw new LadderError('This ladder’s season is over.')
  }
  private runs(id: string): LadderRecord {
    const l = this.ladder(id)
    if (!this.canRun(l)) throw new LadderError(RUNS)
    return l
  }
  private owns(id: string): LadderRecord {
    const l = this.ladder(id)
    if (!this.admin() && !runBy(l, YOU_ID)) throw new LadderError(OWNS)
    return l
  }
  private match(l: LadderRecord, matchId: string): LadderMatch {
    const m = l.matches.find((x) => x.id === matchId)
    if (!m) throw new LadderError('That match is gone.')
    return m
  }

  private put(id: string, fn: (r: LadderRecord) => LadderRecord) {
    this.records = this.records.map((r) => (r.id === id ? fn(r) : r))
    this.changed()
  }
  private putMatch(id: string, matchId: string, fn: (m: LadderMatch) => LadderMatch) {
    this.put(id, (r) => ({ ...r, matches: r.matches.map((m) => (m.id === matchId ? fn(m) : m)) }))
  }

  /** Made-up opponents confirm your result by themselves (Lab only, until the backend). */
  private autoConfirm(id: string, matchId: string) {
    const go = () => {
      const m = this.records.find((r) => r.id === id)?.matches.find((x) => x.id === matchId)
      if (m?.status === 'pending' && m.opponentId !== YOU_ID) this.putMatch(id, matchId, (x) => ({ ...x, status: 'confirmed' }))
    }
    const delay = this.opts.confirmDelayMs ?? 2000
    if (delay <= 0) return go()
    const t = setTimeout(() => {
      this.timers.delete(t)
      go()
    }, delay)
    this.timers.add(t)
  }

  private changed(save = true) {
    this.cache = null
    if (save) this.save()
    this.listeners.notify()
  }

  private load(): Saved | null {
    try {
      const raw = this.opts.store?.getItem(LADDERS_KEY)
      if (!raw) return null
      const s = JSON.parse(raw) as Saved
      if (!s || s.v !== VERSION || !Number.isFinite(s.seq) || !Array.isArray(s.ladders) || !s.ladders.every(validLadder)) return null
      // Backstop: every ladder's standings must work out.
      for (const l of s.ladders) derive(l)
      return s
    } catch {
      return null
    }
  }
  private save() {
    try {
      this.opts.store?.setItem(LADDERS_KEY, JSON.stringify({ v: VERSION, seq: this.seq, ladders: this.records } satisfies Saved))
    } catch {
      /* storage blocked or full: kept for this visit */
    }
  }
}

const iso = (ms: number) => new Date(ms).toISOString()

/** The settings Edit ladder may change (firestore.rules, ladders update). */
const EDITABLE = [
  'name', 'season', 'description', 'format', 'bestOf', 'access', 'scoring', 'maxPlayers', 'endsAt', 'minRank', 'maxPerOpponentWeek', 'latePenaltyPct',
  'requireLog', 'requireDecklist', 'decklistsPublic', 'joinBy', 'phases',
] as const

/** A ladder without `playerId`: their decklist goes with them. */
const without = (r: LadderRecord, playerId: string): LadderRecord => ({
  // Off the ladder means off its mods too: a removed mod must not keep running it.
  ...r, players: r.players.filter((p) => p.id !== playerId), mods: r.mods.filter((m) => m !== playerId),
  ...(r.decklists ? { decklists: r.decklists.filter((d) => d.playerId !== playerId) } : {}),
})

const isStr = (v: unknown): v is string => typeof v === 'string'
const isTime = (v: unknown) => isStr(v) && Number.isFinite(Date.parse(v))
const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const optStr = (v: unknown) => v === undefined || isStr(v)
const optTime = (v: unknown) => v === undefined || isTime(v)

function validEntry(v: unknown): v is LadderEntry {
  const p = v as Record<string, unknown> | null
  return !!p && typeof p === 'object' && isStr(p.id) && isStr(p.name) && (p.status === 'active' || p.status === 'pending') && isTime(p.joinedAt)
    && isStr(p.deckName) && Array.isArray(p.colors) && optStr(p.arenaName) && optStr(p.discord) && optStr(p.shareId) && optTime(p.readyUntil)
}

function validDecklist(v: unknown): v is LadderDecklist {
  const d = v as Record<string, unknown> | null
  return !!d && typeof d === 'object' && isStr(d.playerId) && isStr(d.text) && isStr(d.format) && isNum(d.main) && isNum(d.side)
    && optStr(d.commander) && optStr(d.deckName) && isTime(d.submittedAt)
}
const optBool = (v: unknown) => v === undefined || typeof v === 'boolean'

function validMatch(v: unknown): v is LadderMatch {
  const m = v as Record<string, unknown> | null
  return !!m && typeof m === 'object' && isStr(m.id) && isStr(m.reporterId) && isStr(m.opponentId) && isStr(m.winnerId) && isStr(m.score)
    && ['pending', 'confirmed', 'disputed'].includes(m.status as string) && isTime(m.reportedAt) && optTime(m.playedAt)
    && optStr(m.arenaMatchId) && optStr(m.claimWinnerId) && optStr(m.claimScore) && optStr(m.escalatedBy) && optStr(m.editedBy)
}

/** A stored ladder the standings can be worked out from (a hand-edited or broken copy falls back to the demo). */
function validLadder(v: unknown): v is LadderRecord {
  const l = v as Record<string, unknown> | null
  return !!l && typeof l === 'object' && isStr(l.id) && isStr(l.name) && isStr(l.season) && isStr(l.description) && isStr(l.format)
    && isStr(l.ownerId) && isStr(l.ownerName) && isTime(l.startsAt) && isTime(l.endsAt) && (l.joinBy === null || isTime(l.joinBy))
    && (l.bestOf === 1 || l.bestOf === 3) && (l.access === 'open' || l.access === 'approve')
    && ['elo', 'points', 'wager'].includes(l.scoring as string) && ['active', 'paused', 'ended'].includes(l.status as string)
    && typeof l.locked === 'boolean' && typeof l.requireLog === 'boolean' && optBool(l.requireDecklist) && optBool(l.decklistsPublic)
    && (l.decklists === undefined || (Array.isArray(l.decklists) && l.decklists.every(validDecklist)))
    && isNum(l.maxPlayers) && isNum(l.maxPerOpponentWeek) && isNum(l.latePenaltyPct)
    && (l.minRank === null || (RANK_TIERS as readonly unknown[]).includes(l.minRank))
    && Array.isArray(l.mods) && l.mods.every(isStr)
    && Array.isArray(l.phases) && l.phases.every((p: unknown) => !!p && isStr((p as LadderPhase).format) && isTime((p as LadderPhase).from))
    && Array.isArray(l.players) && l.players.every(validEntry) && Array.isArray(l.matches) && l.matches.every(validMatch)
}
const scoreHint = (bestOf: 1 | 3) => (bestOf === 3 ? `Pick a best-of-3 score: ${validScores(3).join(' or ')}.` : 'A best-of-1 result is 1-0.')

function withReady(p: LadderEntry, readyUntil: string | undefined): LadderEntry {
  const { readyUntil: _old, ...rest } = p
  return readyUntil ? { ...rest, readyUntil } : rest
}

const isFormat = (f: string) => (LADDER_FORMATS as readonly string[]).includes(f)

/** The settings as the Firestore rules allow them (validLadderSettings), clamped where the live app clamps. */
function checked<T extends LadderSettings>(l: T): T {
  const name = sanitize(l.name).trim()
  const description = sanitize(l.description).trim()
  if (!name) throw new LadderError('Give the ladder a name.')
  if (name.length > 60) throw new LadderError('Keep the name to 60 characters.')
  if (description.length > 500) throw new LadderError('Keep the description to 500 characters.')
  if (!isFormat(l.format) || l.phases.some((p) => !isFormat(p.format))) throw new LadderError('Pick one of the ladder formats.')
  if (l.phases.length > 6) throw new LadderError('A season can have at most 6 format changes.')
  if (!Number.isInteger(l.maxPlayers) || l.maxPlayers < 2 || l.maxPlayers > MAX_PLAYERS_CAP) throw new LadderError(`A ladder holds 2 to ${MAX_PLAYERS_CAP} players.`)
  const start = Date.parse(l.startsAt)
  const end = Date.parse(l.endsAt)
  if (!(end > start)) throw new LadderError('The season must end after it starts.')
  if (l.joinBy !== null && !(Date.parse(l.joinBy) <= end)) throw new LadderError('The season must start before it ends.')
  if (end >= start + 400 * DAY_MS) throw new LadderError('A season can last at most 400 days.')
  if (!Number.isInteger(l.maxPerOpponentWeek) || l.maxPerOpponentWeek < 0 || l.maxPerOpponentWeek > 50) throw new LadderError('The weekly limit is 0 to 50 matches.')
  return { ...l, name, description, latePenaltyPct: clampLatePct(l.latePenaltyPct), bestOf: l.bestOf === 3 ? 3 : 1 }
}

/** A stored ladder as screens read it: each player's standing from the matches. */
function derive(r: LadderRecord): Ladder {
  const rows = new Map(ladderStandings(r, r.players, r.matches).map((s) => [s.player.id, s]))
  const players: LadderPlayer[] = r.players.map((p) => {
    const s = rows.get(p.id)
    if (s) return { ...p, rating: s.rating, wins: s.wins, losses: s.losses, latePct: s.latePct, daysLate: s.daysLate }
    // Waiting for approval: shown at the start, no games.
    const joined = Date.parse(p.joinedAt)
    const late = latePenaltyAt(r, joined)
    return { ...p, rating: startRating(r.scoring, late), wins: 0, losses: 0, latePct: late, daysLate: daysLateAt(r, joined) }
  })
  // Decklists stay behind: screens ask the service, which says who may read which.
  const { decklists: _lists, ...settings } = r
  return { ...settings, players }
}
