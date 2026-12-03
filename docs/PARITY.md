# Live app vs Lab: parity checklist

What the live Arena Coach (`schroederssoftwaresolutionsllc/mtgArenaCoach`, Flutter + Firebase)
does, and where the Lab stands. **Real** = works for real in the browser with no backend.
**Fake** = the screens and rules are there, behind a service interface with a fake
(kept in this browser); making it real means writing the real implementation of that
interface (see "Making the Lab real" below).

Updated 2026-12-02 (records by match, per-game format).

## Arena game data

| Live app | Lab | Notes |
|---|---|---|
| Player.log parser (decks, matches, rank, precons, Limited/Brawl events) | **Real** | `src/core/log/` ported from `mtga_log_parser.dart`; the live app's own test logs pass |
| Player-prev.log merged with Player.log | **Real** | |
| Read the log: remembered MTGA folder (Chromium), file upload, drop anywhere | **Real** | `BrowserLogSource`; folder handle kept in IndexedDB. A folder with no Player.log yet is remembered too (a Mac's Documents › MTGA Logs before Arena restarts) and moves one level down when the log turns up there |
| Desktop app reads the log straight from disk (Windows/macOS) | Not in Lab | The Lab is web only; the website path (folder/upload/drop) covers it |
| Auto-sync, only when the log changed | **Real** | When a match ends (match-end watch, every 2 s) and every 30 minutes as a backstop (the live app: every 30 s); syncs once on opening the site (folder connected, auto-sync on) and on coming back to the tab. Switch under the Sync button and in Settings |
| Detailed Logs off / no log / empty log explained | **Real** | |
| Folder Chrome won't answer about ("stuck"), folder without Player.log, failed read | **Real** | 4 s / 10 s timeouts as live (`logSource.ts`); explained on the dashboard with "Pick the folder again", "Upload log instead", "Show me how" and "Your games are safe" (an inline note, where live has a dialog); a standing warning under the Sync button, re-checked every 30 s, also for auto-sync errors (`core/syncProblems.ts`) |
| Countdown to the next auto-sync | Replaced (2026-12-02) | Games arrive when a match ends (match-end watch), so the timed sync runs every 30 minutes as a backstop and the countdown went. Under the Sync button: an Auto-sync switch and when the last sync was ("Last sync 4 min ago"), or "Needs the folder" / "Paused: press Sync to allow access" (`AutoSyncToggle.tsx`) |
| First-games guide for new players | **Real** | The player's own dashboard with no games says how the first ones arrive (folder watched / auto-sync off / uploaded file / nothing connected / phone), with "Watching for new games…"; the tutorial and Sync messages share the text (`core/firstGames.ts`) |
| First-run tutorial | **Real** | Six steps as in the live app (welcome, Detailed Logs with a picture of Arena's option, connect the log here with the result, what you'll see, reading tips, where setup stands). Opens by itself once per browser (`showTutorial`; per account once accounts are real), Skip / Next / Back / a dot per step, replay from Settings › Show setup tutorial. Lab wording where the Lab differs: games arrive when a match ends (not "30 seconds"), tips read Keep / Watch / Fix, and the plans line follows `core/billing/tiers.ts`. Copy that needs the backend (stats on other devices, signing in to see them, plans and Coach as real things) sits behind `CONFIG.accountSync` (`core/config.ts`, off): while off, those lines read "In this test version your stats stay in this browser; sync on the computer where you play." Turn it on with the backend |
| First-sync checklist and "Sync is working" | **Real** | On the empty dashboard and the tutorial's last step (`core/firstSync.ts`, `sync/FirstSyncChecklist.tsx`): computer and browser, connect the folder, find Player.log, Detailed Logs, first game; each done, next, or failed with its fix and a button, from the real sync state. The once-only "Sync is working. Your first games are in." card lists the newest three games until "Got it" |
| Sync in every section's header | **Real** | Every page header carries Sync with the last-sync line and the standing warning (the dashboard keeps the large one); a real Sync problem (stuck, no log, blocked, failed, Detailed Logs off) found on another page is said there as a status that can be dismissed for the session. Not on the Brain page (Lab-only) or a shared public profile |
| "Synced from" panel | **Partial** | Settings: the Arena tag and Wizards account id from the log, when and from how many log files, what is saved, the login. This browser only: other Arena accounts, the device and account totals need the backend's sync profile |
| Blocked folder and "Allow on every visit" | **Real** | A folder Chrome blocks reads "Couldn't open your saved log location… Pick it again", apart from "needs one click"; the tip to choose "Allow on every visit" shows once, after the first Sync where Chrome asked |
| Reconnect banner after the move to arenacoach.io | **Ready** | Under the page header for a signed-in player who synced before and has no folder in this browser. Today: a dismissible nudge to connect the folder. At launch flip `CONFIG.siteMoved` (`core/config.ts`): the move text, no dismiss. "Synced before" is this browser's last sync until the backend gives the account's sync profile |
| Per-game detail (turns, mulligans, life, cards drawn) | **Real** | `core/log/gameLog.ts` reads the GRE messages (port of `game_parser.dart`; matches the live app's expected results on its `player_gre.log`). One record per game (Bo3 games 2 and 3 marked post-board, with the sideboard swap); opening hand, lands by turn, timeline, opponent colors from cards they showed, mana screw/flood. Matches saved before get the detail on the next Sync while the log still holds them |
| Turn-by-turn replay | **Lab only** | Match page: step through each turn with your hand, both battlefields, graveyards, exile, life, library counts and what happened. Only what you could see (their hand is a count). Saved in this browser's IndexedDB, newest 2,000 games (~5–20 KB each) |
| Play flags | **Lab only** | Rule-based, from what Arena offered you (ActionsAvailableReq): missed land drops, turns ended with sorcery-speed spells marked castable, risky seven-card keeps; notes for being stuck on lands or flooded (`core/analysis/playFlags.ts`). Later: the AI Coach weighs "should have played X instead" from the same known state |
| Detailed Logs check | **Real** | Reads Arena's `DETAILED LOGS: ENABLED/DISABLED` line at the top of the newest log: status in Settings and the connect panel, a dashboard warning when it's off (older games still import), and how to turn it on |
| Live draft from the log (Quick, Premier, Sealed) | **Real** | `draftLog.ts` ported from `draft_log.dart`; the overlay looks every second and reads only what Arena added (`LogSource.tail`: the last 8 MB once, then new bytes; `services/liveDraft.ts`) |
| Pick score (0–100) with its breakdown | Done | Port of `draft_ranking.dart` (`core/draft/pickScore.ts`): card quality, then your colours once committed, the curve, creatures against spells, removal, creature types, no second legendary, and from pick 11 synergy (gold cards of your pair, shared themes, curve gaps). **Lab, creatures and spells:** live nudges only at the extremes (+0.005 under 50% creatures, +0.004 over 75%); here the deck aims for 16 creatures and 7 noncreature spells, counted from on-plan picks once your colours are set, and the kind with the bigger gap gains up to about 8 points, growing with the gap and as the picks left run out, scaled by how far the deck has come (`BALANCE` in `pickScore.ts`). Capped, so it settles close calls and never lifts a weak card over a clearly better one. The breakdown says it ("you have 14 creatures, 1 removal, 2 other spells: a good trick helps more now") and the picks line counts creatures, removal and other spells. The pop-up keeps its two lists (Best overall by card quality, Best in your colours by pick score) and shows every card's score and breakdown under "All N"; on the page a score opens its breakdown |
| Sets without win rates: an estimate from card facts | Done | Port of `rating_sources.dart`'s heuristic (`core/draft/cardFacts.ts`): rarity, what the rules text does (removal, evasion, card advantage…), body for cost, curve, colours. The facts ship with the app (`public/data/facts.json`, built from Scryfall by `npm run facts`; tags and numbers only, no rules text), so any set or cube ranks with no network and no server. The overlay says when a ranking is an estimate. Not ported: the server's on-demand and daily builds (not needed), pooled Arena Coach player results (needs the backend) |
| Suggested decks when the draft completes | Done | Port of `deck_builder.dart` (`core/draft/deckBuilder.ts`): up to three builds, one per colour pair, by BREAD and a target curve, a splash only for a bomb or removal with fixing, sideboard picks and the plan in plain words. Lab: tricks and counterspells (not weakly rated ones) take a slot before an 18th creature, where live cuts them first whatever the balance, and the plan says the mix ("16 creatures and 7 noncreature spells, a sound balance", or that the pool has few good noncreature spells) Lab: the land count stays the player's (12–20), with a hint when a low curve wants 16; Copy for Arena on every build |
| Choose your set, with a confidence score | Done | `core/draft/setConfidence.ts`, `overlay/SetPicker.tsx`: recent sets, Arena's cubes, any-set search, Draft or Sealed, High/Good/Fair/Early from the bundled ratings, the set's age, card details and your runs. Set names and dates ship in `public/data/sets.json` (`npm run facts`). Lab: the set picked also stands in when the log names none |
| One screen or two, with the windowed-mode tip | Done | Auto (screens found), One screen (opens 300×420), Two screens (360×560); the size you leave it at is kept per choice |
| Why no packs show | Done | No folder, Chrome's OK needed (Reconnect log folder in place), folder blocked or not answering, no Player.log, Detailed Logs off: in the pop-up and on the page, in Sync's words (`core/draft/overlayNotice.ts`) |
| "Your overlay" usage | Done, this device | Opens, drafts, packs, picks, top-pick rate, with and without the overlay; one summary per draft in this browser (`services/overlayUsageStore.ts`). Later, with the backend: saved to the account, and Admin › Overlay usage |
| Land count and suggested build in the overlay | **Lab only** | 17 lands to start (12–20); the spell slots (40 − lands), the suggested builds and the basic split follow it; Copy for Arena (`core/draft/landPlan.ts`) |
| "Use the overlay" when a draft starts | **Lab only** | While the app is open: banner on any page (subscribers: Open overlay; others: what it does + See the plan), tab-title marker and optional desktop notification in a background tab; once per event; Settings toggle. Needs a log that grows (connected folder) to catch a draft live |
| Draft pick ratings from 17lands | Done | Bundled from 17Lands public datasets (`npm run ratings`, the three newest Premier Draft sets): win rate when drawn, else average pick; credited in the overlay. Later: a scheduled server job, blended with pooled player results |
| Opponent archetype names and deck types | **Lab only** | Every opponent deck has one label, used everywhere it is shown (Analysis Matchups, Games and Sideboard, deck and match pages, format pages, dashboard, export): MTGTop8's archetype name ("The Rock (Golgari Control)") with the generic type ("Green-Black Midrange") under it, else the generic type alone. **Names:** Standard (30 archetypes) and Pioneer (+Explorer, 29) lists, bundled with up to 16 signature cards each (nonland cards in at least half of the archetype's recent lists; 387 to 392 cards a format), colors and style (`npm run archetypes`, robots.txt respected, 5 s between requests; slow: it takes hours). Historic (+Alchemy) has no list: MTGTop8 has no recent Historic metagame to read (too few events), so Historic opponents get the generic type. An opponent showing two of one archetype's signature cards (a Bo3 counts every game), or the one card the deck is named after, gets the name; a tie goes to the archetype that holds every color shown, then (from three matched cards up) the one that is exactly those colors, unless another tied archetype shares so much of its list that it could well have shown only those cards (over a 5% chance: a three-color deck lists most of a two-color deck's staples), else no name, so staples several archetypes share never name a deck (measured on the bundled lists: two to five of a deck's own signature cards give a wrong name under 0.5% of the time); one off-color card (splash, hybrid, stolen) is overlooked when three signature cards were seen (`core/analysis/archetypes.ts`). **Generic type:** the colors plus a play style guessed from the cards shown, using the bundled list's types and mana values (`core/analysis/playStyle.ts`: Aggro, Midrange, Tempo or Control; never Ramp or Combo, which need rules text); colors alone under six known nonland cards, when the cards don't say (cheap spells and few creatures), in Limited and Brawl, and for games with no cards kept (synced without detailed logs, or saved before the cards were kept and no longer in Arena's log). Old-app imports keep the opponent's revealed cards (importing the export again adds them to games already saved, changing nothing else). Export has separate `opponent`, `opponent_archetype` and `opponent_deck_type` columns, with text cells guarded against spreadsheet formulas. Credited on Matchups |
| Deck tracker during games | Done | Limited events, as live: cards left in the library, lands and spells left, land chance next draw and within 3 draws, each card "left/total" with both odds, per game (Bo3 games 2 and 3 on the sideboarded list). In the pop-up and on the Overlay page; "Keep the deck tracker during games" in Settings and on the Overlay page (off to start, overlay plan only); Complete step; the pop-up fades at the first match (switch off) or on Arena's home screen (switch on); Reopen pop-up. `core/log/matchLog.ts`, `core/draft/deckTracker.ts`, `services/liveGame.ts`, `services/overlayFlow.ts`. A game joined after its start says why it isn't tracked; odds carry "~" when the cards counted don't match Arena's library count. The plan check (overlay plan) is client-side only until the backend exists, like every other plan check in the Lab. Not yet seen against a real Arena game |

