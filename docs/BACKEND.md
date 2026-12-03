# The Lab's real backend (steps 1 and 2: accounts, synced games, sessions; emulator only)

Step 1 written 2026-12-02 (`docs/SWAP_PLAN.md` 3.1 and the first two items of 3.2). Step 2
added 2026-12-03: the sign-in gate, blocks and forced or idle sign-outs, the rest of what a
Sync writes, the settings kept on the account, account deletion on the functions emulator,
and the Google redirect return (see "Step 2" below).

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
  `firebase.json` (Hosting) does not mention rules or emulators. And even
  `firebase deploy --config backend/firebase.emulator.json` uploads nothing: its rules and
  functions entries carry a `predeploy` hook that fails with "emulator only" (the CLI cancels a
  deploy whose predeploy fails; the emulators never run predeploy). `firebaseConfig.test.ts`
  reads the file to keep it so.

## The flag

`CONFIG.backend` in `src/core/config.ts`, **false**. `createAppServices()` reads it:

| | `backend: false` (shipped) | `backend: true` |
|---|---|---|
| `auth` | `LocalAuthService` (this browser) | `BackendAuthService` on Firebase Auth |
| the player's decks and games | `PlayerDeckRepository` (this browser) | `CloudDeckRepository`: the account in Firestore (live shape) is the source of truth; this browser keeps a copy per account |
| Firebase code | never loaded | fetched then (`firebaseBackend` chunk, 587 kB, 177 kB gzipped) |
| guests | allowed | none: a sign-in is required, as in the live app. Signed out, every page but a shared profile (`/app/u/<id>`) and a ladder's invite page (`/app/ladders/<id>`) shows the sign-in screen instead |
| blocks, an admin's sign-out, a day idle | nothing | the blocked page and the sign-outs, as live (`SessionGuard`) |
| Discord name, tutorial seen | this browser | the account (`users/{uid}.discord`, `tutorialDone`, `tutorialSeenAt`) |
| Sync while signed out | saves in this browser | refused before the log is read ("sign in to your account first") |

`CONFIG.backendTarget` is `'emulator'`; `'staging'` and `'production'` exist as names only
and throw. Everything else (plans, Coach, support chat, ladders, sharing) stays a fake in
both modes. The Admin page and support tickets are real with the flag on (sections 7 and 8).

To try it locally: `npm run emulators` in one terminal, set `backend: true` (do not commit
it), `npm run dev`. The sign-in screen then signs up against the Auth emulator and a Sync
saves to the Firestore emulator. Not done yet for that mode: the Coach page's "guest on
first question" path, which throws "Sign in to continue." (unreachable now: the Coach page is
behind the sign-in).

## Running the emulators and the tests

| Command | What it does |
|---|---|
| `npm test` | The normal suite. Needs no emulator: mapping, repository and auth service tests run on in-memory fakes. |
| `npm run test:emulator` | Installs the test-only functions stand-in (`npm ci --prefix backend/functions`), starts the Auth, Firestore, functions and Realtime Database emulators (`backend/firebase.emulator.json`, project `demo-arenacoach`, rules `backend/firestore.rules`; the Realtime Database rules copy `backend/database.rules.json` is loaded by `admin.emu.ts` itself, because the firebase CLI uploads rules through `HTTPS_PROXY` and ignores `NO_PROXY`), runs `src/core/services/backend/emulator/*.emu.ts`, stops them. |
| `npm run emulators` | Starts the same emulators and leaves them running (for `npm run dev` with the flag on). |

Needs Java (the Firestore emulator) and `npx` (firebase-tools is fetched by `npx -y
firebase-tools@15.37.0`, pinned in the two scripts; it is not a dependency). The first run
downloads the Firestore emulator jar. `backend/functions` (firebase-functions and
firebase-admin, pinned, with its own lockfile) holds only test stand-ins of live's
`deleteAccount`, `setBlocked`, `findPlayer` and `listUsers` callables (no email is ever sent);
it refuses to load outside the emulator or on a project that isn't `demo-`. The emulator tests are named `.emu.ts` so the normal
runner never picks them up.

