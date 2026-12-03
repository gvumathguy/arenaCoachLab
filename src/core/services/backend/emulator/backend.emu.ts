/**
 * The real backend services against the Firebase emulators, with a copy of
 * the live app's Firestore rules (backend/firestore.rules). Run with
 * `npm run test:emulator`; never part of `npm test`.
 */
import { FirebaseError } from 'firebase/app'
import { GoogleAuthProvider, getAuth, signInWithCredential } from 'firebase/auth'
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc } from 'firebase/firestore'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { Deck, MatchResult } from '../../../models'
import { InMemoryCardService } from '../../cardService'
import { BackendAuthService } from '../backendAuthService'
import { AccountSettings } from '../accountSettings'
import { CloudDeckRepository } from '../cloudDeckRepository'
import { ADMIN_SIGN_OUT_MESSAGE, SessionGuard } from '../sessionGuard'
import { LocalSettingsStore } from '../../settingsStore'
import { startBackend, type StartedBackend } from '../firebaseBackend'
import { EMULATOR_PROJECT } from '../firebaseConfig'
import { GatewayError } from '../gateway'
import { LIVE_CARDS, LIVE_DECK, LIVE_GAMES, LIVE_MATCH, LIVE_MATCH_NO_GAMES, LIVE_PRECON, LIVE_USER } from '../liveFixtures'
import { gameRecord, type Doc, type SyncMeta } from '../liveShape'

const HOST = (process.env.FIRESTORE_EMULATOR_HOST ?? '127.0.0.1:8080').split(':')[0]
const cards = new InMemoryCardService(LIVE_CARDS)
let n = 0
const started: StartedBackend[] = []

/** One browser: its own Firebase app (and so its own signed-in user). */
function device(): StartedBackend {
  const b = startBackend({
    target: 'emulator',
    host: HOST,
    name: `device-${++n}`,
    // The Auth emulator takes a made-up Google id token; no window to open in tests.
    googleSignIn: (auth) => signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: 'google-1', email: 'google@example.com', email_verified: true, name: 'Google Player' }))),
    // deleteAccount: the real call, to the test-only stand-in on the functions emulator (backend/functions).
  })
  started.push(b)
  return b
}

function player(b: StartedBackend) {
  const auth = new BackendAuthService(Promise.resolve(b.auth))
  const repo = new CloudDeckRepository({ cloud: Promise.resolve(b.cloud), auth, cards })
  return { auth, repo }
}

async function wipe() {
  await fetch(`http://${HOST}:8080/emulator/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents`, { method: 'DELETE' })
  await fetch(`http://${HOST}:9099/emulator/v1/projects/${EMULATOR_PROJECT}/accounts`, { method: 'DELETE' })
}

const denied = async (p: Promise<unknown>) => {
  await expect(p).rejects.toSatisfy((e) => (e instanceof FirebaseError || e instanceof GatewayError) && e.code === 'permission-denied')
}

const deck: Deck = {
  id: 'deck-guid-9',
  name: 'Mono Red',
  format: 'Standard',
  colors: ['R'],
  cards: [
    { name: 'Monastery Swiftspear', count: 4, colors: ['R'], type: 'creature', grpId: 201, manaValue: 1, manaCost: '{R}' },
    { name: 'Mountain', count: 20, colors: [], type: 'land', grpId: 202, manaValue: 0 },
  ],
  sideboard: [{ name: 'Cut Down', count: 2, colors: ['B'], type: 'spell', grpId: 103, manaValue: 1, manaCost: '{B}' }],
  source: 'arena',
  updatedAt: '2026-12-01T08:00:00.000Z',
}
const turns = (k: number) => Array.from({ length: k }, (_, i): [number, number] => [20 - i, 20 - 2 * i])
const game = (over: Partial<MatchResult> = {}): MatchResult => ({
  id: 'm-9', matchId: 'm-9', gameNo: 1, deckId: deck.id, format: 'Standard', playedAt: '2026-12-01T09:12:00.000Z', won: true, opponentColors: ['G'],
  opponentCards: ['Llanowar Elves'], onPlay: true, turns: 6, gameTurns: 11, endReason: 'Game', bo: 'Bo3', minutes: 12, keptCards: 6, landsInOpener: 3,
  landsByTurn: [1, 2, 3, 3, 4, 5], drawn: ['Monastery Swiftspear'], timeline: { life: turns(6), board: turns(6), hand: turns(6) }, opponentName: 'Rival#54321',
  eventId: 'Traditional_Ladder', eventName: 'Ranked Standard · Bo3', gameWins: 2, gameLosses: 0, matchOutcome: 'win', ...over,
})
const SYNC: SyncMeta = { at: '2026-12-01T10:00:00.000Z', source: 'web (Lab)', logsRead: 2, detailedLogsEnabled: true, playerId: 'WIZ123', playerName: 'Player#12345' }
const GAMES = [game(), game({ id: 'm-9-g2', gameNo: 2, postBoard: true, playedAt: '2026-12-01T09:30:00.000Z', onPlay: false })]

beforeAll(async () => {
  const up = await fetch(`http://${HOST}:8080/`).then((r) => r.ok, () => false)
  if (!up) throw new Error('The Firestore emulator is not running. Use `npm run test:emulator`.')
  await wipe()
})
afterEach(async () => {
  await Promise.all(started.splice(0).map((b) => b.stop()))
  await wipe()
})
afterAll(wipe)

describe('safety', () => {
  it('starts only on the emulator target', () => {
    expect(() => startBackend({ target: 'live', name: 'never' })).toThrow(/production build only/i)
    expect(() => startBackend({ target: 'staging', name: 'never' })).toThrow(/emulator or live only/i)
  })

  it('runs on the demo project, with Auth on the emulator', () => {
    const b = device()
    expect(b.app.options.projectId).toBe('demo-arenacoach')
    expect(getAuth(b.app).emulatorConfig).toMatchObject({ host: HOST, port: 9099 })
  })
})