## Card data

| Live app | Lab | Notes |
|---|---|---|
| Bundled card list (name, type, cost, colors by Arena id) | **Real** | `public/data/cards.json`, `mana_costs.json` copied from the live app |
| Scryfall fallback for new cards, rate limited and cached | **Real** | `BundledCardService` |
| Card hover / tap preview with image, flip, Open on Scryfall | **Real** | `CardName`; images load from Scryfall at runtime (nothing shipped) |
| Card rules text in Coach answers | Partial | Coach finds named cards and reads type/cost; live reads full rules text from Scryfall server-side |
| Card ideas (swap suggestions from the legal pool) | Partial | What to cut is live's rule, from the player's games (`core/analysis/deckSwaps.ts`). What to try comes only from the deck's sideboard and the player's other decks of the same format: no Scryfall search of the legal pool, no rules text, no legality check (the bundled card list has none of these). Stricter than live on purpose: with 5 to 9 games drawn a cut needs a 15-point gap (live: 8 points from 5 games) and says "Only N games so far"; a card is compared only over games whose list could hold it, with at least 3 of them without it; games that ended in a draw are left out |
| Deck page: key cards and Keep this card, suggested list with swaps, per-card win rates, mana curve, most played, version history from the games, deck Matchups | **Real** | `features/decks/DeckViews.tsx`, `DeckSheets.tsx`; `core/analysis/deckCards.ts`, `deckStrategy.ts`, `deckSwaps.ts`, `deckVersions.ts`; kept cards and dismissed swaps in this browser (`deckPrefs`). Versions need games synced since lists were kept on them (earlier matches are counted and said). Lists are saved once each in a table beside the games; when the browser's storage is full, Sync says so and does not count as done |