`backend/firestore.rules` is an unchanged copy of the live rules (see `backend/README.md`);
re-copy it when the live rules change.

## What is real, what is fake

| Service | With the flag on | Tested |
|---|---|---|
| `AuthService` | Real: create account (verification email sent), sign in, Google (window, falling back to a redirect when blocked; the redirect's result is picked up at start), password reset (the same answer whether or not the address has an account), sign out, delete account (the server's `deleteAccount` function), set a password on a Google account (`setPassword`, no screen yet). Profile write to `users/{uid}` (`displayName`, `createdAt` on a new account) after each sign-in, as live. New passwords need 8 characters (checked before anything is sent). Error messages are the live app's. | Emulator: all but one. Linking a password to a Google account can't be checked there (the Auth emulator refuses a password whose email is the account's own; real Auth allows it). `deleteAccount` is called for real, on the functions emulator, against a test-only stand-in (`backend/functions/index.js`: deletes `users/{uid}` recursively, then the login; live's function also deletes presence, billing and analytics documents the Lab never writes). The Google redirect return (`getRedirectResult`) is covered on fakes (no browser redirect in the emulator tests). |
| `PlayerDeckRepository` | Real: reads `users/{uid}`, `arenaDecks`, `arenaMatches`, `arenaGames`; a Sync writes those plus the sync fields on `users/{uid}` (with `logFingerprints`), a `syncs` entry and `stats/summary`. Writes nothing while the account is blocked. "Delete my data" deletes everything synced to the account, the old app's documents included (live's `resetSyncedData`), and says so before it does. | Unit (documents built from the Dart `toMap` code) and emulator (live rules). |
| `SessionGuard` (new) | Real: watches `blocked/{uid}` and `users/{uid}.forceSignOutAt`; the day-idle sign-out | Unit (fakes) and emulator (documents seeded as the server through the emulator REST API) |
| `AccountSettings` (new) | Real: `discord`, `tutorialDone`/`tutorialSeenAt` on `users/{uid}` | Unit and emulator (live rules) |
| `TicketService` (new, support tickets) | Real: Submit an issue, Your issues, replies, reopen, the unread flag, and the admin calls (list, counts, reply, mark replied, status, remove, delete, threads, notes) on live's `supportTickets`, `messages`, `adminTicketNotes` and `users/{uid}.supportUnread` | Unit (local fake) and emulator (live rules): create, list, reply, reopen, the 5-a-day limit, a blocked player, another account and a non-admin refused, every admin call |
| `AdminService` (the Admin page) | Real: live's count() queries and lists (`users`, `presence`, `arenaMatches`, `errorReports`, `coachUsage`, `analyticsDays`, `adminStats`, `supportTickets`, `blocked`, `crashIssues`, `appSettings/errorMonitoring`, `adminSettings/*`, `accessAttempts`, every player's `stats/summary` and `overlayDrafts`), `broadcast/current`, `users/{uid}.forceSignOutAt`, live's callables `setBlocked`, `findPlayer`, `listUsers`, and the Realtime Database `status/` node (Online now). The admin flag on the account: a verified email on the Admins list or in `admins/{uid}`, checked once per sign-in | Unit (seeded fake, the pure logic) and emulator (live Firestore and Realtime Database rules, callable stand-ins): who is an admin, the counts, broadcast, sign out, block / unblock with the login disabled, a non-admin refused and counted, Find a player, the accounts list, Online now, crash pages and issue states, the settings, All players and overlay reads |
| Free Users (complimentary access, new 2026-12-03) | Real: after each sign-in and on a restored session, a verified email runs live's one allowed query (`Free Users` where `Names` array-contains the lowercased email, then the email as typed, limit 1; `backend/freeUsers.ts`, query in `firebaseBackend.ts`). Listed: `withComplimentary` (`services/complimentary.ts`) wraps whichever plan service is active (the local one today, RevenueCat's later): every entitlement, plan label "Complimentary", no prices, trial, Remove ads, checkout or ads. Unverified, unlisted, refused or offline: free (fails closed). Coach and export quotas on the server are the functions' side and not covered here. | Unit (fake list) and emulator (live rules: allowed for the listed verified user; refused unverified, for someone else's email, without the limit, signed out) |
| Subscription, Coach, support chat, ladders, ready, share, telemetry, exports, referrals, trial | Fake, as before | - |

