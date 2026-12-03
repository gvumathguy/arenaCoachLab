import { PRODUCTION } from '../build'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { BRAIN_ENTRIES, type BrainEntry } from '../brain/entries'
import { FIXTURE_COMMANDERS, FIXTURE_DECKS, FIXTURE_LADDERS, FIXTURE_MATCHES, FIXTURE_RANKS, FIXTURE_RUNS, SYNC_NEW_MATCHES } from '../fixtures'
import { setRealClock } from '../clock'
import { CONFIG } from '../config'
import { BackendAuthService } from './backend/backendAuthService'
import { CloudDeckRepository } from './backend/cloudDeckRepository'
import { AccountSettings } from './backend/accountSettings'
import { SessionGuard } from './backend/sessionGuard'
import { FreeUserCheck } from './backend/freeUsers'
import { withComplimentary } from './complimentary'
import { logFingerprints } from '../log/fingerprint'
import { BundledCardService, InMemoryCardService, type CardService } from './cardService'
import { FakeCoachService, type CoachService } from './coachService'
import { InMemoryDeckRepository, PlayerDeckRepository, SwitchableDeckRepository, type CloudStatus, type DeckRepository } from './deckRepository'
import { BrowserLogSource, InMemoryLogSource, type FolderState, type LogSource } from './logSource'
import { LogSyncService } from './logSyncService'
import { AutoSync, type AutoSyncState } from './autoSync'
import { IdbReplayStore, MemoryReplayStore, type ReplayStore } from './replayStore'
import { DraftWatch } from './draftWatch'
import { MatchEndWatch } from './matchEndWatch'
import { labelOpponents } from '../analysis/archetypes'
import type { MatchResult } from '../models'
import { BundledArchetypeService, InMemoryArchetypeService, type ArchetypeService } from './archetypeService'
import { DEMO_ARCHETYPES } from '../data/opponents'
import { BundledRatingsService, InMemoryRatingsService, type RatingsService } from './ratingsService'
import { BundledCardFactsService, InMemoryCardFactsService, type CardFactsService } from './cardFactsService'
import { LocalOverlayUsageStore, MemoryOverlayUsageStore, type OverlayUsageStore } from './overlayUsageStore'
import { FakeSupportService, type SupportService } from './supportService'
import { FakeAdminService, type AdminService } from './adminService'
import { deferredAdmin } from './deferredAdmin'
import { LocalTicketService, SwitchableTicketService, deferredTickets, type TicketService } from './ticketService'
import { LocalReadyService, LocalShareService, type ReadyService, type ShareService } from './socialService'
import { LocalAuthService, LocalSubscriptionService, type AuthService, type SubscriptionService } from './accountService'
import { InMemoryLadderService, type LadderService, type LadderStore } from './ladderService'
import { LocalSettingsStore, type SettingsStore } from './settingsStore'
import { FakeSyncService, type SyncService } from './syncService'
import { LocalDeckPrefsStore, MemoryDeckPrefsStore, SwitchableDeckPrefsStore, type DeckPrefsStore } from './deckPrefs'
import { LocalDraftMarksStore, MemoryDraftMarksStore, SwitchableDraftMarksStore, type DraftMarksStore } from './draftMarks'