describe('accounts (Firebase Auth emulator)', () => {
  it('a profile write that runs out of time is said in the console, not swallowed (the sign-in still works)', async () => {
    const b = startBackend({ target: 'emulator', host: HOST, name: `device-${++n}`, profileWriteTimeoutMs: 0 })
    started.push(b)
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    try {
      const auth = new BackendAuthService(Promise.resolve(b.auth))
      await auth.createAccount('w@example.com', 'secret-one')
      expect(auth.user()?.email).toBe('w@example.com')
      expect(warn).toHaveBeenCalledWith(expect.stringMatching(/profile/i), expect.anything())
    } finally {
      warn.mockRestore()
    }
  })

  it('signs up, writes the profile, signs out and back in to the same account', async () => {
    const b = device()
    const { auth } = player(b)
    const made = await auth.createAccount('a@example.com', 'secret-one')
    expect(made).toMatchObject({ email: 'a@example.com', anonymous: false, admin: false })
    const profile = (await getDoc(doc(b.db, 'users', made.uid))).data()!
    expect(profile.displayName).toBe('a@example.com')
    expect(typeof profile.createdAt).toBe('string')
    auth.signOut()
    await b.auth.signOut()
    expect(auth.user()).toBeNull()
    expect((await auth.signIn('a@example.com', 'secret-one')).uid).toBe(made.uid)
  })

  it('sends the verification email at sign-up and a reset link on request', async () => {
    const { auth } = player(device())
    await auth.createAccount('mail@example.com', 'secret-one')
    await auth.sendPasswordReset('mail@example.com')
    const { oobCodes: all } = (await (await fetch(`http://${HOST}:9099/emulator/v1/projects/${EMULATOR_PROJECT}/oobCodes`)).json()) as { oobCodes: { email: string; requestType: string }[] }
    const oobCodes = all.filter((c) => c.email === 'mail@example.com')
    expect(oobCodes.map((c) => c.requestType).sort()).toEqual(['PASSWORD_RESET', 'VERIFY_EMAIL'])
  })

  it('says what went wrong in the live app’s words', async () => {
    const { auth } = player(device())
    await auth.createAccount('a@example.com', 'secret-one')
    await expect(auth.createAccount('a@example.com', 'secret-one')).rejects.toThrow('An account with that email already exists. Sign in instead.')
    await expect(auth.signIn('a@example.com', 'wrong-one')).rejects.toThrow('Wrong email or password.')
    await expect(auth.createAccount('b@example.com', 'seven77')).rejects.toThrow('Use at least 8 characters for the password.')
    await expect(auth.createAccount('not-an-email', 'secret-one')).rejects.toThrow('That email address looks wrong.')
  })

  it('signs in with Google and writes the profile', async () => {
    const b = device()
    const { auth } = player(b)
    const g = await auth.signInWithGoogle()
    expect(g).toMatchObject({ email: 'google@example.com', displayName: 'Google Player', anonymous: false })
    expect((await getDoc(doc(b.db, 'users', g.uid))).data()).toMatchObject({ displayName: 'Google Player' })
    // The same Google account signs in again as the same user.
    expect((await player(device()).auth.signInWithGoogle()).uid).toBe(g.uid)
  })

  // The Auth emulator refuses to link a password whose email is the account's own (EMAIL_EXISTS in its signUp;
  // real Firebase Auth allows it, and the live app relies on that). Check on a staging project.
  it.todo('links a password to an account made with Google (setPassword)')

  it('has no guest accounts', () => {
    const { auth } = player(device())
    expect(() => auth.continueAsGuest()).toThrow('Sign in to continue.')
  })

  it('deletes the account and its data', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: GAMES, sync: SYNC })
    await repo.whenIdle()
    expect((await serverDocs(`users/${u.uid}/arenaGames`)).length).toBe(2)
    await auth.deleteAccount()
    expect(auth.user()).toBeNull()
    // The callable (on the functions emulator) deleted users/{uid}, everything under it, and the login.
    expect(await serverDoc(`users/${u.uid}`)).toBeNull()
    for (const c of ['arenaGames', 'arenaMatches', 'arenaDecks', 'syncs', 'stats']) expect(await serverDocs(`users/${u.uid}/${c}`)).toEqual([])
    await expect(auth.signIn('a@example.com', 'secret-one')).rejects.toThrow('Wrong email or password.')
    // A new account with the same email is another uid: the old one's data is gone with it.
    const again = player(device())
    const fresh = await again.auth.createAccount('a@example.com', 'secret-one')
    expect(fresh.uid).not.toBe(u.uid)
  })
})

