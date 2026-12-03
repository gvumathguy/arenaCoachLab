# Swap plan: replacing the live Arena Coach with the Lab

Written 2026-12-02 (planning only; nothing in the live app, its Firebase project or its stores was
changed). Live repo read at `schroederssoftwaresolutionsllc/mtgArenaCoach`, branch `gvu-claude`
(= live `main` + this Lab under `web/`). Paths below starting `app/`, `functions/`, `.github/`,
`firebase.json`, `store/` are in that repo; `web/...` is this Lab as it sits there.

## 1. Summary

**The swap** = arenacoach.io serves the Lab instead of the Flutter web build, the Lab talks to
the same Firebase project (`mtg-arena-coach`: Auth, Firestore, Realtime Database, functions) and
the same RevenueCat project, so every existing player signs in and finds their games, plan and
ladders. The Flutter app is then tagged, moved aside with its history, and its store/desktop
builds retired or kept per section 5.

**What merging `gvu-claude` into `main` does on its own: only adds `web/`.** It does not
change what arenacoach.io serves:
- `firebase.json` still has `"hosting": {"public": "app/build/web", ...}` and the catch-all
  rewrite to `/app/index.html`.
- `.github/workflows/deploy.yml` still builds Flutter (`sh app/tool/build_web.sh`) and deploys
  `firestore:rules,firestore:indexes,database,functions,hosting` on every push to `main`.
  `web/**` is not in `paths-ignore`, so the merge itself triggers a (harmless) re-deploy of
  the same Flutter site, rules and functions.
- `web/firebase.json` only knows the `lab` target (site `arenacoach-lab`, with
  `X-Robots-Tag: noindex`).

So the go-day PR must also carry the hosting, CI and functions changes in section 4, and the
Lab must first have real services (section 3). Today every account, plan, Coach, social and
admin service in the Lab is a fake kept in the browser (`web/src/core/services/appServices.tsx`,
`createAppServices`), so a swap today would lose every player's account data from view.

## 2. Inventory

Status: **ready** = works in the Lab today; **fake** = screen and rules exist behind an
interface, real implementation missing; **missing** = nothing in the Lab yet.