export interface AppServices {
  decks: DeckRepository
  sync: SyncService
  coach: CoachService
  ladders: LadderService
  settings: SettingsStore
  brain: { entries(): BrainEntry[] }
  cards: CardService
  logs: LogSource
  auth: AuthService
  billing: SubscriptionService
  support: SupportService
  /** Support tickets: Submit an issue, Your issues, and the admin side (this browser, or Firestore with the backend on). */
  tickets: TicketService
  ready: ReadyService
  share: ShareService
  admin: AdminService
  ratings: RatingsService
  /** Card facts and the set list for the overlay (bundled files). Absent in older test setups: the overlay then judges cards on type, cost and colours. */
  facts?: CardFactsService
  /** The overlay's usage on this device ("Your overlay"). */
  overlayUsage?: OverlayUsageStore
  /** Deck archetype names per format (MTGTop8), for naming opponents' decks. */
  archetypes: ArchetypeService
  /** Turn-by-turn replays of the player's games (this browser). */
  replays: ReplayStore
  /** Draft picks the player set aside or counted (the overlay's Your picks view). */
  draftMarks: DraftMarksStore
  /** With the backend on: blocks, an admin's sign-out and the day-idle sign-out (unset: nothing ends a session but the player). */
  session?: SessionGuard
  /** With the backend on: the settings kept on the account (Discord name, tutorial seen). */
  accountSettings?: AccountSettings
  /** Per deck: cards marked Keep and swaps turned down (the deck page's suggestions). */
  deckPrefs: DeckPrefsStore
  /** The auto-sync timer (the app only; tests pass one when they need it). */
  autoSync?: AutoSyncState & { start(): void; stop(): void; syncNow?(): void; syncOnOpen?(should: boolean): void }
  /** Syncs the moment a match ends (the app only; tests pass one when they need it). */
  matchEndWatch?: MatchEndWatch
  /** Notices a draft starting (the app only; tests pass one when they need it). */
  draftWatch?: DraftWatch
}

const FRIENDS_READY = [
  { name: 'Lumen_Vale', format: 'Standard' as const, bestOf: 3 as const, note: 'testing a new list' },
  { name: 'Quietfox', format: 'Any' as const, bestOf: 0 as const },
]

function social(decks: DeckRepository) {
  const share = new LocalShareService()
  // The public page follows the games and the share settings.
  const publish = () => share.publish(decks.listDecks(), decks.allMatches())
  decks.subscribe(publish)
  share.subscribe(publish)
  return { ready: new LocalReadyService(FRIENDS_READY), share }
}

/** localStorage, read only when used (a sandboxed frame may deny it; the ladder service catches that). */
const browserStore: LadderStore = {
  getItem: (k) => localStorage.getItem(k),
  setItem: (k, v) => localStorage.setItem(k, v),
  removeItem: (k) => localStorage.removeItem(k),
}

const demoRepo = () => new InMemoryDeckRepository(FIXTURE_DECKS, FIXTURE_MATCHES, { runs: FIXTURE_RUNS, commanders: FIXTURE_COMMANDERS, ranks: FIXTURE_RANKS })

/**
 * The app's services: the real Arena log Sync (read in the browser, saved in
 * this browser) and card data, with demo data until the first Sync. Coach,
 * ladders and the rest stay fakes. With `CONFIG.backend` on, accounts and the
 * player's synced games are real (Firebase, docs/BACKEND.md); off, they are
 * the in-browser fakes and no Firebase code loads.
 */