describe('the player’s games (Firestore emulator, live rules)', () => {
  it('saves a Sync in the live shape and reads it back the same on another device', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: GAMES, ranks: [{ ladder: 'Constructed', tier: 'Gold', level: 2, step: 3, season: 41, won: 12, lost: 9, at: '2026-12-01T09:59:00.000Z' }], sync: SYNC })
    await repo.whenIdle()
    expect(repo.cloud().state).toBe('ready')

    // The documents the live app reads.
    const user = doc(b.db, 'users', u.uid)
    expect((await getDoc(doc(user, 'arenaDecks', 'deck-guid-9'))).data()).toMatchObject({ arenaDeckId: 'deck-guid-9', name: 'Mono Red', format: 'Standard', mainboard: [{ grpId: 201, count: 4, name: 'Monastery Swiftspear' }, { grpId: 202, count: 20, name: 'Mountain' }], savedAt: SYNC.at })
    expect((await getDoc(doc(user, 'arenaMatches', 'm-9'))).data()).toEqual({
      matchId: 'm-9', result: 'win', arenaDeckId: 'deck-guid-9', arenaDeckName: 'Mono Red', opponent: 'Rival#54321', eventId: 'Traditional_Ladder', onPlay: true,
      gameWins: 2, gameLosses: 0, startedAt: '2026-12-01T09:00:00.000Z', endedAt: '2026-12-01T09:30:00.000Z', arenaPlayerId: 'WIZ123', arenaPlayerName: 'Player#12345', savedAt: SYNC.at,
    })
    const g2 = (await getDoc(doc(user, 'arenaGames', 'm-9_2'))).data()!
    expect(Object.keys(g2).sort()).toEqual(['complete', 'data', 'deck_name', 'ended_at', 'format', 'match_type', 'savedAt'])
    expect(g2.savedAt).toBeInstanceOf(Timestamp)
    expect(gameRecord(g2)).toMatchObject({ match_id: 'm-9', game_number: 2, won: true, on_play: false, deck_id: 'deck-guid-9', match_type: 'Bo3' })
    expect((await getDoc(user)).data()).toMatchObject({
      displayName: 'a@example.com', arenaPlayerId: 'WIZ123', arenaPlayerName: 'Player#12345', arenaAccounts: ['WIZ123'], arenaAccountTags: { WIZ123: 'Player#12345' },
      lastLogSyncAt: SYNC.at, lastLogSyncSource: 'web (Lab)', archiveMatchCount: 1, archiveDeckCount: 1,
      lastLogSync: { at: SYNC.at, source: 'web (Lab)', logsRead: 2, decksSeen: 1, matchesSeen: 1, newMatches: 1, detailedLogsEnabled: true },
      rank: { constructed: { tier: 'Gold', level: 2, step: 3, won: 12, lost: 9 }, seasonOrdinal: 41, updatedAt: '2026-12-01T09:59:00.000Z' },
    })
    expect((await getDocs(collection(user, 'syncs'))).size).toBe(1)

    // Another browser, same account.
    const other = player(device())
    await other.auth.signIn('a@example.com', 'secret-one')
    await other.repo.whenIdle()
    expect(other.repo.allMatches()).toEqual(GAMES)
    expect(other.repo.listDecks()).toEqual([{ ...deck, sideboard: [{ ...deck.sideboard![0], kind: 'instant' }] }])
    expect(other.repo.ranks()).toEqual([{ ladder: 'Constructed', tier: 'Gold', level: 2, step: 3, season: 41, won: 12, lost: 9, at: '2026-12-01T09:59:00.000Z' }])
  })

  it('syncing the same log again stores nothing twice', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: GAMES, sync: SYNC })
    repo.importData({ decks: [deck], matches: GAMES, sync: { ...SYNC, at: '2026-12-01T11:00:00.000Z' } })
    await repo.whenIdle()
    const user = doc(b.db, 'users', u.uid)
    expect((await getDocs(collection(user, 'arenaMatches'))).size).toBe(1)
    expect((await getDocs(collection(user, 'arenaGames'))).size).toBe(2)
    expect((await getDocs(collection(user, 'syncs'))).size).toBe(2)
    expect((await getDoc(user)).data()).toMatchObject({ archiveMatchCount: 1, lastLogSync: { newMatches: 0 } })
  })

  it('reads an existing player’s games as the live app stored them, and only adds to them', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    await repo.whenIdle()
    // What the live app's sync wrote for this account (client writes, as the Flutter app makes them).
    const user = doc(b.db, 'users', u.uid)
    const { isAdFree: _serverOnly, ...profile } = LIVE_USER
    await setDoc(user, profile, { merge: true })
    for (const d of [LIVE_DECK, LIVE_PRECON]) await setDoc(doc(user, 'arenaDecks', d.arenaDeckId as string), d)
    for (const m of [LIVE_MATCH, LIVE_MATCH_NO_GAMES]) await setDoc(doc(user, 'arenaMatches', m.matchId as string), m)
    for (const [i, g] of LIVE_GAMES.entries()) await setDoc(doc(user, 'arenaGames', `match-1_${i + 1}`), { ...g, savedAt: serverTimestamp() })

    const lab = player(device())
    await lab.auth.signIn('a@example.com', 'secret-one')
    await lab.repo.whenIdle()
    expect(new Set(lab.repo.allMatches().map((m) => m.matchId)).size).toBe(2) // the live app's archiveMatchCount
    expect(lab.repo.allMatches()).toHaveLength(4)
    expect(lab.repo.getMatch('match-1').map((g) => g.won)).toEqual([true, false, true])
    expect(lab.repo.listDecks().map((d) => d.name).sort()).toEqual(['CC ANB W (Precon)', 'Golgari Midrange'])
    expect(lab.repo.ranks().map((r) => `${r.ladder} ${r.tier}`)).toEqual(['Constructed Gold', 'Limited Mythic'])

    // The Lab syncs the same match from the log: the match stays one document, the game keeps every live field.
    const before = gameRecord((await getDoc(doc(user, 'arenaGames', 'match-1_1'))).data()!)
    lab.repo.importData({ decks: [], matches: [game({ id: 'match-1', matchId: 'match-1', deckId: 'deck-guid-1' })], sync: SYNC })
    await lab.repo.whenIdle()
    expect(lab.repo.cloud().state).toBe('ready')
    const after = gameRecord((await getDoc(doc(user, 'arenaGames', 'match-1_1'))).data()!)
    expect(after).toMatchObject(before)
    expect((after.lab as Doc).game).toMatchObject({ id: 'match-1', timeline: { life: turns(6) } })
    expect((await getDoc(doc(user, 'arenaMatches', 'match-1'))).data()).toEqual(LIVE_MATCH)
    expect((await getDocs(collection(user, 'arenaMatches'))).size).toBe(2)
    expect((await getDoc(user)).data()).toMatchObject({ archiveMatchCount: 2, createdAt: expect.any(String) })
  })

  it('takes a season of games with full detail and a 100-card deck (real-size documents, more than one batch)', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    await repo.whenIdle()
    const big: Deck = { ...deck, id: 'brawl-1', format: 'Brawl', cards: Array.from({ length: 100 }, (_, i) => ({ name: `Card ${i}`, count: 1, colors: ['R' as const], type: 'spell' as const, grpId: 1000 + i, manaValue: 3, manaCost: '{2}{R}', commander: i === 0 || undefined })), history: Array.from({ length: 20 }, (_, i) => ({ at: `2026-11-${String(i + 1).padStart(2, '0')}T00:00:00.000Z`, added: [{ name: 'A card with a long name', count: 1 }], removed: [{ name: 'Another long card name', count: 1 }] })) }
    const many = Array.from({ length: 450 }, (_, i) => game({ id: `s-${i}`, matchId: `s-${i}`, deckId: 'brawl-1', format: 'Brawl', brawlVariant: 'Historic Brawl', bo: 'Bo1', gameWins: 1, playedAt: new Date(Date.UTC(2026, 10, 1, 0, i)).toISOString(), turns: 30, landsByTurn: Array.from({ length: 30 }, (_, k) => k), timeline: { life: turns(30), board: turns(30), hand: turns(30) }, drawn: Array.from({ length: 40 }, (_, k) => `Drawn card number ${k}`), opponentCards: Array.from({ length: 30 }, (_, k) => `Opponent card number ${k}`) }))
    repo.importData({ decks: [big], matches: many, sync: SYNC })
    await repo.whenIdle()
    expect(repo.cloud().error).toBeNull()
    const user = doc(b.db, 'users', u.uid)
    expect((await getDocs(collection(user, 'arenaMatches'))).size).toBe(450)
    expect((await getDocs(collection(user, 'arenaGames'))).size).toBe(450)
    const stored = (await getDoc(doc(user, 'arenaDecks', 'brawl-1'))).data()!
    expect((stored.mainboard as unknown[]).length).toBe(99)
    expect(stored.lab).toMatchObject({ format: 'Brawl', commander: [{ grpId: 1000, count: 1 }] })
    expect('format' in stored).toBe(false)
  })

  it('Delete my data removes what was synced and keeps the account', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: GAMES, sync: SYNC })
    await repo.whenIdle()
    repo.reset()
    await repo.whenIdle()
    const user = doc(b.db, 'users', u.uid)
    for (const c of ['arenaDecks', 'arenaMatches', 'arenaGames', 'syncs']) expect((await getDocs(collection(user, c))).size).toBe(0)
    const left = (await getDoc(user)).data()!
    expect(left).toEqual({ createdAt: expect.any(String), displayName: 'a@example.com', tutorialDone: true })
    expect(auth.user()?.uid).toBe(u.uid)
  })
})