| Live surface (where) | Lab replacement | Status | Who acts |
|---|---|---|---|
| Website + app at arenacoach.io (`firebase.json` hosting, default site `mtg-arena-coach`, `app/web/*`) | `web/dist` (landing `index.html` + app `app.html`, HashRouter) | ready (on `arenacoach-lab`) | Claude (repo) |
| Static pages: `/privacy`, `/terms`, `/support`, `/about`, `/contact`, `/guides/*`, `404.html`, `privacy-choices.html`, `ad-choices.js`, `ads.txt`, `og/`, `manifest.json`, icons (`app/web/`) | none | missing | Claude (copy into `web/public/`) |
| Share links `/p/**`, `/og/p/**`, ladder links `/l/**`, `/og/l/**` (rewrites to `shareMeta`; template copied from `app/web/p/index.html` by `functions/scripts/copy-share-assets.js`) | `LocalShareService` (this browser) | fake | Claude |
| Old deep links `/app`, `/app/**` | `app.html` (`cleanUrls` serves `/app`) | needs redirect for `/app/**` | Claude |
| Windows desktop app (`app/windows`, `app/tool/package_windows.sh` → `/downloads/ArenaCoach-Windows.zip`) | Browser folder access (Chromium) | Lab covers it on the web; note: `https://arenacoach.io/downloads/ArenaCoach-Windows.zip` returns the HTML catch-all today (8,999 bytes, `text/html`), so the download looks already broken | User decides (sec. 5) |
| macOS desktop app (`app/macos`, CI artifact only) | same | same | User decides |
| Linux (`app/linux` runner) | same | no evidence it ships | none |
| iOS / Android | none (web app) | no `app/ios` or `app/android` in git; `docs/ARCHITECTURE.md` and `docs/DEPLOYMENT_CHECKLIST.md` describe them, so confirm whether any listing is live | User confirms |
| Auth: anonymous, email/password, Google (enabled), Apple (planned) | `LocalAuthService` | fake | Claude; user adds authorized domains |
| Firestore player data `users/{uid}`, `arenaDecks`, `arenaMatches`, `arenaGames`, `syncs`, `stats/summary`, `overlayDrafts`, `exports`, `rawLogs/*/chunks` (`app/lib/core/services/deck_repository.dart`) | `PlayerDeckRepository` (localStorage/IndexedDB) | fake (schema mismatch, sec. 3.2) | Claude |
| Firestore rules/indexes (`firestore.rules`, `firestore.indexes.json`), RTDB rules (`database.rules.json`, presence `status/{uid}/{tab}`) | unchanged, reused | ready to reuse | Claude (only if a Lab write needs a rule) |
| Coach `askCoach`, `getCoachQuota`, safety lockout (`functions/src/coach.ts`, `quota.ts`, `safety.ts`) | `FakeCoachService` | fake | Claude |
| Support chat `supportChat` (`functions/src/supportChat.ts`, KB `functions/src/kb.ts`) | `FakeSupportService` | fake | Claude |
| RevenueCat Web Billing: products `mtgac_adfree_monthly`, `mtgac_coach_monthly`, `mtgac_all_yearly`, `mtgac_data_export`, `mtgac_limited_overlay_monthly`; entitlements `ad_free`, `coach`, `limited_overlay`, `export_pack` (`docs/REVENUECAT_SETUP.md`); webhook `revenuecatWebhook` (`functions/src/entitlements.ts`) | `LocalSubscriptionService`; new plans Pro / Pro + Coach (`web/src/core/billing/tiers.ts`) | fake + new products needed | User (RevenueCat console), Claude (webhook, app) |
| 3-day trial (`users/{uid}.trial`, `validNewTrial` in rules) | Lab trial (local) | fake | Claude |
| Ads: AdSense (`app/tool/adsense.conf`, `ads.txt`, `app/web/adsense.js`); no AdMob in the Flutter code | house-ad placeholder | fake | Claude; user (AdSense site check) |
| Ladders `ladders/{lid}/players|decklists|matches`, `organizers`, `ladderCreated/Ended/Deleted`, `ladderResultsSweep`, `postLadderResultsNow` | `InMemoryLadderService` (localStorage) | fake | Claude |
| Discord: `DISCORD_LADDERS_WEBHOOK`, `DISCORD_LFG_WEBHOOK` secrets, `adminSettings/ladderResults` (`functions/src/ladderResults.ts`, `readyToPlay.ts`) | none (server-side, keeps working) | ready once ladders/ready are real | none |
| Ready to play `readyToPlay` | `LocalReadyService` (made-up friends) | fake | Claude |
| Profiles `publicProfiles`, `recordProfileView`, `getProfileViews`, `findPlayer` | `LocalShareService` | fake | Claude |
| Referrals `referralCodes`, `referrals`, `referralArena` | invite link (fake counts) | fake | Claude |
| Exports (credits, `users/{uid}/exports`, `spendsExportCredit`) | real files, fake credits | fake credits | Claude |
| Admin page: `listUsers`, `setBlocked`, `adminRollup`, `adminOnSync`, `adminListMirror`, tickets, broadcast, crashes (`functions/src/admin*.ts`) | `FakeAdminService` | fake | Claude |
| Telemetry / analytics: `analyticsDays`, `errorReports`, `crashIssues`, `errorAlert` emails (`app/lib/core/services/telemetry.dart`); no Google Analytics | none | missing | Claude |
| Email: Gmail SMTP via `GMAIL_APP_PASSWORD` from `schroederssoftwaresolutions@gmail.com` (`functions/src/email.ts`) | server-side, unchanged | ready | none |
| Draft ratings `draftRatings/{set}`, `ensureDraftRatings`, `refreshDraftRatings` | bundled 17Lands files (`npm run ratings`) | ready (different source) | decision (sec. 6) |
| Domain arenacoach.io (DNS at Squarespace, on default Hosting site); `*.web.app` redirect script in `app/web/index.html` | same site | ready | none on go day (no DNS change in the recommended path) |
| CI: `ci.yml`, `deploy.yml`, `e2e.yml`, `audit.yml` (all Flutter), `sss-brain-forward.yml` | Lab's `npm test`, `npm run build` | missing in live CI | Claude |
| Store/legal copy `store/*.md`, `store/web/*`, `store/revenuecat/*` | none | keep as is | none |

