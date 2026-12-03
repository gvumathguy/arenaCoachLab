# The Lab's real backend (step 1: accounts and synced games, emulator only)

Written 2026-12-02. Covers `docs/SWAP_PLAN.md` 3.1 and the first two items of 3.2.

## Safety rules (owner's decision, 2026-12-02)

- The real services are tested against the **Firebase emulators only**. Nothing reads from,
  writes to or deploys to a real Firebase project.
- The emulators run on the project id `demo-arenacoach`. Ids starting `demo-` cannot reach
  real services, in the tools or in the SDK.
- `backendSetup()` (`src/core/services/backend/firebaseConfig.ts`) refuses every target but
  `emulator`, and `startBackend()` refuses to start unless the project is a `demo-` one and
  Auth is on the emulator. The live web config is in that file (`LIVE_WEB_CONFIG`, public
  values) for the swap, and nothing uses it.
- No `firebase deploy` of anything in `backend/`. The emulator config is named
  `backend/firebase.emulator.json` and is only ever passed with `--config`, so a stray
  `firebase deploy` run inside `backend/` finds no rules to deploy (the CLI falls back to the root
  config, Hosting only, as anywhere else in the repo). The root
  `firebase.json` (Hosting) does not mention rules or emulators.

## The flag

`CONFIG.backend` in `src/core/config.ts`, **false**. `createAppServices()` reads it:

| | `backend: false` (shipped) | `backend: true` |
|---|---|---|
| `auth` | `LocalAuthService` (this browser) | `BackendAuthService` on Firebase Auth |
| the player's decks and games | `PlayerDeckRepository` (this browser) | `CloudDeckRepository`: the account in Firestore (live shape) is the source of truth; this browser keeps a copy per account |
| Firebase code | never loaded | fetched then (`firebaseBackend` chunk, 587 kB, 177 kB gzipped) |
| guests | allowed | none: a sign-in is required, as in the live app |
| Sync while signed out | saves in this browser | refused before the log is read ("sign in to your account first") |

`CONFIG.backendTarget` is `'emulator'`; `'staging'` and `'production'` exist as names only
and throw. Everything else (plans, Coach, support, ladders, sharing, admin) stays a fake in
both modes.

To try it locally: `npm run emulators` in one terminal, set `backend: true` (do not commit
it), `npm run dev`. The account screen then signs up against the Auth emulator and a Sync
saves to the Firestore emulator. Not done yet for that mode: a sign-in gate in front of the
app (screens still open signed out, showing demo data; a Sync then says to sign in), and the
Coach page's "guest on first question" path, which now throws "Sign in to continue."

## Running the emulators and the tests

| Command | What it does |
|---|---|
| `npm test` | The normal suite. Needs no emulator: mapping, repository and auth service tests run on in-memory fakes. |
| `npm run test:emulator` | Starts the Auth and Firestore emulators (`backend/firebase.emulator.json`, project `demo-arenacoach`, rules `backend/firestore.rules`), runs `src/core/services/backend/emulator/*.emu.ts`, stops them. |
| `npm run emulators` | Starts the same emulators and leaves them running (for `npm run dev` with the flag on). |

Needs Java (the Firestore emulator) and `npx` (firebase-tools is fetched by `npx -y
firebase-tools@15.37.0`, pinned in the two scripts; it is not a dependency). The first run
downloads the Firestore emulator jar. The emulator tests are named `.emu.ts` so the normal
runner never picks them up.

`backend/firestore.rules` is an unchanged copy of the live rules (see `backend/README.md`);
re-copy it when the live rules change.

## What is real, what is fake

| Service | With the flag on | Tested |
|---|---|---|
| `AuthService` | Real: create account (verification email sent), sign in, Google (window, falling back to a redirect when blocked; the redirect's result is picked up at start), password reset (the same answer whether or not the address has an account), sign out, delete account (the server's `deleteAccount` function), set a password on a Google account (`setPassword`, no screen yet). Profile write to `users/{uid}` (`displayName`, `createdAt` on a new account) after each sign-in, as live. New passwords need 8 characters (checked before anything is sent). Error messages are the live app's. | Emulator: all but two. Linking a password to a Google account can't be checked there (the Auth emulator refuses a password whose email is the account's own; real Auth allows it). `deleteAccount` runs with a stand-in for the function (no functions emulator in this step). |
| `PlayerDeckRepository` | Real: reads `users/{uid}`, `arenaDecks`, `arenaMatches`, `arenaGames`; a Sync writes those plus the sync fields on `users/{uid}` and a `syncs` entry. "Delete my data" deletes everything synced to the account, the old app's documents included (live's `resetSyncedData`), and says so before it does. | Unit (documents built from the Dart `toMap` code) and emulator (live rules). |
| Subscription, Coach, support, ladders, ready, share, admin, telemetry, exports, referrals, trial | Fake, as before | - |