Still not built from SWAP_PLAN 3.2's auth item: Apple sign-in, referral codes at sign-up.

## Step 2 (2026-12-03)

### 1. The sign-in gate (`src/features/account/SignInGate.tsx`)

Owner's decision: sign-in required, as live. With the flag on, `AppRoutes` sits behind
`SignInGate`; off, the gate renders the app untouched (a test proves a signed-out visitor
still opens every page). Signed out, the visitor sees only `SignInScreen` (no shell, no nav,
no demo data): live's login page, in its words: Sign in / Create your account (password
twice, 8 characters) / Reset your password ("Check <email> for a link to reset your
password."), Continue with Google, "New here? Create an account", the Google-account hint
after a wrong password, the Terms and Privacy links. The address never changes, so after
signing in the visitor is on the page they were going to (a new account on `/app` gets the
setup tutorial, as live). While Firebase restores a saved session, and until the block check
and the account's settings have answered, a short "Loading your account…" shows instead of
a flash of the sign-in screen.

Public without signing in: a shared profile (`/app/u/<id>`) and a ladder's invite page
(`/app/ladders/<id>`). The landing and the site pages are other HTML files and never pass
through the gate. **No demo path:** the live app has none on its login page, so none was kept.
**No verification notice:** live sends the verification email at sign-up and says nothing about
it on the login page (only Settings' diagnostics show "Email verified"); the Lab does the same.

### 2. Blocks, an admin's sign-out, a day idle (`src/core/services/backend/sessionGuard.ts`)

Ported from live's `blocked_users.dart` (`BlockAccess`) and `inactivity.dart`:

- One listener on the account's own `blocked/{uid}` while signed in; its first answer is the
  sign-in check (at most 5 s; a slow or failed read lets the app in, a later answer can still
  block). A listener that fails (offline, a dropped stream) is attached again after 2 s,
  doubling up to a minute, while the same account is signed in. Until the check has answered
  nothing is written (a Sync, auto-sync and the account settings wait), since auto-sync
  runs outside the gate. A block counts only as the server has it (a cached one may have been lifted).
  Blocked: signed out at once, and the blocked page stays ("Your account has been blocked",
  the support address as a mailto link, "Reason: …", "You can’t sign in, write support
  tickets or share your profile while it is blocked.", Email support, Back to sign in). A
  sign-in refused as `user-disabled` (live's `setBlocked` disables the login) shows it too,
  from the sign-in window or from Google's redirect return.
  Nothing is written while blocked: the repository refuses Syncs and Delete my data, and
  the account settings write nothing.
- `users/{uid}.forceSignOutAt` newer than this browser's sign-in: signed out, and the sign-in
  screen says "You were signed out. Sign in again to continue." The sign-in is the account's
  own sign-in time from Firebase Auth (`user.metadata.lastSignInTime`, the ID token's
  sign-in), both server times. **Better than live**, which compares with when the app
  started: there, a session signed in before the admin's sign-out but opened again after it
  stays signed in; here it is signed out.
- A day without a click, tap, scroll or key press: signed out with "You were signed out after
  a day without activity. Sign in again to continue." The last interaction is kept in this
  browser (`acl-last-interaction`, saved at most once a minute) and checked at sign-in, at
  start, when the tab shows again and every 5 minutes. Nothing goes to the server. What
  counts: presses anywhere in the tab, signed in or not (live's listener wraps the login
  page too), and in the draft overlay's pop-up window while it is open (its events never
  reach the tab); a sign-in (the screen's button, and the account's sign-in time, so
  Google's redirect return counts too); and new lines in the Arena log, read by a Sync or by
  the live draft and game readers. A player back after days signs in and stays signed in; a
  session restored from days ago is still signed out.

Found on the way and fixed: a sign-in that a block signed out again before it finished could
leave the Lab showing the player as signed in (it trusted the sign-in's own answer). It now
asks Firebase who is signed in. And the profile write after a sign-in is bounded (5 s): when
the account is signed out while it is pending, the SDK keeps it for that user and it would
never answer. A write that fails or runs out of time is logged as a console warning.

### 3. What a Sync writes (live `saveLogArchive`, `publishStatsSummary`)

Written by the Lab now, in live's shape, accepted by the rules copy (emulator tests):

| Live | The Lab |
|---|---|
| `users/{uid}/stats/summary` (`player_summary.dart`, v1) | `playerSummary.ts`: per-day (91) and per-month counts per `<format>|<Bo1/Bo3>` bucket in live's field order, decks (`k`), commanders (`c`) and cards seen (`cd`) per window. Written after a Sync that saved something, skipped when the same as the last one this browser wrote; never fails a Sync. **Not built:** the player's archetypes (`a`) and archetype matchups (`x`); the Lab has no classifier for the player's own deck yet. **Kept:** the stored summary is read first and live's `a`/`x` boards are carried over per window and bucket (live's Coach, Admin and draft ratings read them); the Lab's days, months and its own boards replace live's. Still within the rules' caps (91 days, 30 buckets) and the 20 kB size: months go first, then the carried matchups, then archetypes. When the stored summary can't be read, nothing is written |
| `users/{uid}.logFingerprints` | Written whole, as live does, from the map read just before: the old app's entries stay as they are (a log it parsed itself keeps its own entry, so it doesn't read it again), this Sync's are added, and only the newest 50 of the Lab's own entries are kept, so the map never grows forever. Keys are live's (`rawLogKey`: file name + FNV of the first 4 KB); values start `lab1:` rather than live's `p<parser>:` so the old app never mistakes a log the Lab read for one it parsed itself (it would then skip it, and the Lab stores less per game), and end `@<sync time>` (to know which are newest). When the map can't be read, this Sync's entries are merged in as before |
| the sync profile (`arenaPlayerName`, `arenaPlayerId`, `lastLogSyncAt`, `lastLogSyncSource`, `lastLogSync`, counts, `arenaAccountTags`, `rank`) and `arenaAccounts` | Already written in step 1 (unchanged) |

Live computes these in functions instead (not ported, they run on the server whatever app
syncs): `adminOnSync` (counts each new `syncs` entry's matches for the admin dashboard; the
Lab's entries count), `adminRollup` (admin aggregates every 15 minutes, and a one-time
backfill of every player's summary from their stored games), `deleteAccount`, `setBlocked`
(writes `blocked/{uid}`, disables the login, takes the shared profile down), and the
entitlement mirror from RevenueCat.

### 4. Settings on the account (`src/core/services/backend/accountSettings.ts`)

Checked in live: `settings_store.dart` is per device, so **theme, display size, the clickable
outline and the season day stay in this browser** (also with the flag on). On the account
(`users/{uid}`): the Discord name (`discord`, cleaned as live's `cleanDiscordName` before it
is written, removed when cleared, live's `setDiscordName`; Settings says it is saved to the account)
and the tutorial (`tutorialDone: true`, `tutorialSeenAt`: server time, live's
`setTutorialSeen`). At sign-in the account is read: its Discord name shows, and the tutorial
opens only for an account that has never seen it (or synced), even in a browser that
finished it for another account, as live. Replaying the tutorial from Settings writes
nothing (live: local only). Signing out takes the Discord name off this browser. An
unreadable account (offline) opens no tutorial and overwrites nothing: this browser's Discord
name is not taken for the account's, and none is written until a later read works. Live also keeps the
avatar, nav order, share settings and `logLocationConfirmed` on the account; the Lab has no
such settings yet.

### 5. Account deletion

Delete account calls the `deleteAccount` callable; on the emulators that is the test-only
stand-in in `backend/functions` (see above). The emulator test checks `users/{uid}`, its
subcollections and the login are gone. Live's real function was neither built nor run.

### 6. Back from Google's page

`AuthGateway.redirectResult()` (Firebase `getRedirectResult`) is asked once at start, before
the service says it is ready (so the sign-in screen doesn't flash). A sign-in that finished
there signs the player in (with the profile write) and counts as activity; one that failed
is said once on the sign-in screen in live's words, and one refused as `user-disabled` shows
the blocked page. Covered with the fake gateway.

### 7. Support tickets (`src/core/services/backend/firestoreTickets.ts`)

Added 2026-12-03, ported from live's `support_tickets.dart` (`FirestoreSupportTickets`) and
`issues.dart`. No Cloud Function, as live: the rules do the checking and nothing is emailed.

- `supportTickets/{uid}_{day}_{slot}` (day in UTC, slot 1–5): written with live's fields
  (`uid, day, slot, category, subject, body, contactMethod, email` only for "Email me", `status:
  open, device, appVersion, plan, createdAt` server time). Submitting asks for today's used slots
  and takes the next one; a slot taken meanwhile (refused) moves to the next. After 5: "You can
  submit up to 5 issues a day. Please add to an open one instead." When every slot is refused
  (a blocked account): "Couldn’t submit the issue right now. Please email us instead." (live's words).
  Within 10 minutes of UTC midnight a refused submit tries once more with the neighbouring day
  (this clock and the server's may be on different days); if that fails too: "Couldn’t submit the
  issue right now. Try again in a minute."
- Free text is cleaned as live's `sanitize.dart` (line endings, control and invisible characters,
  markup and stray `<` `>`, capped by code points); the reply-to address is cleaned, then checked,
  and refused (never cut) over 254 characters.
- Messages `{from: user|admin, text, at}`; the player's reply stamps `lastSeenAt` in the same batch.
  Reopen writes only `status: open` (the rules allow nothing else). Opening Your issues clears
  `users/{uid}.supportUnread`; opening a thread with a new reply stamps `lastSeenAt`.
- Admin calls are the live ones, for the Admin page builder: `adminList` (newest 100 + every
  open or in-progress, sorted oldest open first), `adminCounts` (four count queries, as live),
  `openTicketCount` (the Admin nav badge), `userTickets`, `adminReply` (message, stamp, in progress;
  then `supportUnread` as its own write that may be refused: the rules let admins only update an
  existing `users/{uid}`), `markReplied`, `setStatus` (closing writes `closedAt, closedBy,
  closedByEmail, closedMonth`), `setRemoved`, `deleteTickets` (ticket, then its messages and
  notes), `openAdminThread` / `adminStartThread` (`{uid}_admin_{ms}`), `adminNotes` /
  `addAdminNote` / `deleteAdminNote`. The rules gate them; the local fake checks the account's
  admin flag.
- While demo data shows, the demo's in-memory tickets, whatever the flag (`SwitchableTicketService`),
  so nothing written on demo data reaches the account. Otherwise flag off: the player's own tickets
  in this browser (`acl-tickets-v1`, forgotten when the account is deleted); flag on: Firestore.
  Reset Lab data puts the demo set back. The demo set is the demo player's two tickets, one with
  an unread reply, and other accounts' tickets with notes and an admin-started thread, for the
  Admin page. The two never mix.
- Not built here: the floating Help button and
  its "New message from support" toast, "Email me" opening the mail app with the issue number
  (live's `issueEmailUri`; the Lab shows a Not-in-the-Lab line). An account without a
  `users/{uid}` document gets support's reply but no unread dot (live's batch would fail instead).
  Every ticket query is equality filters or one `orderBy` (as live's), so no composite index is
  needed; live's `firestore.indexes.json` has none for tickets either.

### 8. The Admin page (`src/core/services/backend/firestoreAdmin.ts`, `src/features/admin/`)

Added 2026-12-03, ported from live's `admin_service.dart`, `blocked_users.dart`, the admin read of
`presence_service.dart`, `trouble_makers.dart`, `crash_issues.dart`, `health_export.dart`,
`error_monitoring.dart`, `all_players.dart` and the `features/admin/` screens, in live's words.
The pure logic is in `src/core/admin/` (no React, no Firebase); `AdminService` is the interface,
`FakeAdminService` the seeded demo (admin-gated), `createFirestoreAdmin` the real one.

- **Who is an admin** (`checkAdmin`, called by `BackendAuthService` once per sign-in): a verified
  email on `Admins/UROaVjVFusA60yPL0jQA` › `Names`, else `admins/{uid}` whose `email` is the
  account's. Each read is refused by the rules unless it lets the account in. Everyone else: no
  Admin nav item, and `/app/admin` shows nothing. Flag off: the Lab's fake allowlist
  (`admin@arenacoach.lab`).
- **Reads** happen when the page opens and on Refresh: about 35 count() queries, `adminStats/*`,
  the tickets (`services.tickets`), and per Health range the crash reports (pages of 200, at most
  600 grouped), flagged accounts, tickets in the range, access attempts and the listed accounts'
  profiles. All players reads every `stats/summary` (one read per player, at most 5,000) when the
  tab first opens in a visit and on its Refresh. Live arrivals: three listeners on the newest 20
  tickets, crash reports and safety flags while the page shows.
- **Writes** (all allowed by live's rules to admins only): `broadcast/current`,
  `users/{uid}.forceSignOutAt`, `crashIssues/{fp}`, `appSettings/errorMonitoring` +
  `adminSettings/errorAlerts`, `adminSettings/ladderResults`, and the ticket writes of section 7.
  Blocks go through live's `setBlocked` callable (when it isn't deployed, a block writes
  `blocked/{uid}` itself, as live's fallback; an unblock needs the function).
- **Never from the Lab:** no Discord post, no email. The error-alert targets and ladder webhooks
  are only stored; on live's project, live's own `errorAlert` and ladder functions read those
  documents and post (that is live's behaviour today, not the Lab's). "Post a ladder now" is a
  preview until the owner says otherwise. "Reply by email" and "Email them about the block" open
  the admin's own mail app (`mailto:`).
- **Online now** reads `status/` in the Realtime Database (admins on `adminEmails/<key>` or
  `admins/<uid>` there; live's `adminListMirror` trigger keeps `adminEmails` in step with the
  Admins list). The Lab does not write presence yet (PARITY_AUDIT 1j), so with the flag on only
  live-app players show there until it does.
- **Not ported:** the Organizer chip in Registered (ladders area), live's write-back of a
  regression it sees (the page shows Regressed; it doesn't store it), and the Website card's
  per-visit telemetry, which waits for the Lab's analytics (1j). Everything that needs live's
  `adminRollup` pipeline shows live's "needs the data pipeline" note until it has run.

### 9. Complimentary plans (owner's request, 2026-12-03)

Admins switch an account between Free, Pro (complimentary) and Pro + Coach (complimentary), with no
purchase: `users/{uid}.compPlan` (`'pro'` | `'pro_coach'`; absent: free), `compBy` (the admin's uid),
`compAt` (server time). The control (`src/features/admin/PlanControl.tsx`) is on Registered, Online
now, Find a player and a ticket's thread, asks first, and shows who granted it and when; All players
has a Complimentary filter (only those accounts' summaries) and their list.

- **Rules:** live has no such field yet. Live branch `claude/comp-plan` (mtgArenaCoach, not merged)
  adds it; `backend/firestore.rules` carries the same change in blocks marked `pending live rules
  change: compPlan`: admins may change only those three fields, all three set (compPlan `pro` or
  `pro_coach`, compBy the admin, compAt the request time) or all three removed; owners can never set,
  change or remove them (`guardedUserFields`). Admins can't `get` users/{uid} under live's rules, only
  query it, so the Admin page reads comp plans with queries (`documentId in`, `compPlan in`).
- **Entitlements:** `compEntitlements` (billing/products.ts) gives the plan's entitlements (Pro:
  `pro`, `limited_overlay`, `export_pack`, `ad_free`; Pro + Coach adds `coach`), nothing for any other
  value. `LocalSubscriptionService` adds them to what the account bought; with the backend on the
  account's compPlan is read at sign-in (`AccountSettings.compPlan`), so a grant shows at the next
  sign-in. The Plans page says "Complimentary Pro (granted by an admin)" and hides that plan's
  purchase button. No export credits (those come only from live's RevenueCat webhook); the server's
  Coach allowance (Pro 10 a week, Pro + Coach 50, the higher of comp and RevenueCat) is live's.
- **Tests:** unit (entitlements fail closed, the billing composition, the fake and directory), the
  page (grant, confirm, revoke, the filter), the Plans page, and the emulator (admin grants and
  revokes; another plan name, someone else as compBy, a partial revoke, a non-admin and the owner refused).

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

## Purchases at the swap: what to create in RevenueCat and the stores

Not done here: RevenueCat is not wired into the Lab (the checkout is the fake
`LocalSubscriptionService`), and nothing was called or changed in RevenueCat, App Store
Connect, Play Console or Stripe. The split (owner's decision, 2026-12-03) lives in
`src/core/billing/tiers.ts` (what's free) and `products.ts` (ids, names, prices,
entitlements). Paid is the "AI tools" group only: Coach, Overlay (draft overlay and deck
tracker) and Export. For the owner (RevenueCat console, sandbox first, then production):

1. **New one-time product `mtgac_remove_ads`**, $10, **non-consumable** (Stripe: one-time
   price; RevenueCat: a non-subscription product that is *not* consumable), attached to the
   existing entitlement `ad_free`. Shown only to signed-in players who still see ads.
2. **New subscriptions** (none exist in RevenueCat yet): `mtgac_pro_monthly` ($7.99),
   `mtgac_pro_yearly` ($69), `mtgac_procoach_monthly` ($19.99), `mtgac_procoach_yearly`
   ($179). Entitlements: Pro = `limited_overlay`, `export_pack`, `ad_free`; Pro + Coach =
   those plus `coach`. Names and prices are placeholders; change them in `products.ts`
   (`PLAN_NAMES`, `PRICE`) and in RevenueCat together; the ids stay.
3. **Coach volume per plan** (Pro 10, Pro + Coach 50, free 5 a week): the server's `quota.ts`
   decides (SWAP_PLAN 6.3). It needs to tell Pro from Pro + Coach from legacy Coach (20).
   The Lab uses an internal `pro` entitlement for that; in RevenueCat use a **new**
   entitlement id (for example `pro_plan`), never the retired `pro` id, and have the
   webhook (`functions/src/entitlements.ts`) mirror it like the others.
4. **Export credits** as today: 2 a month on monthly plans, 24 a year on yearly ones, 1 per
   `mtgac_data_export` (consumable, unchanged), 50 a year on legacy All access. Granting
   them per renewal is server work (webhook), not a RevenueCat setting.
5. **Offering**: a current offering with the four plan packages (monthly, annual) plus
   `mtgac_remove_ads` and `mtgac_data_export`. The legacy products stay in RevenueCat, out
   of the offering.
6. **Legacy products stay honored, unchanged**: `mtgac_adfree_monthly` (`ad_free`),
   `mtgac_coach_monthly` (`coach`), `mtgac_all_yearly` (`ad_free`, `coach`, `export_pack`,
   `limited_overlay`), `mtgac_limited_overlay_monthly` (`limited_overlay`). Since everything
   outside the AI tools is free now, none of them loses anything; no migration.
7. **Stores** (only if the phone or desktop apps keep selling during the month they stay
   listed, SWAP_PLAN 6.7): the same product ids in App Store Connect / Play Console, Remove
   ads as a non-consumable in-app product. Otherwise nothing changes in the stores.
8. The free trial (3 days, `TRIAL` in `products.ts`) has no RevenueCat product; it is the
   app's own. Decide at the swap whether it stays, becomes a store introductory offer, or goes.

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
    synced games used (live counts decks in the log). `logFingerprints` is written since
    step 2 with the Lab's own `lab1:` prints, so the old app on the same account still
    re-reads a log the Lab already synced (it writes nothing twice; only the read is
    repeated). That is on purpose (see step 2, item 3); confirm.
11. **`stats/summary`** is written since step 2, without the archetype boards (`a`, `x`):
    Admin › All players in the old app shows a Lab-only player's activity, decks, commanders
    and cards, but no deck types or matchups. A player who used the old app keeps its `a`/`x`
    boards (carried over, so they age until the old app syncs again). Confirm, or ask for a
    deck classifier.
12. **Account rules.** New passwords: 8 characters, as the fake (Firebase alone takes 6; an
    old 6-character password still signs in). A new account gets a verification email. Admins: none on the client
    until the admin step reads the server's allowlist.
13. **Delete account** calls the live `deleteAccount` function. It exists in the live
    project; on the emulators a test-only stand-in answers (`backend/functions`, run by
    `npm run emulators` too, so the button works in dev with the flag on).
14. **Public pages with the flag on (step 2).** A shared profile and a ladder's invite page
    open without signing in; everything else needs it. The Lab's ladders are still local
    fakes, so a ladder link opened signed out shows what this browser holds; cloud ladders
    are out of scope. Confirm the list.
15. **The idle sign-out counts per browser**, as live: a tab used daily in one browser does
    not keep another browser's session alive. 24 hours, live's value.
16. **A blocked player's own profile writes.** The rules let a blocked owner still update
    `users/{uid}` (only subcollections check `isBlocked()`); the Lab's client writes nothing
    while blocked, as live's does, but the rules don't enforce it for that document.
    A rules change belongs to the live repo, if wanted.
17. **The settings the Lab keeps on the account are live's two** (Discord name, tutorial).
    Theme and season day stay per browser as in live; say if they should follow the account.

## Risks

- The Firebase web SDK answers a read made during sign-in with only the pending profile
  write's fields. `cloud.read` waits and asks again (covered by the emulator test "reads it
  back the same on another device"); keep that if the read path changes.
- The main bundle grew by the Lab's own backend code (mapping, repository, auth service; no
  Firebase): 943.0 → 960.8 kB, 294.7 → 299.9 kB gzipped, flag off. Step 2 (gate, session
  guard, account settings, summary, fingerprints): 1,059.8 → 1,077.5 kB, 332.5 → 338.1 kB
  gzipped, flag off (measured against `main` at #87).
- **Accepted: the 4 `npm audit` findings** (`@grpc/grpc-js` through `@firebase/firestore`).
  They are in the SDK's Node build only, which this repo uses just for the emulator tests.
  The built site does not contain the package: `grep -c "grpc-js\|@grpc" dist/assets/*.js`
  gives 0 for every chunk (checked 2026-12-02). Revisit if a fixed `firebase` release appears.
- "Delete my data" with the backend on deletes the whole account's synced data, on every
  device and from both apps. The Settings text says so; there is no undo.
- A live deck is rewritten (list, name, edit time, owner tag, `savedAt`) only when the Lab
  sees a newer edit of it in the log. The reviewer asked for "never"; without this, a deck
  first synced by the old app would show its old list forever on other devices.
- The Google redirect return is covered on fakes only (no browser redirect in the emulator
  tests); the Firebase side is three lines (`getRedirectResult`, then the profile write).
- `backend/functions` is a second `package.json` (firebase-functions, firebase-admin): test
  only. Its code throws unless it runs on the functions emulator under a `demo-` project, so
  even a deploy pointed at it by hand would fail at load.
- The blocked page's support link uses live's support address (public on the site's pages).