## 3. Pre-swap work (in order)

All of this lands on `gvu-claude` (Lab changes flow from this repo through the `web/` subtree;
functions/rules changes, if any, are made on `gvu-claude` too). Nothing deploys to
`mtg-arena-coach` except the existing `arenacoach-lab` site.

### 3.1 Wire Firebase into the Lab
- [ ] Add the Firebase JS SDK (Auth, Firestore, Functions, Database) and a web app config. Reuse
      the live project's web app config (public values, as in `app/lib/firebase_options.dart`).
      One config switch: `emulator` | `staging` | `production`.
- [ ] `createAppServices()` builds real services; `createFakeServices()` stays for tests and the
      demo switch (demo data never mixes with player data, per CLAUDE.md).

### 3.2 Real implementations behind the existing interfaces
Each item: write the class, unit-test it against the emulator, keep the interface.

- [ ] **AuthService → Firebase Auth.** Anonymous first, link email/password and Google; Apple
      only if the user enables it (`APPLE_SIGN_IN_WEB` in the live build). Honor
      `forceSignOutAt` and `blocked/{uid}` as the live app does.
- [ ] **DeckRepository → Firestore, same collections as the live app.** Schema mismatch found:
  - `web/docs/PARITY.md` ("Making the Lab real", step 2) points at `users/{uid}/decks/.../matches`
    from `docs/ARCHITECTURE.md`. That is stale. The live app writes log data to
    `users/{uid}/arenaDecks/{deckId}` (Arena deck id; `arenaDeckId, name, format, mainboard,
    sideboard, lastUpdated, arenaProvided`, plus `arenaPlayerId/Name`, `savedAt`),
    `users/{uid}/arenaMatches/{matchId}` (**one doc per match**: `matchId, result
    win|loss|draw, arenaDeckId, arenaDeckName, opponent, eventId, onPlay, gameWins, gameLosses,
    startedAt, endedAt`), `users/{uid}/arenaGames/{matchId}_{n}` (per-game detail),
    `users/{uid}/syncs/*`, `stats/summary`, and fields on `users/{uid}` (`lastLogSync`,
    `archiveMatchCount`, `rank`, `logFingerprints`, `arenaAccounts`...). See
    `app/lib/core/services/deck_repository.dart` (`saveLogArchive`, ~line 1059) and
    `app/lib/core/models/match_result.dart`.
  - The Lab models **one record per game** (`MatchResult` in `web/src/core/models.ts`:
    `playedAt, won, opponentColors, turns, matchId, gameNo, postBoard, landsByTurn...`) with
    Lab deck ids.
  - Plan: an adapter in `src/core/services/` that (a) reads `arenaMatches` + `arenaGames` +
    `arenaDecks` into Lab records (games without `arenaGames` detail become one record per
    game from `gameWins/gameLosses`, as the old-app importer `src/core/import/oldAppExport.ts`
    already does for the export); (b) writes new syncs in the **live shape first**
    (`arenaMatches` match-level docs, `arenaDecks`, `syncs`, `users/{uid}` fields) so an old
    desktop app on the same account still reads them, and puts Lab-only detail (timeline,
    opponent cards, play flags) as extra fields in `arenaGames`, which the Flutter reader
    ignores. Doc ids built with the same `_docId` rule (`/` → `_`) so a match synced by both
    apps is written once.
  - Draws: live has `draw`; the Lab has `won: boolean`. Decide the mapping (count as not-won,
    flag `draw: true`).
  - `stats` and `overlayDrafts` are excluded from the generic client rule; check their own
    rules before writing them.
- [ ] **SubscriptionService → RevenueCat Web Billing** (`@revenuecat/purchases-js`), app user id
      = Firebase uid, entitlements read from `users/{uid}` mirror fields
      (`isAdFree`, `adFreeExpiresAt`, `isCoach`, ... per `ENTITLEMENT_FIELD_PREFIX`).
      Remove the Lab tester switch (`labAllAccess`).