export function createAppServices(): AppServices {
  const cards = new BundledCardService()
  // Deleting the account deletes the player's synced data too (live: deleteAccount function).
  // Ladders saved in this browser go too: they hold your name and results.
  const onDelete = () => { decks.player.reset(); decks.setSource('demo'); logs.disconnect(); sync.reset(); void replays.clear(); ladders.reset(); deckPrefs.clear(); tickets.forgetLocal() }
  // The real backend (docs/BACKEND.md) only when the flag is on; its Firebase code is fetched then, never before.
  const backend = CONFIG.backend ? import('./backend/firebaseBackend').then((m) => m.startBackend({ target: CONFIG.backendTarget })) : null
  // Google's redirect return counts as activity for the day-idle check (the guard is made just below).
  let session: SessionGuard | undefined
  const auth: AuthService = backend ? new BackendAuthService(backend.then((b) => b.auth), { onDelete, onRedirectSignIn: () => session?.touched() }) : new LocalAuthService({ onDelete })
  session = backend ? new SessionGuard({ auth, session: backend.then((b) => b.session) }) : undefined
  // Nothing is written while the sign-in's block check is pending (auto-sync runs outside the gate) or the account is blocked.
  const blocked = () => session?.holdsWrites() ?? false
  const player = backend
    ? new CloudDeckRepository({
        blocked,
        cloud: backend.then((b) => b.cloud),
        auth,
        cards,
        onCloudData: () => decks.setSource('player'),
        // Signed out: nothing of the player stays in this browser (games are cleared by the repository itself).
        onSignedOut: () => { decks.setSource('demo'); sync.reset(); void replays.clear(); ladders.reset(); deckPrefs.clear() },
      })
    : new PlayerDeckRepository()
  const decks = new SwitchableDeckRepository(demoRepo(), player)
  setRealClock(decks.source() === 'player')
  decks.subscribe(() => setRealClock(decks.source() === 'player'))
  const logs = new BrowserLogSource()
  const replays = new IdbReplayStore()
  // New lines in the Arena log count as activity (a player in a match all day isn't signed out).
  const sync = new LogSyncService(logs, cards, decks, { replays, canSync: () => decks.canSync(), ...(backend ? { fingerprints: logFingerprints, onNewLog: () => session?.touched() } : {}) })
  // A quiet sync skipped while the account was still loading runs as soon as it's ready.
  decks.subscribe(() => sync.accountReady())
  session?.subscribe(() => sync.accountReady())
  auth.subscribe(() => sync.accountReady())
  const settings = new LocalSettingsStore()
  const accountSettings = backend ? new AccountSettings({ cloud: backend.then((b) => b.cloud), auth, settings, blocked }) : undefined
  const deckPrefs = new SwitchableDeckPrefsStore(() => decks.source() === 'demo', new MemoryDeckPrefsStore(), new LocalDeckPrefsStore(), decks.subscribe)
  // Choices for decks that are gone go too: now, and after each Sync. Only once the player has data (an empty read proves nothing).
  const pruneDeckPrefs = () => { if (decks.player.hasData()) deckPrefs.prune(decks.player.listDecks().map((d) => d.id)) }
  pruneDeckPrefs()
  decks.player.subscribe(pruneDeckPrefs)
  // Production has no made-up ladders (owner's decision, 2026-12-03); any saved earlier are dropped.
  const ladders = new InMemoryLadderService(PRODUCTION ? [] : FIXTURE_LADDERS, {
    store: browserStore,
    dropIds: PRODUCTION ? FIXTURE_LADDERS.map((l) => l.id) : undefined,
    isAdmin: () => auth.user()?.admin ?? false,
    you: () => ({ name: auth.user()?.displayName ?? 'LabPlayer#20481', deckName: decks.listDecks()[0]?.name }),
  })
  // Support tickets: the demo's made-up ones (in memory) while demo data shows, whatever the backend flag;
  // otherwise the player's own, in this browser or (backend on) on the account in Firestore.
  const tickets: TicketService = new SwitchableTicketService({
    isDemo: () => decks.source() === 'demo',
    demo: new LocalTicketService({ auth, demo: true }),
    player: backend ? deferredTickets(backend.then((b) => b.tickets)) : new LocalTicketService({ auth, store: browserStore }),
    subscribeSource: decks.subscribe,
  })
  // Whichever plan service is active, Free Users (backend on: the live "Free Users" list) get everything as if bought.
  // A complimentary plan an admin granted comes from the account (backend on), read at sign-in.
  const plans: SubscriptionService = new LocalSubscriptionService(auth, { allAccess: { get: () => !PRODUCTION && settings.get().labAllAccess !== false, subscribe: settings.subscribe }, ...(accountSettings ? { comp: { get: () => accountSettings.compPlan(), subscribe: accountSettings.subscribe } } : {}) })
  const billing = backend ? withComplimentary(plans, new FreeUserCheck({ auth: backend.then((b) => b.auth), freeUsers: backend.then((b) => b.freeUsers) })) : plans
  return {
    decks,
    sync,
    coach: new FakeCoachService(decks, { cards }),
    ladders,
    settings,
    brain: { entries: () => BRAIN_ENTRIES },
    cards,
    logs,
    auth,
    billing,
    support: new FakeSupportService(),
    tickets,
    // The Admin page: live's collections, callables and Realtime Database presence with the backend on; made-up data off.
    admin: backend ? deferredAdmin(backend.then((b) => b.admin)) : new FakeAdminService({ auth, tickets, store: browserStore }),
    ...social(decks),
    autoSync: new AutoSync(sync),
    matchEndWatch: new MatchEndWatch(logs, sync, decks),
    replays,
    draftWatch: new DraftWatch(logs),
    ratings: new BundledRatingsService(),
    facts: new BundledCardFactsService(),
    overlayUsage: new LocalOverlayUsageStore(),
    draftMarks: new SwitchableDraftMarksStore(() => decks.source() === 'demo', new MemoryDraftMarksStore(), new LocalDraftMarksStore(), decks.subscribe),
    archetypes: new BundledArchetypeService(),
    deckPrefs,
    ...(session ? { session } : {}),
    ...(accountSettings ? { accountSettings } : {}),
  }
}