Not built in this step, from SWAP_PLAN 3.2's auth item: honoring `forceSignOutAt` and
`blocked/{uid}`, the admin flag (always false on the real service), Apple sign-in, referral
codes at sign-up. Also not written: `stats/summary` (the admin's all-players view) and
`logFingerprints`.

## How the Lab's data maps to the live shape

Pure functions in `src/core/services/backend/liveShape.ts`, both ways; fixtures in
`liveFixtures.ts` are built from the Dart code (`ArenaDeck.toMap`, `MatchResult.toMap`,
`GameParser`'s game map, `_FirestoreGameDocs.write`, `PlayerRank.toMap`,
`LogArchive.userDocUpdate`).

| Live document | Written by the Lab as | Read by the Lab as |
|---|---|---|
| `users/{uid}/arenaDecks/{deckId}` | A deck the account lacks: `ArenaDeck.toMap`'s fields + account tag + `savedAt`, and a `lab` map (format, colors, hidden, deleted in Arena, list history, commander; `mapped: true` marks the document as the Lab's). A deck the live app stored: **only `lab`** is written; its owner tag, `savedAt`, card names and `format` stay. If the player edited that deck in Arena since (newer edit time, different list), the name, lists, edit time, tag and `savedAt` are written as the live app would, `format` still untouched. A card the card list can't name is written without a name | A deck; cards named from the card list; `lab` wins where present |
| `users/{uid}/arenaMatches/{matchId}` | One per match, `MatchResult.toMap`'s fields + account tag + `savedAt`. Only new matches are written, never changed (as live), and only after all their games are saved | Its result and score stand for the match; a match with no stored games becomes one record |
| `users/{uid}/arenaGames/{matchId}_{n}` | `{data, ended_at, deck_name, format, match_type, complete, savedAt}`; `data` is the game map in live's field names for what the Lab knows (`match_won` on every game of a decided match; `deck_cards`/`deck_side` for game 1 of a deck not edited since), plus `lab: {v, game}` holding the Lab's whole record. Kept under 800 KB: the Lab's timeline is dropped first, then the whole `lab` block | The Lab's record when `lab` is there; else the live map through the same reader the old-app importer uses. A game the live app has not finished (`complete: false`) is left out, as its own screens do |
| `users/{uid}` | `lastLogSync`, `lastLogSyncAt`, `lastLogSyncSource` (`web (Lab)`), `archiveMatchCount`, `archiveDeckCount`, `arenaPlayerId/Name`, `arenaAccounts`, `arenaAccountTags`, `rank`, and `labRanks` | `rank` and `labRanks` as the rank history; `arenaAccounts` to decide the offer below |
| `users/{uid}/syncs/{auto}` | `LogArchive.syncEntry`'s fields | not read |

Rules kept: document ids use live's `_docId` (`/` becomes `_`), so a match synced by both
apps is one document. A game or deck the live app stored is never replaced: the Lab adds
`lab` and leaves every live field. A read writes nothing. Write order: games, then matches,
then decks, then the profile and the sync entry. A document the server refuses fails alone
(the rest of its batch is written one by one); its game stays pending here and goes again at
the next Sync or sign-in. Play or draw is written only when the log said it (the Lab's log
import no longer records "on the draw" for unknown; this changes flag-off records too).

`backend/fixtures/lab-written-documents.json` holds documents exactly as the Lab writes
them, kept in step by `liveShape.test.ts` (regenerate with `UPDATE_FIXTURES=1`). The live
repo's Dart tests should read it (`ArenaDeck.fromMap`, `MatchResult.fromMap`, the game
readers); nothing in the live repo was touched to do so yet.

## Whose data: the rule with the backend on (decided 2026-12-02)

The account is the source of truth; what the browser keeps is a cache.

- The cache is kept per account (`acl-player-data-v1:<uid>`); nothing is kept signed out.
- After the account is read, what shows is what the account holds. From the cache only
  games of this account still waiting to be saved survive (a failed save), and they are
  saved then, under the Arena account they were synced from. Games deleted from the account
  on another device do not come back from a cache.
- Signing out clears the cache, the replays (IndexedDB), the ladders and the sync profile.
  Another account signing in never sees or receives the previous one's games; a cache left
  by an account that never signed out is dropped at the next sign-in.
- No Sync while signed out.
- Games from the test period (the old key, no owner) are never uploaded on their own. They
  are offered once, behind a confirmation naming the Arena player and the game count, and
  only when their Arena account id is known and is one of the account's `arenaAccounts`,
  or the account has none yet. Yes saves them tagged with that `arenaPlayerId`; No leaves
  them in the browser and never asks again.
- Deleting the account signs the player out here before any local clean-up, so nothing
  reaches for the deleted account.