- [ ] **New plans** (decided 2026-12-03, see 6.2; list in `docs/BACKEND.md`, "Purchases at the swap"):
      the Lab sells Pro, Pro + Coach and Remove ads, which do not exist in RevenueCat. Needs:
      new products/entitlements (user, RevenueCat console, sandbox + production), the webhook
      mirroring the new entitlement (`functions/src/entitlements.ts`), `quota.ts` limits (Lab:
      free 5, Pro 10, Pro + Coach 50 a week; live: free 5, Coach 20, All access 50), and the
      old products mapped to Lab tiers (`tiers.ts` already treats them as earlier plans).
      Do not reuse the retired `pro` entitlement id (still mirrored for old events).
- [ ] **CoachService / SupportService →** `askCoach`, `getCoachQuota`, `supportChat` callables.
      Conversations move from this browser to `coachThreads` (server-written).
- [ ] **LadderService →** `ladders/*` + callables; invite links `/l/<id>`.
- [ ] **ReadyService →** `readyToPlay`. **ShareService →** `publicProfiles`,
      `recordProfileView`, `getProfileViews`; a Lab version of `p/index.html` for `shareMeta`.
- [ ] **AdminService →** `listUsers`, `setBlocked`, admin collections, RTDB presence (write
      `status/{uid}/{tab}` from the Lab so "online now" keeps working).
- [ ] **Telemetry:** write `analyticsDays/{day}_{uid}` and `errorReports` in the shape
      `telemetry.dart` writes, so the admin traffic and crash views don't go blank.
- [ ] **Exports and trial:** `users/{uid}.trial`, `exports/*` and `lastExportId` exactly as the
      rules expect (`validNewTrial`, `spendsExportCredit`).
- [ ] **Referrals:** `referralCodes`, `referrals`, `referralArena`.

### 3.3 Parity items still open in `docs/PARITY.md`
- [ ] Deck tracker during games (Not yet). Decide: required for the swap or after.
- [ ] Card ideas (Not yet). Same decision.
- [ ] Coach card rules text (Partial): comes free with real `askCoach`.
- [ ] Abuse lockout (Partial): comes with real `askCoach` (`coachUsage/safety`).
- [ ] Remove the "Bring your history from the old app" importer (step 8) once Firestore reads work.
- [ ] Replays: keep local-only (default) or sync compressed (step 6). Recommend local-only for
      the swap.
- [ ] `CONFIG.siteMoved = true` in `src/core/config.ts`, fed by the account's `lastLogSync`.

### 3.4 Ladders and Discord
- [ ] Real ladders against the emulator: create, invite via `/l/<id>`, record, end; confirm
      `ladderEnded` posts to a **test** Discord webhook (staging secret), never the live one.

### 3.5 Ads
- [ ] Port AdSense: read the same `ADSENSE_CLIENT` / `ADSENSE_SLOTS` (`app/tool/adsense.conf`)
      at build time, write `ads.txt`, keep `privacy-choices.html` / `ad-choices.js` (consent),
      hide ads for `ad_free` (both plans, Remove ads, the old Ad-free, invites).

### 3.6 Site files and URLs
- [ ] Copy `app/web/{privacy,terms,support,about,contact,404,privacy-choices}.html`, `guides/`,
      `og/`, icons, `manifest.json`, `apple-touch-icon.png` into `web/public/` (or regenerate from
      `store/*.md`), restyled later.
- [ ] Keep the `*.web.app` → arenacoach.io redirect from `app/web/index.html` in the Lab pages.
- [ ] Production hosting config without `X-Robots-Tag: noindex` (the `lab` target keeps it).
- [ ] Redirects: `/app/**` → `/app.html`; old `/app#...` has no Flutter hash routes, so land on
      the dashboard.
- [ ] `functions/scripts/copy-share-assets.js` copies from `app/web/p/index.html` and
      `app/web/icons/Icon-192.png`: point it at the Lab's files, or the functions build breaks
      the moment `app/` moves (section 5).

### 3.7 Staging run (never the live project)
- [ ] **Emulator first:** the live `firebase.json` already defines auth, firestore, database,
      functions and hosting emulators. Seed it with a copy of the user's own account (from the
      old app's "Export my data", or a user-run `gcloud firestore export` into a staging
      bucket) and run the Lab against it.