/** All fakes (tests): demo data, a Sync that adds made-up games, no network. */
/** All fakes (tests). `pro`: the account has every plan (for tests of Pro features). */
export function createFakeServices(opts: { stepMs?: number; delayMs?: number; pro?: boolean } = {}): AppServices {
  const decks = demoRepo()
  const acc = accounts(opts.pro)
  return {
    decks,
    sync: new FakeSyncService(decks, SYNC_NEW_MATCHES, { stepMs: opts.stepMs }),
    coach: new FakeCoachService(decks, { delayMs: opts.delayMs }),
    // No saved copy in tests; made-up opponents confirm at once.
    ladders: new InMemoryLadderService(FIXTURE_LADDERS, { confirmDelayMs: 0, isAdmin: () => acc.auth.user()?.admin ?? false }),
    // Tests start past the first-run tutorial (it would open over every page); its own tests turn it back on.
    settings: new LocalSettingsStore({ showTutorial: false }),
    brain: { entries: () => BRAIN_ENTRIES },
    cards: new InMemoryCardService(),
    logs: new InMemoryLogSource(),
    ...acc,
    ...social(decks),
    ratings: new InMemoryRatingsService(),
    facts: new InMemoryCardFactsService(),
    overlayUsage: new MemoryOverlayUsageStore(),
    archetypes: new InMemoryArchetypeService(DEMO_ARCHETYPES),
    replays: new MemoryReplayStore(),
    draftMarks: new MemoryDraftMarksStore(),
    deckPrefs: new MemoryDeckPrefsStore(),
  }
}

function accounts(pro = false) {
  const auth = new LocalAuthService()
  const allAccess = pro ? { get: () => true, subscribe: () => () => {} } : undefined
  // Tests show the demo's tickets; nothing is kept between tests.
  const tickets = new LocalTicketService({ auth, demo: true })
  return { auth, billing: new LocalSubscriptionService(auth, { allAccess }), support: new FakeSupportService({ delayMs: 0 }), tickets, admin: new FakeAdminService({ auth, tickets }) }
}

const ServicesContext = createContext<AppServices | null>(null)

export function ServicesProvider({ services, children }: { services: AppServices; children: ReactNode }) {
  return <ServicesContext.Provider value={services}>{children}</ServicesContext.Provider>
}

export function useServices(): AppServices {
  const s = useContext(ServicesContext)
  if (!s) throw new Error('useServices must be used inside <ServicesProvider>')
  return s
}

/** The archetype list (loaded on first use); re-renders when it arrives. */
export function useArchetypes() {
  const { archetypes } = useServices()
  useSyncExternalStore(archetypes.subscribe, archetypes.version)
  useEffect(() => { void archetypes.load() }, [archetypes])
  return archetypes.get()
}

/**
 * Names opponents' decks by archetype (MTGTop8 names) where the cards they
 * showed match one, else by colors and play style (from the card list's types
 * and costs); other games keep their label. For games read straight from the
 * repository (`useMatches` already does this).
 */