describe('documents the live app stored', () => {
  /** An account as the Flutter app's sync left it (client writes, as it makes them). */
  async function liveAccount(over: { deck?: Doc } = {}) {
    const b = device()
    const { auth } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    const user = doc(b.db, 'users', u.uid)
    const { isAdFree: _serverOnly, ...profile } = LIVE_USER
    await setDoc(user, profile, { merge: true })
    for (const d of [over.deck ?? LIVE_DECK, LIVE_PRECON]) await setDoc(doc(user, 'arenaDecks', d.arenaDeckId as string), d)
    for (const m of [LIVE_MATCH, LIVE_MATCH_NO_GAMES]) await setDoc(doc(user, 'arenaMatches', m.matchId as string), m)
    for (const [i, g] of LIVE_GAMES.entries()) await setDoc(doc(user, 'arenaGames', `match-1_${i + 1}`), { ...g, savedAt: serverTimestamp() })
    await setDoc(doc(user, 'syncs', 's1'), LIVE_USER.lastLogSync as Doc)
    await setDoc(doc(user, 'stats', 'summary'), { v: 1, updatedAt: serverTimestamp(), d: {}, mo: {}, t: {} })
    const lab = player(device())
    await lab.auth.signIn('a@example.com', 'secret-one')
    await lab.repo.whenIdle()
    return { b, user, lab }
  }

  it('a Lab sync leaves a live deck’s owner, save time and card names as they were, and adds only `lab`', async () => {
    // Synced by the live app from another Arena account; one card (999) the Lab's card list cannot name.
    const stored = { ...LIVE_DECK, arenaPlayerId: 'OTHER', arenaPlayerName: 'Alt#99999', mainboard: [{ grpId: 101, count: 4, name: 'Llanowar Elves' }, { grpId: 999, count: 2, name: 'Brand New Card' }] }
    const { user, lab } = await liveAccount({ deck: stored })
    const fromLog = lab.repo.getDeck('deck-guid-1')!
    expect(fromLog.cards.map((c) => c.name)).toEqual(['Llanowar Elves', 'Unknown card #999'])
    lab.repo.importData({ decks: [fromLog], matches: [game({ id: 'match-1', matchId: 'match-1', deckId: 'deck-guid-1' })], sync: SYNC })
    await lab.repo.whenIdle()
    expect(lab.repo.cloud()).toMatchObject({ state: 'ready', error: null })
    const after = (await getDoc(doc(user, 'arenaDecks', 'deck-guid-1'))).data()!
    const { lab: added, ...rest } = after
    expect(rest).toEqual(stored)
    expect(added).toEqual({ v: 1, format: 'Standard', colors: ['G'] })
  })

  it('Delete my data removes everything synced to the account, the live app’s documents included, and marks the tutorial seen', async () => {
    const { user, lab } = await liveAccount()
    expect(lab.repo.allMatches()).toHaveLength(4)
    lab.repo.reset()
    await lab.repo.whenIdle()
    for (const c of ['arenaDecks', 'arenaMatches', 'arenaGames', 'syncs', 'stats']) expect((await getDocs(collection(user, c))).size).toBe(0)
    expect((await getDoc(user)).data()).toEqual({ displayName: 'a@example.com', createdAt: '2026-09-01T00:00:00.000Z', tutorialDone: true }) // the name: the sign-in's profile write, as in the live app
    // Another device of the same account finds nothing either.
    const other = player(device())
    await other.auth.signIn('a@example.com', 'secret-one')
    await other.repo.whenIdle()
    expect(other.repo.allMatches()).toEqual([])
  })
})