- [ ] **Then a staging project** the user creates (e.g. `arenacoach-staging`, Blaze, budget
      alert): deploy rules, functions (with test secrets: Anthropic key with a low limit,
      RevenueCat **sandbox** webhook, test Discord webhook), and the Lab to its Hosting. Test:
      sign in with an existing email account copy, see the same match count as the old app,
      buy a sandbox plan, ask the Coach, run a ladder, share a profile, open `/p/<id>` preview.
- [ ] Run the old Flutter web build against staging at the same time to prove both apps read
      each other's writes (section 3.8).

### 3.8 Data compatibility checks
- [ ] For a test account: match count, deck records and per-format counts equal in both apps
      (the Lab already checked this against the old export: 68 matches, 2026-12-02).
- [ ] Sync the same log in both apps: no duplicate `arenaMatches` docs.
- [ ] An old desktop app syncing after the swap still shows in the Lab.
- [ ] Rules tests (`functions` `npm run test:rules` on the emulator) pass with the Lab's writes;
      add a rules test for every new Lab write path.
- [ ] No migration script: the Lab reads the live shape, so there is nothing to convert.

### 3.9 Rollback readiness
- [ ] Keep `app/` buildable on `main` until the archive step (section 5); the rollback is a
      Hosting rollback, then a revert PR.
- [ ] Note the current live Hosting release (console: Hosting > Release history) before go.
- [ ] Functions changes from 3.2 are additive (new entitlement, new quotas) so the Flutter app
      keeps working if the site is rolled back.

## 4. Go-day runbook

Pre-checks (T-1 day): staging passed 3.7/3.8; RevenueCat production products exist; user has
said go. Pick a quiet hour (not a set release day).

| # | Step | Who / where | Time | Verify | Rollback |
|---|---|---|---|---|---|
| 1 | Freeze: no other merges to `main` | user | 0 | | |
| 2 | RevenueCat production: new Pro products, entitlements, offering current; allowed origin `arenacoach.io` | user, RevenueCat console | 15 min | products listed in production | archive new products (no buyers yet) |
| 3 | Firebase Auth > Settings > Authorized domains: `arenacoach.io` present (it should be already) | user, Firebase console | 2 min | listed | none needed |
| 4 | GitHub Actions variables: `RC_WEB_API_KEY` etc. readable by the Lab build (same names as `deploy.yml` uses today, passed as `VITE_*`) | user, GitHub repo settings | 5 min | | unset |
| 5 | Open PR `gvu-claude` → `main` (contents below); CI green | Claude | 15 min | `ci.yml` jobs pass | close PR |
| 6 | Merge | user (or Claude when told) | 1 min | `deploy.yml` starts | |
| 7 | `deploy.yml` deploys rules, indexes, RTDB rules, functions, hosting | CI | ~5–10 min (no Flutter build) | run green; https://arenacoach.io loads the Lab landing; `/app` opens the app; `/privacy`, `/terms` load; response has no `X-Robots-Tag` | **Hosting console > Release history > previous release > Roll back** (seconds); then a revert PR |
| 8 | Smoke test as a real account | user + Claude | 15 min | sign in → same matches/decks as before; plan shows; Coach answers (counts quota); Sync with the folder; `/p/<id>` preview shows the name; ladder page loads; admin page lists users | step 7 rollback |
| 9 | Watch for an hour: `errorReports`, functions logs, RevenueCat events, admin traffic | user + Claude | 60 min | no new error types | step 7 rollback |
| 10 | Announce (Discord, landing note); the reconnect banner explains the folder | user | 10 min | | |

**The PR into `main` changes (and only these, besides `web/`):**
- `firebase.json`: `hosting.public` `app/build/web` → `web/dist`; drop the Flutter-only headers
  (`canvaskit`, `main.dart.js`, `flutter_service_worker.js`...); add Lab cache headers from
  `web/firebase.json` (immutable `/assets/**`, no-cache HTML, `/data/**` 1 h) **without** the
  noindex header; keep the `shareMeta` rewrites for `/p/**`, `/og/p/**`, `/l/**`, `/og/l/**`;
  replace the `/app/**` and `**` → `/app/index.html` rewrites with `/app/**` → `/app.html`
  (redirect) and a real `404.html`; keep `cleanUrls: true`.