export function useOpponentLabels(): (games: MatchResult[]) => MatchResult[] {
  const { decks, cards } = useServices()
  const index = useArchetypes()
  // The card list is big: ask for it once the page is idle, and label with it from the moment it has loaded
  // (not again for every later batch of looked-up cards). Pages opened afterwards have it from the start.
  const [loaded, setLoaded] = useState(() => CARDS_LOADED.has(cards))
  useEffect(() => {
    if (CARDS_LOADED.has(cards)) return
    let on = true
    const start = () => void cards.ready().then(() => { CARDS_LOADED.add(cards); if (on) setLoaded(true) })
    const idle = typeof requestIdleCallback === 'function' ? requestIdleCallback(start, { timeout: 2000 }) : undefined
    const timer = idle === undefined ? setTimeout(start, 0) : undefined
    return () => { on = false; if (idle !== undefined) cancelIdleCallback(idle); clearTimeout(timer) }
  }, [cards])
  return useCallback((games: MatchResult[]) => labelOpponents(games, index, (g) => g.format ?? decks.getDeck(g.deckId)?.format, loaded ? cards.byName : undefined), [index, decks, cards, loaded])
}
/** Card services whose list has loaded. */
const CARDS_LOADED = new WeakSet<object>()

/** Re-renders when deck data changes; returns all matches (a new array per change), opponents named by archetype. */
export function useMatches() {
  const { decks } = useServices()
  const raw = useSyncExternalStore(decks.subscribe, decks.allMatches)
  const label = useOpponentLabels()
  return useMemo(() => label(raw), [label, raw])
}

const NO_CLOUD: CloudStatus = { state: 'off', error: null, offer: null }

/** With the backend on: how the player's account data stands (reading, failed, an offer); 'off' otherwise. */
export function useCloud(): CloudStatus {
  const { decks } = useServices()
  return useSyncExternalStore(decks.subscribe, () => decks.cloud?.() ?? NO_CLOUD)
}

/** Re-renders when any deck changes (saved, hidden, removed, synced); returns the deck list. */
export function useDecks() {
  const { decks } = useServices()
  return useSyncExternalStore(decks.subscribe, decks.listDecks)
}

/** Re-renders on every sync phase change. */
export function useSyncPhase() {
  const { sync } = useServices()
  return useSyncExternalStore(sync.subscribe, () => sync.phase)
}

/** Re-renders on any Sync change: phase, problem, last synced time. */
export function useSyncState() {
  const { sync } = useServices()
  useSyncExternalStore(sync.subscribe, () => `${sync.phase}|${sync.problem ?? ''}|${sync.lastSyncedAt ?? ''}|${sync.lastAdded}|${sync.detailedLogs ?? ''}|${sync.allowTip ? 1 : 0}|${sync.syncedFrom?.at ?? ''}|${sync.syncedFrom?.tag ?? ''}`)
  return sync
}

export function useSettings() {
  const { settings } = useServices()
  return useSyncExternalStore(settings.subscribe, settings.get)
}

/** Re-renders when the data source (demo or the player's own) or the log source changes. */
export function useDataSource() {
  const { decks } = useServices()
  return useSyncExternalStore(decks.subscribe, () => decks.source?.() ?? 'demo')
}

export function useLogSource() {
  const { logs } = useServices()
  return useSyncExternalStore(logs.subscribe, logs.kind)
}

/**
 * The remembered folder: its state ('no-log' when it holds no Player.log,
 * 'stuck' when the browser won't answer about it; null without a folder) and
 * its name. Re-renders when either changes.
 */
export function useLogFolder(): { state: FolderState | null; name: string } {
  const { logs } = useServices()
  const snap = useSyncExternalStore(logs.subscribe, () => `${logs.kind() === 'folder' ? (logs.folderState?.() ?? 'ok') : ''}|${logs.folderName?.() ?? ''}`)
  const at = snap.indexOf('|')
  return { state: (snap.slice(0, at) || null) as FolderState | null, name: snap.slice(at + 1) }
}

/** Re-renders when the card list loads. */
export function useCards() {
  const { cards } = useServices()
  useSyncExternalStore(cards.subscribe, cards.version)
  return cards
}