describe('whose data (shared computers)', () => {
  it('signing out leaves nothing of the player in the repository, and the next account gets none of it', async () => {
    const b = device()
    const { auth, repo } = player(b)
    await auth.createAccount('a@example.com', 'secret-one')
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: GAMES, sync: SYNC })
    await repo.whenIdle()
    auth.signOut()
    await b.auth.signOut()
    expect(repo.allMatches()).toEqual([])
    expect(repo.importData({ decks: [deck], matches: [game({ id: 'x', matchId: 'x' })], sync: SYNC })).toBe(0)
    const second = await auth.createAccount('b@example.com', 'secret-one')
    await repo.whenIdle()
    expect(repo.allMatches()).toEqual([])
    expect((await getDocs(collection(b.db, 'users', second.uid, 'arenaMatches'))).size).toBe(0)
  })
})

describe('failures', () => {
  it('a document the server refuses fails alone: the rest of the batch is written', async () => {
    const b = device()
    const u = await player(b).auth.createAccount('a@example.com', 'secret-one')
    const small = { data: '{}', ended_at: null, deck_name: null, format: null, match_type: null, complete: true }
    const res = await b.cloud.write(u.uid, { games: [{ id: 'ok_1', doc: small }, { id: 'huge_1', doc: { ...small, data: 'x'.repeat(1_200_000) } }, { id: 'ok_2', doc: small }] })
    expect(res.failed).toEqual(['arenaGames/huge_1'])
    expect((await getDocs(collection(b.db, 'users', u.uid, 'arenaGames'))).docs.map((d) => d.id).sort()).toEqual(['ok_1', 'ok_2'])
  })

  it('a very long Bo3 is saved: its games are trimmed to fit', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    await repo.whenIdle()
    const long = (k: number) => Array.from({ length: k }, (_, i): [number, number] => [i, i])
    const bo3 = [1, 2, 3].map((n) => game({ id: n === 1 ? 'long' : `long-g${n}`, matchId: 'long', gameNo: n as 1 | 2 | 3, timeline: { life: long(40_000), board: long(40_000), hand: long(40_000) } }))
    repo.importData({ decks: [deck], matches: bo3, sync: SYNC })
    await repo.whenIdle()
    expect(repo.cloud()).toMatchObject({ state: 'ready', error: null })
    const stored = await getDocs(collection(b.db, 'users', u.uid, 'arenaGames'))
    expect(stored.size).toBe(3)
    for (const d of stored.docs) expect(((gameRecord(d.data()).lab as Doc).game as Doc).timeline).toBeUndefined()
    expect((await getDocs(collection(b.db, 'users', u.uid, 'arenaMatches'))).size).toBe(1)
  })

  it('reading the account gives up with a message instead of loading forever', async () => {
    const slow = startBackend({ target: 'emulator', host: HOST, name: `device-${++n}`, readTimeoutMs: 0 })
    started.push(slow)
    const u = await slow.auth.createAccount('a@example.com', 'secret-one')
    await expect(slow.cloud.read(u.uid)).rejects.toSatisfy((e) => e instanceof GatewayError && e.code === 'timeout')
    const { auth, repo } = player(slow)
    await auth.ready()
    expect(auth.user()?.uid).toBe(u.uid)
    await repo.whenIdle()
    expect(repo.cloud()).toMatchObject({ state: 'error', error: 'Reading your account took too long. Check your connection and try again.' })
  })
})

/** Writes a document as the server would (the emulator's owner token skips the rules). */
async function asServer(path: string, fields: Record<string, unknown> | null) {
  const url = `http://${HOST}:8080/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents/${path}`
  const res = await fetch(url, { method: fields ? 'PATCH' : 'DELETE', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: fields ? JSON.stringify({ fields }) : undefined })
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
}