- `firebase.share-functions.json`: the same hosting edits (it mirrors `firebase.json`).
- `.github/workflows/deploy.yml`: "Build the website" becomes `npm ci && npm test && npm run
  build` in `web/` (Node 22, cache on `web/package-lock.json`); Flutter steps leave the deploy
  job; recommend the deploy job `needs: [checks]` with the Lab tests in `checks` for this PR.
  Add `web/docs/**` to `paths-ignore`.
- `.github/workflows/ci.yml`: add a `web` job (test + build); Flutter jobs removed or limited to
  `app/**` paths until the archive.
- `.github/workflows/e2e.yml`, `audit.yml`: Flutter-only; disable (or `workflow_dispatch`
  only) until Lab e2e exists.
- `functions/scripts/copy-share-assets.js`: share page template and logo from `web/`.
- `functions/src/entitlements.ts`, `quota.ts`: new plan entitlements and limits (3.2).
- `firestore.rules` (+ `functions/test` rules tests): only where the Lab adds a write path.
- `README.md`, `docs/DEPLOY_CI.md`: how the site is built now.

Timing: steps 2–4 can happen the day before; the merge-to-live part (5–8) is about 45 minutes,
most of it CI.

### 4.1 Fast path: deploy the Lab repo's production build (2026-12-03)

`npm run build:prod` builds `dist-prod/` (`SITE_TARGET=production LAB_BACKEND=on`: no Lab tag,
Brain or tester switch, no "Test site" line, backend on against the live project).
`firebase.prod.json` serves it at the root with the same rewrites (`/app/**` → `link.html`;
`/p/**`, `/og/p/**`, `/l/**`, `/og/l/**` → function `shareMeta`, us-central1) and cache headers,
without `X-Robots-Tag`. Nothing here deploys it.