## Decks

Decks come only from Arena: the app never adds, edits, hides or deletes one (decided
2026-12-01). Each Sync takes every deck as Arena has it now.

| Live app | Lab | Notes |
|---|---|---|
| A tab per deck, colored by its mana | **Real** | Decks from your log appear after Sync |
| Deck changes picked up on Sync (name, format, list) | **Real** | The change is recorded under Recent changes |
| Add / configure / delete a deck in the app | Removed on purpose | The live app's manual tabs are not carried over |
| Arena's own decks (precons, Color Challenge) kept out of Decks | **Real** | |
| Decklist grouped by type with real mana costs | **Real** | Costs from the bundled card list (`mana_costs.json`) |
| Export in Arena import format (copy, .txt) | **Real** | |
| Sideboard | **Real** | Shown in the list; exported |
| A deck deleted in Arena disappears | **Real** | On Sync: Arena logged the deletion, or the login deck list (StartHook) no longer has it. Its games stay in the record; a log with no login list removes nothing |

## Analysis and formats

| Live app | Lab | Notes |
|---|---|---|
| Dashboard, analysis tabs, Constructed, Limited, Brawl pages | **Real** on your data, demo data otherwise | Some panels need per-game detail (see above) |
| Limited runs and run pages | **Real** on your data | Worked out from your games as the live app does (`core/limited/runs.ts`, from `limited_stats.dart`): one run per event entry (same event and deck) until 7 wins or 3 losses, or 3 matches in a Traditional event; a newer entry of the event ends an unfinished one ("Ended early"), the newest unfinished one is in progress. Trophies: 7 wins, or 3–0. No prize (gems) or picks for your own runs: the games don't hold them (demo runs keep theirs). Not yet: sets drafted, color combinations, final records, by set and event type, deck shape, best and worst cards, filters |
| Brawl commanders, commander pages, Brawl decks | **Real** on your data | From your Brawl decks' commander card (Arena's command zone), or the commander an old-app import names per game (`core/brawl/commanders.ts`); decks sharing a commander are one commander. Brawl decks stay out of the Decks picker (as live); the Brawl page lists them and each commander page links to its decks. Each game keeps the commander it was played with (stamped at Sync; partners as one commander with both names), so a later swap leaves earlier games alone; a game saved before this goes by its deck's commander now. Not yet: commander casts and recasts, synergy plays, swings, commanders faced, ranked trend, deck norms, art |
| Brawl variants (Standard, Historic, Competitive Brawl) | **Real** | Kept on each game at Sync (queue, the deck's Arena format, deck size) and worked out for games saved earlier; the Brawl page offers the variants you played |
| Constructed: Timeless and Other | **Real** | Timeless has its own page; Alchemy, Pauper, Artisan, Gladiator and the like share Other, shown once played (as live). Games saved under Historic are re-filed by their event id on load. Both are in the Analysis format filter, which now goes by the game's format (not the deck's). Opponents in Timeless and Other get no archetype name: there is no MTGTop8 list for them, so they show by colors. Arena's own decks' events (Color Challenge, starter, precon) stay under the deck's format; live puts them under Other |
| Streak | **Real** | Counts matches, as live (a Bo3 is one result; a drawn match ends it) |
| Records and win rates count matches, as the old app does | **Real** | A Bo3 won 2–1 is one win; game win rate stays in Analysis. Each game counts in the format it was played in (a Standard deck in Pioneer Play counts under Pioneer); games synced before this, and old-app games marked "Unknown" (Direct Challenge), use the deck's format. Checked against the old app's export (2026-12-02): 68 matches, deck records and per-format counts match |
| Rank from the log | **Real** | Arena's two ladders, Constructed and Limited, each with its season number |
| This season and last season at the top of Constructed and Limited | **Real** | Arena's log only reports the current season, so each Sync keeps the season's latest rank; last season = the final rank kept for the season before |
| Rank history over the seasons | **Lab only** | Chart on the Dashboard (both ladders) and each ladder page, tier bands Bronze to Mythic, plus a season table |