describe('the live rules (backend/firestore.rules)', () => {
  it('deny a blocked player’s writes (they may still read), and the next Sync after the block lifts saves the games', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: [game({ id: 'before', matchId: 'before' })], sync: SYNC })
    await repo.whenIdle()
    await asServer(`blocked/${u.uid}`, { reason: { stringValue: 'test' } })
    const mine = doc(b.db, 'users', u.uid)
    await denied(setDoc(doc(mine, 'arenaMatches', 'x'), { matchId: 'x', result: 'win' }))
    await denied(setDoc(doc(mine, 'arenaGames', 'x_1'), { data: '{}' }))
    await denied(setDoc(doc(mine, 'arenaDecks', 'x'), { arenaDeckId: 'x', name: 'X' }))
    expect((await getDocs(collection(mine, 'arenaMatches'))).size).toBe(1)

    // A Sync while blocked: refused, the games stay here, the state says so.
    repo.importData({ decks: [deck], matches: GAMES, sync: SYNC })
    await repo.whenIdle()
    expect(repo.cloud().state).toBe('error')
    expect(repo.allMatches()).toHaveLength(3)
    expect((await getDocs(collection(mine, 'arenaGames'))).size).toBe(1)
    expect((await getDocs(collection(mine, 'arenaMatches'))).size).toBe(1)

    // Unblocked: the next Sync recovers everything.
    await asServer(`blocked/${u.uid}`, null)
    repo.importData({ decks: [deck], matches: GAMES, sync: SYNC })
    await repo.whenIdle()
    expect(repo.cloud()).toMatchObject({ state: 'ready', error: null })
    expect((await getDocs(collection(mine, 'arenaGames'))).size).toBe(3)
    expect((await getDocs(collection(mine, 'arenaMatches'))).size).toBe(2)
    expect((await getDoc(mine)).data()).toMatchObject({ archiveMatchCount: 2 })
  })

  it('accept the Lab’s additive fields: `lab` on decks and inside games, `labRanks` on the profile', async () => {
    const b = device()
    const u = await player(b).auth.createAccount('a@example.com', 'secret-one')
    const mine = doc(b.db, 'users', u.uid)
    await setDoc(mine, { labRanks: [{ ladder: 'Constructed', tier: 'Gold', level: 2, season: 41 }] }, { merge: true })
    await setDoc(doc(mine, 'arenaDecks', 'd1'), { ...LIVE_DECK, lab: { v: 1, format: 'Standard', colors: ['G'], hidden: true, history: [] } })
    await setDoc(doc(mine, 'arenaDecks', 'd1'), { lab: { v: 1, format: 'Pioneer', colors: ['G'] } }, { mergeFields: ['lab'] })
    await setDoc(doc(mine, 'arenaGames', 'g_1'), { data: JSON.stringify({ match_id: 'g', game_number: 1, lab: { v: 1, game: { id: 'g' } } }), complete: true, savedAt: serverTimestamp() })
    expect((await getDoc(doc(mine, 'arenaDecks', 'd1'))).data()).toMatchObject({ name: 'Golgari Midrange', lab: { v: 1, format: 'Pioneer', colors: ['G'] } })
    expect(((await getDoc(doc(mine, 'arenaDecks', 'd1'))).data()!.lab as Doc).hidden).toBeUndefined()
  })


  async function twoPlayers() {
    const a = device()
    const pa = player(a)
    const ua = await pa.auth.createAccount('a@example.com', 'secret-one')
    await pa.repo.whenIdle()
    pa.repo.importData({ decks: [deck], matches: GAMES, sync: SYNC })
    await pa.repo.whenIdle()
    const other = device()
    const ub = await player(other).auth.createAccount('b@example.com', 'secret-one')
    return { a, ua, other, ub }
  }

  it('deny another player reading or writing someone’s games, decks and profile', async () => {
    const { ua, other } = await twoPlayers()
    const theirs = doc(other.db, 'users', ua.uid)
    await denied(getDoc(theirs))
    await denied(getDocs(collection(theirs, 'arenaMatches')))
    await denied(getDoc(doc(theirs, 'arenaGames', 'm-9_1')))
    await denied(getDocs(collection(theirs, 'arenaDecks')))
    await denied(setDoc(doc(theirs, 'arenaMatches', 'm-9'), { matchId: 'm-9', result: 'loss' }, { merge: true }))
    await denied(setDoc(doc(theirs, 'arenaGames', 'forged_1'), { data: '{}' }))
    await denied(setDoc(theirs, { displayName: 'taken over' }, { merge: true }))
    await denied(deleteDoc(doc(theirs, 'arenaMatches', 'm-9')))
    await denied(other.cloud.read(ua.uid))
    expect(await other.cloud.write(ua.uid, { matches: [{ id: 'x', doc: { matchId: 'x', result: 'win' } }] })).toEqual({ failed: ['arenaMatches/x'] })
  })

  it('deny everything to someone signed out', async () => {
    const { ua } = await twoPlayers()
    const out = device()
    await denied(getDoc(doc(out.db, 'users', ua.uid)))
    await denied(getDocs(collection(out.db, 'users', ua.uid, 'arenaMatches')))
    await denied(setDoc(doc(out.db, 'users', ua.uid, 'arenaMatches', 'x'), { matchId: 'x' }))
  })

  it('deny a player giving themselves a plan, credits or a trial of their own making', async () => {
    const { a, ua } = await twoPlayers()
    const mine = doc(a.db, 'users', ua.uid)
    await denied(setDoc(mine, { isPro: true }, { merge: true }))
    await denied(setDoc(mine, { isCoach: true, coachExpiresAt: '2099-01-01T00:00:00.000Z' }, { merge: true }))
    await denied(setDoc(mine, { isAdFree: true }, { merge: true }))
    await denied(setDoc(mine, { exportCredits: 99 }, { merge: true }))
    await denied(setDoc(mine, { trial: { startedAt: '2020-01-01T00:00:00.000Z', endsAt: '2099-01-01T00:00:00.000Z' } }, { merge: true }))
    await denied(setDoc(mine, { forceSignOutAt: serverTimestamp() }, { merge: true }))
  })

  it('deny writes to server-only and validated collections in the wrong shape', async () => {
    const { a, ua } = await twoPlayers()
    const mine = doc(a.db, 'users', ua.uid)
    await denied(setDoc(doc(mine, 'coachUsage', '2026-12-02'), { count: 0 }))
    await denied(setDoc(doc(mine, 'coachThreads', 't1'), { title: 'mine' }))
    await denied(setDoc(doc(mine, 'stats', 'summary'), { v: 1, anything: 'goes' }))
    await denied(setDoc(doc(mine, 'stats', 'other'), { v: 1, updatedAt: serverTimestamp(), d: {}, mo: {}, t: {} }))
    await denied(setDoc(doc(mine, 'exports', 'e1'), { at: serverTimestamp(), source: 'credit' }))
    await denied(setDoc(doc(mine, 'overlayDrafts', 'd1'), { anything: 'goes' }))
    await denied(setDoc(doc(a.db, 'blocked', ua.uid), { reason: 'self' }))
    await denied(setDoc(doc(a.db, 'admins', ua.uid), { email: 'a@example.com' }))
  })

  it('allow the owner the same writes', async () => {
    const { a, ua } = await twoPlayers()
    const mine = doc(a.db, 'users', ua.uid)
    expect((await getDocs(collection(mine, 'arenaMatches'))).size).toBe(1)
    await setDoc(doc(mine, 'stats', 'summary'), { v: 1, updatedAt: serverTimestamp(), d: {}, mo: {}, t: {} })
  })
})