Go live (owner's say-so, in the Lab repo):
1. Firebase console › Hosting: note the site that serves arenacoach.io (`<live-site>`) and its
   current release (Release history) for the rollback.
2. `npx -y firebase-tools@latest target:apply hosting production <live-site> --project mtg-arena-coach`
3. `npm ci && npm test && npm run build:prod`
4. `npx -y firebase-tools@latest deploy --config firebase.prod.json --only hosting:production --project mtg-arena-coach`
   (Hosting only: no rules, functions or indexes are in that file.)
5. Check: https://arenacoach.io loads the landing without "Lab"; `/app` shows the sign-in; `curl -sI https://arenacoach.io | grep -i robots` prints nothing; a `/p/<id>` link preview shows the name.

Roll back to the Flutter build: Hosting console › `<live-site>` › Release history › the release
noted in step 1 › Roll back (seconds; the Flutter files come back as they were). Or from the live
repo's `main`: re-run its `deploy.yml` (it builds and deploys the Flutter app to the same site).

## 5. Archiving the old app

- [ ] **Tag** the last Flutter release on `main` before the swap merge:
      `flutter-final-YYYY-MM-DD` (annotated, with the build SHA from `version.json`). A GitHub
      release with the Windows/macOS CI artifacts attached, if they are kept.
- [ ] **Move `app/` with history** (a separate PR after one quiet week): `git mv app legacy/flutter-app`
      (history follows with `git log --follow`), or delete `app/` from `main` and rely on the tag.
      Recommend `git mv` to `legacy/` for a month, then delete. Before either: step 3.6's
      `copy-share-assets.js` change must already be on `main`, and `e2e/`, `ci.yml` Flutter jobs,
      `audit.yml`, `app/tool/*` go with it.
- [ ] **Docs:** `docs/ARCHITECTURE.md` rewritten for the Lab (and its stale data model fixed);
      `docs/DEPLOYMENT_CHECKLIST.md` Flutter/store sections marked legacy.
- [ ] **GitHub repo:** archive `gvumathguy/arenaCoachLab` once development moves to
      `mtgArenaCoach/web/` (or keep it as the source and the subtree; decision 6.6).

**Store and desktop builds.** The repo has no `app/ios` / `app/android`, so phone store apps
may not exist; confirm. Options for each platform that is live:

| Option | What it means | Recommendation |
|---|---|---|
| Keep the old app listed | It shares Firestore, so it keeps working while the Lab writes the live shape (3.2) | Short term only (a month): no updates to it |
| Unpublish | Removed from sale; installed copies keep working until rules change | **Recommended** after 1 month for Windows/macOS: the browser folder access replaces them on Chromium |
| Replace with a PWA | Add a web manifest + service worker to the Lab; "Install app" on desktop and Android | **Recommended** for phones (phones can't read the Arena log anyway; they only view data) |
| Wrapper (Capacitor/TWA) in the stores | Store presence back, new review cycle, IAP rules apply (RevenueCat needs StoreKit/Play) | Later, only if store traffic matters |

Windows download: `/downloads/ArenaCoach-Windows.zip` already serves HTML on arenacoach.io, so
the Flutter "Download for Windows" button looks broken today; the Lab does not offer it. Firefox
and Safari users lack folder access and use upload/drop (Lab already explains this).

## 6. Risks and open decisions

1. **Schema mismatch (match vs game records).** Risk: players' history looks different or
   desktop apps stop seeing new syncs. *Recommend:* Lab reads and writes the live shape
   (3.2) and stores extra detail additively in `arenaGames`; no conversion script.
2. **New plans vs live catalogue. Decided (owner, 2026-12-03):** paid is the "AI tools" group
   only (Coach, Overlay with the deck tracker, Export); everything else is free. Two plans: Pro
   (Overlay + Export, $7.99/mo, $69/yr) and Pro + Coach ($19.99/mo, $179/yr), export credits as
   before; either turns ads off. New one-time Remove ads ($10, `mtgac_remove_ads`, `ad_free`).
   Free tastes: 5 Coach questions a week, the overlay on pick 1 of each pack, the deck tracker in
   the first game of each Limited event. The live catalogue stays honored with its entitlements;
   no forced migration. Built in the Lab (`tiers.ts`, `products.ts`); what to create in
   RevenueCat: `docs/BACKEND.md`, "Purchases at the swap". The audit's "Analysis free in live,
   Pro in the Lab" difference is resolved: Analysis and replays are free in the Lab too.
3. **Coach quotas differ** (Coach 20 vs Pro + Coach 50). *Recommend:* server `quota.ts` is the
   only source; set the Lab's display from `getCoachQuota`, not `tiers.ts` constants.
4. **Folder access lost at the move.** Browsers keep folder permission per site, so every player
   reconnects once. *Recommend:* flip `CONFIG.siteMoved` (banner without dismiss) and announce.
5. **Deploy runs without waiting for tests** (`deploy.yml` comment: owner's choice). *Recommend:*
   gate the deploy on the Lab tests for the swap PR at least; revert after if wanted.
6. **Where development continues.** *Recommend:* after the swap, develop in `mtgArenaCoach/web/`
   (one repo, one CI) and archive `arenaCoachLab`; the subtree sync stops.
7. **Desktop and phone apps.** *Recommend:* keep listed one month, then unpublish; add a PWA
   manifest to the Lab; no wrapper for now. User confirms which store listings exist.
8. **Missing parity (deck tracker, card ideas).** *Recommend:* not blockers; ship after.
9. **Draft ratings source** (live: `draftRatings` via functions; Lab: bundled 17Lands files).
   *Recommend:* keep the Lab's bundled files at swap; leave the live functions running and decide
   later about blending.
10. **Replays local-only.** *Recommend:* yes for the swap (no new Firestore cost); revisit.
11. **Staging project cost/ownership.** *Recommend:* the user creates `arenacoach-staging` with a
    $10 budget alert; emulator for everything else.
12. **Rollback after users write Lab data.** Since the Lab writes the live shape, a Hosting
    rollback is safe; Lab-only fields are ignored by Flutter. Keep that true: no destructive
    rules or schema changes in the swap PR.
13. **Apple sign-in on the web.** Not shown in the Lab; enabled only if the user sets up the
    Services ID. *Recommend:* leave off unless an account uses it (check Auth providers in the
    console).