## Coach and help

| Live app | Lab | Notes |
|---|---|---|
| Ask the Coach (Claude via `askCoach`) | Fake | Canned, deck- and card-aware answers |
| Quota by plan (free 5/wk, Coach 20/wk, All access 50/wk, trial 20/day), UTC reset, refund on failure | **Real rules**, local counts | Live counts on the server |
| Abuse safety check and lockout | Partial | Word list refuses; no lockout |
| Saved conversations | **Real** (this browser) | |
| Support chat (10 a day, not stored) | Fake | Canned answers |
| Submit an issue, Your issues (thread, reply, reopen, unread dot on Settings) | **Real** (this browser; demo shows made-up tickets) | Live's `supportTickets` in Firestore with the backend flag on (emulator only, `docs/BACKEND.md`); "Email me" doesn't open the mail app in the Lab. Inherited limit: Your issues reads at most 50 tickets in id order (oldest day first) and sorts them here, as live does; newest-first from the server (`orderBy createdAt desc` with the `uid` filter) needs a composite index live's `firestore.indexes.json` doesn't have |

## Accounts, plans, money

| Live app | Lab | Notes |
|---|---|---|
| Sign in: guest, email, Google, Apple; password reset | Fake | `LocalAuthService` in this browser; Apple not shown |
| Delete account and data | **Real** for local data | |
| RevenueCat catalogue: Ad-free, AI Coach, All access yearly, Data export, Limited Overlay | Fake checkout, **new plans** | Owner's decision (2026-12-03): paid is the "AI tools" group only (Coach, Overlay with the deck tracker, Export); everything else is free, as in live (every Analysis tab, replays of every game, play flags, deck pages, ladders, sync). Offered: Free, Pro = Overlay + Export ($7.99/mo, $69/yr), Pro + Coach ($19.99/mo, $179/yr), a one-time Remove ads ($10, `mtgac_remove_ads`, entitlement `ad_free`; shown to free players who still see ads) and the one-off Data export. Either plan turns ads off. The live catalogue stays as earlier plans (hidden, honored as sold). Free tastes in `core/billing/tiers.ts`: overlay on pick 1 of each pack, the deck tracker in the first game of each Limited event, 5 Coach questions a week (Pro 10, Pro + Coach 50). Names and prices: `PLAN_NAMES` / `PRICE` in `products.ts`. Before the swap: the RevenueCat list in `docs/BACKEND.md` ("Purchases at the swap") |
| 3-day trial, restore purchases, cancel | Fake | The trial now includes Pro and the overlay ("try everything") |
| Paid exports (credits) | Fake credits, **real** files | Demo data exports free |
| Ads (AdMob/AdSense), hidden for Ad-free | Fake | House ad placeholder |
| Invite friends (week of Ad-free per friend) | Fake | Link and counts; nobody can actually join |