/** Reads a document as the server would (null when missing). */
async function serverDoc(path: string): Promise<unknown> {
  const res = await fetch(`http://${HOST}:8080/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer owner' } })
  return res.status === 404 ? null : res.json()
}
/** Lists a collection as the server would. */
async function serverDocs(path: string): Promise<unknown[]> {
  const res = await fetch(`http://${HOST}:8080/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents/${path}`, { headers: { Authorization: 'Bearer owner' } })
  return ((await res.json()) as { documents?: unknown[] }).documents ?? []
}
/** Sets fields of a document as the server would, leaving its other fields alone. */
async function asServerFields(path: string, fields: Record<string, unknown>) {
  const mask = Object.keys(fields).map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&')
  const res = await fetch(`http://${HOST}:8080/v1/projects/${EMULATOR_PROJECT}/databases/(default)/documents/${path}?${mask}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ fields }) })
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`)
}
const until = async (ok: () => boolean, what: string, ms = 10_000) => {
  const end = Date.now() + ms
  while (!ok()) {
    if (Date.now() > end) throw new Error(`Timed out waiting for ${what}`)
    await new Promise((r) => setTimeout(r, 50))
  }
}
const memoryStore = () => {
  const m = new Map<string, string>()
  return { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k) }
}

describe('what ends a session (server-written documents, seeded through the emulator REST API)', () => {
  async function signedIn() {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('s@example.com', 'secret-one')
    const guard = new SessionGuard({ auth, session: Promise.resolve(b.session), store: memoryStore() })
    await until(() => guard.view().checked, 'the block check')
    return { b, auth, repo, u, guard }
  }

  it('a block an admin writes (blocked/{uid}) signs the player out and shows the reason', async () => {
    const { auth, u, guard, repo } = await signedIn()
    expect(guard.view()).toEqual({ checked: true, blocked: null, suspended: null })
    await asServer(`blocked/${u.uid}`, { blockedAt: { timestampValue: new Date().toISOString() }, blockedBy: { stringValue: 'admin-uid' }, reason: { stringValue: 'Spam in ladders' } })
    await until(() => auth.user() === null, 'the sign-out')
    expect(guard.view().suspended).toEqual({ reason: 'Spam in ladders' })
    // Nothing is written meanwhile.
    expect(repo.canSync()).toBe(false)
  })

  it('an account blocked before signing in is signed out at once', async () => {
    const b = device()
    const { auth } = player(b)
    const u = await auth.createAccount('t@example.com', 'secret-one')
    auth.signOut()
    await b.auth.signOut()
    await asServer(`blocked/${u.uid}`, { reason: { stringValue: '' } })
    const guard = new SessionGuard({ auth, session: Promise.resolve(b.session), store: memoryStore() })
    // The block is seen while the sign-in finishes: it ends signed out (the blocked page shows, not the app).
    await expect(auth.signIn('t@example.com', 'secret-one')).rejects.toMatchObject({ code: 'signed-out' })
    expect(auth.user()).toBeNull()
    expect(guard.view().suspended).toEqual({ reason: '' })
  })

  it('a sign-in refused because an admin disabled the account comes back as user-disabled', async () => {
    const b = device()
    const { auth } = player(b)
    const u = await auth.createAccount('d@example.com', 'secret-one')
    auth.signOut()
    await b.auth.signOut()
    const res = await fetch(`http://${HOST}:9099/identitytoolkit.googleapis.com/v1/projects/${EMULATOR_PROJECT}/accounts:update`, { method: 'POST', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify({ localId: u.uid, disableUser: true }) })
    expect(res.ok).toBe(true)
    await expect(auth.signIn('d@example.com', 'secret-one')).rejects.toMatchObject({ code: 'user-disabled', message: 'This account has been disabled.' })
  })

  it('an admin’s sign-out on all devices (forceSignOutAt newer than this sign-in) signs the player out with the live message', async () => {
    const { auth, u, guard } = await signedIn()
    await asServerFields(`users/${u.uid}`, { forceSignOutAt: { timestampValue: new Date(Date.now() - 60_000).toISOString() } })
    await new Promise((r) => setTimeout(r, 500))
    expect(auth.user()?.uid).toBe(u.uid)
    await asServerFields(`users/${u.uid}`, { forceSignOutAt: { timestampValue: new Date(Date.now() + 1000).toISOString() } })
    await until(() => auth.user() === null, 'the sign-out')
    expect(guard.takeMessage()).toBe(ADMIN_SIGN_OUT_MESSAGE)
  })

  it('compares forceSignOutAt with the account’s sign-in time from Auth, not when the page loaded', async () => {
    const b = device()
    const { auth } = player(b)
    const u = await auth.createAccount('f@example.com', 'secret-one')
    expect(Date.parse(auth.user()!.signedInAt!)).toBeGreaterThan(Date.now() - 60_000)
    await new Promise((r) => setTimeout(r, 1200))
    // The admin's sign-out comes after this sign-in, before this page (the guard) started.
    await asServerFields(`users/${u.uid}`, { forceSignOutAt: { timestampValue: new Date(Date.now() - 500).toISOString() } })
    const guard = new SessionGuard({ auth, session: Promise.resolve(b.session), store: memoryStore() })
    await until(() => auth.user() === null, 'the sign-out')
    expect(guard.takeMessage()).toBe(ADMIN_SIGN_OUT_MESSAGE)
  })

  it('a player back after two days signs in and stays signed in (the sign-in counts as activity)', async () => {
    const b = device()
    const { auth } = player(b)
    await auth.createAccount('i@example.com', 'secret-one')
    auth.signOut()
    await b.auth.signOut()
    const store = memoryStore()
    store.set('acl-last-interaction', new Date(Date.now() - 2 * 86_400_000).toISOString())
    const guard = new SessionGuard({ auth, session: Promise.resolve(b.session), store })
    await auth.signIn('i@example.com', 'secret-one')
    await until(() => guard.view().checked, 'the block check')
    expect(auth.user()).not.toBeNull()
    expect(guard.takeMessage()).toBeNull()
  })
})