## Differences that need the owner's decision

1. **Local data at sign-in: decided**, see "Whose data" above. One reading to confirm:
   "new to the account" is taken as "the account has no Arena accounts yet". Test-period
   games whose Arena account id was never recorded are not offered at all.
2. **One record per game vs one per match.** A Lab match with no per-game detail in the log
   is stored only in `arenaMatches` (no `arenaGames` document, so the live app's game views
   show nothing invented for it). Confirm.
3. **Draws.** Live: match `result: 'draw'`, game `won: null`. Lab: `draw: true, won: false`.
   Mapped both ways. A live game not finished (`complete: false`) is left out; a finished
   one with no winner is a draw.
4. **Deck `format`.** Live stores Arena's own deck format (`Standard`, `Explorer`,
   `HistoricBrawl`...); the Lab keeps only its group (`Pioneer`, `Brawl`, `Other`,
   `Limited`). The Lab writes `format` only where the two agree (Standard, Historic,
   Pioneer, Timeless) and leaves it out otherwise, with its own group in `lab.format`.
   That applies to decks the Lab stores first; a deck the live app stored keeps its
   `format`. The old Flutter app classifies a deck with no format from its games.
   Alternative: keep Arena's raw format on the Lab's deck model and write it.
5. **Brawl commander.** Live's deck list has no commander; the Lab keeps it in the list.
   Written as `lab.commander`, left out of `mainboard` (so live's 99 stays 99).
6. **Decks deleted in Arena.** Live deletes the `arenaDecks` document; the Lab keeps the
   deck hidden (its games still count) and writes `lab.deletedInArena`. The old app would
   keep showing such a deck. Decide whether the Lab should delete the document too.
7. **Rank history.** Live keeps the current rank only (`rank`). The Lab keeps one per
   ladder and season; it writes the newest to `rank` and its history to a new field
   `users/{uid}.labRanks` (allowed by the rules; ignored by Flutter). This is the one
   Lab-only field outside `arenaGames`/`arenaDecks`. Confirm or drop it.
8. **Game detail the Lab does not have.** Live's game map holds card ids per game
   (`deck_cards`, `opening_hand`, `cast`, `tempo`, damage and removal lists). The Lab's
   record holds names and its own timeline. A game only the Lab synced therefore has less
   for the old app's Analysis than one the old app parsed (results, turns, mulligans,
   opening lands, play/draw, `match_won`, and `deck_cards` for game 1 are there). Fine if
   the old app is retired at the swap; a problem if both keep running for long.
9. **Replays** stay in the browser (not written), as SWAP_PLAN 6.10 recommends.
10. **Sync history fields.** `source` is `web (Lab)`; `decksSeen` counts the decks the
    synced games used (live counts decks in the log). `logFingerprints` is not written, so
    the old app on the same account re-reads a log the Lab already synced (it writes
    nothing twice; only the read is repeated).
11. **`stats/summary` is not written**, so Admin › All players in the old app shows stale
    numbers for players who only sync with the Lab. Belongs to the admin step.
12. **Account rules.** New passwords: 8 characters, as the fake (Firebase alone takes 6; an
    old 6-character password still signs in). A new account gets a verification email. Admins: none on the client
    until the admin step reads the server's allowlist.
13. **Delete account** calls the live `deleteAccount` function. It exists in the live
    project; in the emulator setup there is no functions emulator yet, so with the flag on
    in dev the button fails with "Could not delete your account" until a later step runs
    the functions emulator.

## Risks

- The Firebase web SDK answers a read made during sign-in with only the pending profile
  write's fields. `cloud.read` waits and asks again (covered by the emulator test "reads it
  back the same on another device"); keep that if the read path changes.
- The main bundle grew by the Lab's own backend code (mapping, repository, auth service; no
  Firebase): 943.0 → 960.8 kB, 294.7 → 299.9 kB gzipped, flag off.
- **Accepted: the 4 `npm audit` findings** (`@grpc/grpc-js` through `@firebase/firestore`).
  They are in the SDK's Node build only, which this repo uses just for the emulator tests.
  The built site does not contain the package: `grep -c "grpc-js\|@grpc" dist/assets/*.js`
  gives 0 for every chunk (checked 2026-12-02). Revisit if a fixed `firebase` release appears.
- "Delete my data" with the backend on deletes the whole account's synced data, on every
  device and from both apps. The Settings text says so; there is no undo.
- A live deck is rewritten (list, name, edit time, owner tag, `savedAt`) only when the Lab
  sees a newer edit of it in the log. The reviewer asked for "never"; without this, a deck
  first synced by the old app would show its old list forever on other devices.
- Not covered by a test: picking up a Google redirect result at start (`getRedirectResult`;
  no browser redirect in the emulator tests).