## Social

| Live app | Lab | Notes |
|---|---|---|
| Ladders: standings, notes | **Real** (in memory), notes dropped | Per-match notes removed on purpose (2026-12-02) |
| Create a ladder, add players, record results (Elo), end | **Real** (in memory) | Live: invite links, Discord results posting |
| Ready to play | Fake | Friends ready are made up |
| Share my profile (public page, views, new link) | **Real** (this browser) | Live: `publicProfiles` in Firestore + link previews (`shareMeta`) |

## Admin and operations

| Live app | Lab | Notes |
|---|---|---|
| Admin page: Operations (broadcast, users and Online now, Registered, blocks, games, overlay usage, health and crashes with the health log, crash issues and Export, error monitoring settings, ladders on Discord settings and preview, technical support with threads and notes, trouble makers, subscriptions, website) and All players | **Real** with the backend on (emulator-tested against live's rules and callable stand-ins); seeded fake data off | Admins: a verified email on live's Admins list or `admins/{uid}` (flag off: `admin@arenacoach.lab`). The Lab never posts to Discord or sends email; see `docs/BACKEND.md` section 8 |
| Error alerts (Discord, email), adminRollup pipeline | Not in Lab | Server-side: live's functions read the settings the Admin page saves |
| Store listings, privacy policy, terms, CI deploys | Not in Lab | Stay with the live app until the switch |

## Making the Lab real (next phase)

Every fake is one class behind an interface in `src/core/services/`, built in
`createAppServices()` (`appServices.tsx`). Swap each for a real one:

1. `AuthService` → Firebase Auth (anonymous first, link email/Google/Apple), same project as the live app.
2. `PlayerDeckRepository` → Firestore `users/{uid}/…` (the live data model in mtgArenaCoach `docs/ARCHITECTURE.md`), so existing players keep their games.
3. `SubscriptionService` → RevenueCat Web Billing (same products), entitlements from the webhook.
4. `CoachService`, `SupportService` → the existing `askCoach` / `supportChat` functions.
5. `ShareService`, `ReadyService`, `AdminService`, ladders → the existing functions and collections.
6. Move the ratings build to a scheduled job (blending in pooled player results). Decide whether replays stay local-only (default) or sync compressed (~1 KB a game) with a retention limit.
7. Remove the Lab tester switch (Settings › Plan, `labAllAccess`, on by default for testing): real entitlements must come only from RevenueCat.
8. Remove the Lab's "Bring your history from the old app" importer (Settings › Arena log, `core/import/`): after the swap, history comes from the account in Firestore.
9. Decide on the old native apps (Windows, macOS, iOS, Android): they share the database, so they keep working; keep, update to point at the web app, or retire the store listings.
10. At launch on arenacoach.io: set `CONFIG.siteMoved = true` so the reconnect banner explains the move (the browser keeps folder access per app, so every player connects the folder once more), and feed it the account's sync profile.

Then: hosting, store/legal pages, and a data check against the live app before archiving it.

### Hosting checklist

- [x] **Test site:** Firebase Hosting site `arenacoach-lab` in `mtg-arena-coach` serves the Lab at
  https://arenacoach-lab.web.app (`npm run deploy:lab`). No custom domain (a `lab.` subdomain was tried and
  removed: arenacoach.io's DNS is at Squarespace, which has no API). When the real backend is wired, add
  arenacoach-lab.web.app to Firebase Auth's authorized domains and RevenueCat's allowed origins to test them there.
  Every response carries `X-Robots-Tag: noindex, nofollow`; the launch target must not.
- [ ] **The swap:** point the `arenacoach.io` domain (or the live site's deploy) at the Lab build without the noindex header,
  flip `CONFIG.siteMoved`, and keep the old Flutter build one deploy away for a rollback.
- [ ] **Site pages before the swap** (About, Contact, Support, Privacy, Terms, Privacy choices, Guides, 404: the live
  site's text, ported unchanged by `npm run site`):
  - **Owner's review needed:** Privacy, Terms and the plans list on About describe the live service (AdSense ads,
    the live plans and prices, Firebase accounts, the desktop apps). They must be rewritten by the owner for what
    the Lab does (browser storage, the new plans) before it replaces the live app. Edit the text in the live repo
    (`app/web`, `store/*.md`), then re-run `npm run site`; never reword it here.
  - Build the launch site with `SITE_TARGET=production npm run build`: it drops the "Test site: these pages
    describe the live Arena Coach service at arenacoach.io." line the lab build puts above every site page.
  - Privacy choices: the opt-out buttons are switched off while the Lab has no ads; if ads come back, port
    `ad-choices.js` and re-enable them in `scripts/import-site.mts`.
  - Canonical, `og:url` and `og:image` addresses are fixed to `https://arenacoach.io/...` (as live has them), on
    the test site too; change them in `scripts/import-site.mts`, `scripts/sitePages.ts` and `index.html` if the
    domain ever differs.
  - Old addresses (`/app/**`, `/p/<id>`, `/l/<id>`) are forwarded by `link.html` on the `lab` target; the launch
    target needs the same rewrites, clean URLs and no-cache rules, and link previews for `/p` and `/l` still
    need the `shareMeta` function.

- [ ] **Scryfall must stay reachable.** Card hover images and costs for cards the bundled list
  lacks load from Scryfall at runtime. The live app's Firebase Hosting (`firebase.json`) sets
  no Content-Security-Policy today, so this works as is. If a CSP is ever added (on the hosting
  or in `index.html`/`app.html`), it must allow:
  - `img-src https://api.scryfall.com https://cards.scryfall.io` (the image endpoints redirect to `cards.scryfall.io`)
  - `connect-src https://api.scryfall.com` (card lookups by Arena id)

  Without these the hover preview opens with "Image unavailable", exactly as on the artifact
  host (which allows only the page's own files). Check after deploying: hover a card from a
  synced log and see the image load.