describe('what a Sync writes besides the games (live rules)', () => {
  it('writes the stats summary, logFingerprints (keeping the old app’s), the sync profile and arenaAccounts', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    const mine = doc(b.db, 'users', u.uid)
    await setDoc(mine, { logFingerprints: { 'Player.log_old': 'p7:10:abc', tabs: 'x' } }, { merge: true })
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: GAMES, sync: { ...SYNC, fingerprints: { 'Player.log_1a2b': 'lab1:120:def' } } })
    await repo.whenIdle()
    expect(repo.cloud()).toMatchObject({ state: 'ready', error: null })
    const user = (await getDoc(mine)).data()!
    expect(user.logFingerprints).toEqual({ 'Player.log_old': 'p7:10:abc', tabs: 'x', 'Player.log_1a2b': `lab1:120:def@${SYNC.at}` })
    expect(user).toMatchObject({
      arenaAccounts: ['WIZ123'], arenaPlayerId: 'WIZ123', arenaPlayerName: 'Player#12345', lastLogSyncSource: 'web (Lab)', archiveMatchCount: 1,
    })
    const summary = (await getDoc(doc(mine, 'stats', 'summary'))).data()!
    expect(summary.v).toBe(1)
    expect(summary.updatedAt).toBeInstanceOf(Timestamp)
    expect(Object.keys(summary.d as object)).toEqual(['2026-12-01'])
  })

  it('keeps the old app’s archetype (a) and matchup (x) boards in the summary, and prunes the Lab’s old fingerprints', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    const mine = doc(b.db, 'users', u.uid)
    // A summary as the live app writes it (player_summary.dart), with its archetype boards.
    await setDoc(doc(mine, 'stats', 'summary'), {
      v: 1, asOf: '2026-11-30', updatedAt: serverTimestamp(), d: { '2026-11-30': { 'Standard|Bo3': '1,1,2,2,1,1,1,1,0,2,1500' } }, mo: {},
      t: { all: { 'Standard|Bo3': { a: { 'Mono-Red Aggro': [2, 2] }, x: { 'Mono-Red Aggro vs Domain': [1, 1] }, k: { 'Old list': [2, 2] } }, 'Direct games': { x: { 'Burn vs Ramp': [1, 0] } } }, '30d': { 'Standard|Bo3': { a: { 'Mono-Red Aggro': [2, 2] } } } },
    })
    const oldLab = Object.fromEntries(Array.from({ length: 55 }, (_, i) => [`Player.log_${i}`, `lab1:1:h${i}@2026-10-${String(1 + (i % 28)).padStart(2, '0')}T00:00:00.000Z`]))
    await setDoc(mine, { logFingerprints: { ...oldLab, 'Player.log_live': 'p7:10:abc' } }, { merge: true })
    await repo.whenIdle()
    repo.importData({ decks: [deck], matches: GAMES, sync: { ...SYNC, fingerprints: { 'Player.log_new': 'lab1:120:def' } } })
    await repo.whenIdle()
    expect(repo.cloud()).toMatchObject({ state: 'ready', error: null })
    const summary = (await getDoc(doc(mine, 'stats', 'summary'))).data()!
    const t = summary.t as Record<string, Record<string, Doc>>
    expect(t.all['Standard|Bo3']).toMatchObject({ a: { 'Mono-Red Aggro': [2, 2] }, x: { 'Mono-Red Aggro vs Domain': [1, 1] }, k: { 'Mono Red': [2, 2] } })
    expect(t.all['Direct games']).toEqual({ x: { 'Burn vs Ramp': [1, 0] } })
    expect(t['30d']['Standard|Bo3']).toMatchObject({ a: { 'Mono-Red Aggro': [2, 2] } })
    // The Lab's own days replace live's.
    expect(Object.keys(summary.d as object)).toEqual(['2026-12-01'])
    const prints = (await getDoc(mine)).data()!.logFingerprints as Record<string, string>
    expect(Object.values(prints).filter((v) => v.startsWith('lab1:'))).toHaveLength(50)
    expect(prints['Player.log_live']).toBe('p7:10:abc')
    expect(prints['Player.log_new']).toBe(`lab1:120:def@${SYNC.at}`)
  })

  it('a blocked player’s stats summary is refused by the rules', async () => {
    const b = device()
    const { auth, repo } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    await repo.whenIdle()
    await asServer(`blocked/${u.uid}`, { reason: { stringValue: 'test' } })
    await denied(b.cloud.saveStatsSummary(u.uid, { v: 1, asOf: '2026-12-01', d: {}, mo: {}, t: {} }))
  })
})

describe('settings kept on the account (live rules)', () => {
  it('saves and reads the Discord name and the tutorial flag; theme and season day stay on the device', async () => {
    const b = device()
    const { auth } = player(b)
    const u = await auth.createAccount('a@example.com', 'secret-one')
    const settings = new LocalSettingsStore()
    const account = new AccountSettings({ cloud: Promise.resolve(b.cloud), auth, settings })
    await until(() => account.ready(), 'the account read')
    expect(settings.get().showTutorial).toBe(true)
    settings.set({ discordName: 'lumen_vale', showTutorial: false, theme: 'light', seasonDay: 4 })
    const mine = doc(b.db, 'users', u.uid)
    await until(() => false, 'nothing', 300).catch(() => {})
    let user = (await getDoc(mine)).data()!
    expect(user.discord).toBe('lumen_vale')
    expect(user.tutorialDone).toBe(true)
    expect(user.tutorialSeenAt).toBeInstanceOf(Timestamp)
    expect(user).not.toHaveProperty('theme')
    expect(user).not.toHaveProperty('seasonDay')

    // Another device reads them back.
    const other = device()
    const p2 = player(other)
    await p2.auth.signIn('a@example.com', 'secret-one')
    const settings2 = new LocalSettingsStore()
    const account2 = new AccountSettings({ cloud: Promise.resolve(other.cloud), auth: p2.auth, settings: settings2 })
    await until(() => account2.ready() && settings2.get().discordName !== '', 'the second device’s read')
    expect(settings2.get()).toMatchObject({ discordName: 'lumen_vale', showTutorial: false })

    settings2.set({ discordName: '' })
    await until(() => false, 'nothing', 300).catch(() => {})
    user = (await getDoc(mine)).data()!
    expect(user).not.toHaveProperty('discord')
  })
})