/** The signed-in user (null when signed out); re-renders on sign-in and sign-out. */
export function useUser() {
  const { auth } = useServices()
  return useSyncExternalStore(auth.subscribe, auth.user)
}

/** The account's plan; re-renders on purchases, trials and sign-in. */
export function usePlan() {
  const { billing } = useServices()
  useSyncExternalStore(billing.subscribe, billing.state)
  return billing
}

export function useReady() {
  const { ready } = useServices()
  return useSyncExternalStore(ready.subscribe, ready.state)
}

export function useShare() {
  const { share } = useServices()
  return useSyncExternalStore(share.subscribe, share.settings)
}

/** A set's card ratings (loads them once); re-renders when they arrive. */
export function useRatings(set?: string) {
  const { ratings } = useServices()
  useSyncExternalStore(ratings.subscribe, ratings.version)
  useEffect(() => {
    if (set) void ratings.load(set)
  }, [ratings, set])
  return set ? ratings.get(set) : undefined
}

const NO_FACTS = new InMemoryCardFactsService()
/**
 * Card facts and the set list (loads them once, when `active`); re-renders when
 * they arrive. The files are large: the draft model passes `active` only while
 * a draft is showing, so the other pages never download them.
 */
export function useCardFacts(active = true): CardFactsService {
  const facts = useServices().facts ?? NO_FACTS
  useSyncExternalStore(facts.subscribe, facts.version)
  useEffect(() => {
    if (active) void facts.load()
  }, [facts, active])
  return facts
}

const NO_USAGE = new MemoryOverlayUsageStore()
/** The overlay's usage on this device; re-renders when a draft is saved or the pop-up opens. */
export function useOverlayUsage(): OverlayUsageStore {
  const usage = useServices().overlayUsage ?? NO_USAGE
  useSyncExternalStore(usage.subscribe, usage.version)
  return usage
}

/** One draft's set-aside marks (re-renders when they change); undefined without a key or marks. */
export function useDraftMarks(key: string | null) {
  const { draftMarks } = useServices()
  return useSyncExternalStore(draftMarks.subscribe, () => (key ? draftMarks.get(key) : undefined))
}

/** A deck's kept cards and dismissed swaps; re-renders when they change. */
export function useDeckPrefs(deckId: string) {
  const { deckPrefs } = useServices()
  return useSyncExternalStore(deckPrefs.subscribe, () => deckPrefs.get(deckId))
}

export function useLadders() {
  const { ladders } = useServices()
  return useSyncExternalStore(ladders.subscribe, ladders.list)
}

/** The auto-sync timer's state (re-renders when a wait starts, pauses or stops); undefined without one. */
export function useAutoSync(): AutoSyncState | undefined {
  const { autoSync } = useServices()
  const noop = (fn: () => void) => { void fn; return () => {} }
  useSyncExternalStore(autoSync?.subscribe ?? noop, () => (autoSync ? `${autoSync.running}|${autoSync.cycleStart}|${autoSync.paused}|${autoSync.lastError ?? ''}` : ''))
  return autoSync
}

/** A game's replay (loads once per game id); undefined while loading or when there's none. */
export function useReplay(gameId: string | undefined) {
  const { replays } = useServices()
  const [state, setState] = useState<{ id?: string; replay?: import('../log/gameLog').GameReplay }>({})
  useEffect(() => {
    let live = true
    if (!gameId) return
    void replays.get(gameId).then((r) => {
      if (live) setState({ id: gameId, replay: r })
    })
    return () => {
      live = false
    }
  }, [gameId, replays])
  return state.id === gameId ? { loading: false, replay: state.replay } : { loading: !!gameId, replay: undefined }
}

/** The last match-end sync (re-renders when one lands); null before any. */
export function useMatchEnded() {
  const { matchEndWatch: w } = useServices()
  const noop = (fn: () => void) => { void fn; return () => {} }
  return useSyncExternalStore(w?.subscribe ?? noop, () => w?.last ?? null)
}
