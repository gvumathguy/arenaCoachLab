# Live app vs Lab: full feature audit (2026-12-02)

Every behaviour of the live Arena Coach (Flutter + Firebase, `schroederssoftwaresolutionsllc/mtgArenaCoach`)
found by reading its code, and where the Lab stands on each: whether it exists, and whether a Lab
test exercises it. Four read-only audits, one per area. This supersedes `docs/PARITY.md` where the
two disagree (each part ends with what PARITY.md gets wrong or leaves out).

**Lab status:** Real = works for real · Fake = screens on a stand-in service · Partial = some of it ·
Missing · Not applicable (desktop-only, or replaced on purpose).
**Test evidence** names the Lab test that exercises the behaviour; "render only" and "none" are gaps.
"Tested" means an automated test; nothing here says what the owner has checked by hand.

| Area | Rows | Real | Fake | Partial | Missing | N/A |
|---|---|---|---|---|---|---|
| 1. Getting games in: log, sync, setup, draft overlay | 137 | 56 | 1 | 38 | 34 | 8 |
| 2. Stats screens: dashboard, decks, formats, analysis, export | 203 | 32 | 8 | 78 | 77 | 8 |
| 3. Social: ladders, Ready to play, Discord, sharing | 185 | 13 | 34 | 56 | 77 | 5 |
| 4. Accounts, plans, Coach, support, admin, site pages | 187 | 2 | 40 | 37 | 97 | 7 (+4 owned by other areas) |
| **Total** | **712** | **103** | **83** | **209** | **285** | **28** |

Open decisions for the owner are listed in `docs/NEXT_SESSION.md`.


---

# Part 1: log-sync-draft

## Audit 1: Arena game data and getting it in (log, sync, setup, draft overlay, card data)

Read-only audit, 2026-12-02. Live = `/home/user/mtgArenaCoach` (paths under `app/lib/` unless they start with `web/` or `functions/`). Lab = `/home/user/arenacoachlab` (paths under `src/`). Nothing was run; findings come from reading the code and the test files. "Render only" means a test mounts the page but asserts nothing about the behaviour.

Scope notes:
- Sync UI on the live side lives outside the folders named in the brief (`features/dashboard/sync_*.dart`, `features/common/auto_sync_guide.dart`, `log_location_dialog.dart`, `sync_help.dart`, `chrome_banner.dart`, `reconnect_banner.dart`, `features/settings/settings_page.dart`, `core/services/*`). They are included because the sync behaviours cannot be listed without them.
- Analysis built on the parsed games (stats, format pages, ranks pages), accounts, plans, support chat and admin are other audits' areas. Where `features/home` touches them the row says so briefly.
- Per-game detail parsing (`core/analysis/game_parser.dart`, 1,048 lines) was checked only at the level of "does the Lab have it and is it tested", not field by field.

### 1. Behaviour table

### A. Log parsing

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Parse Player.log in one pass, never throw on malformed input, CRLF tolerated | core/log/mtga_log_parser.dart | Real | core/log/mtgaLogParser.ts | mtgaLogParser.test.ts ("never throws on empty or garbage input", "handles CRLF line endings the same") | Port; the live app's fixture logs are copied to `core/log/fixtures/` |
| Multi-line JSON blocks joined, braces inside strings ignored, truncated block dropped when a new entry starts | core/log/json_block_scanner.dart, mtga_log_parser.dart | Real | core/log/jsonBlockScanner.ts | mtgaLogParser.test.ts ("scanner joins a block across lines…", "reads legacy flat lists and multi-line JSON…") | |
| Timestamps in several locales (US, EU, dotted, ISO, AM/PM) and epoch forms (ms, s, .NET ticks) | core/log/log_timestamp.dart | Real | core/log/logTimestamp.ts | mtgaLogParser.test.ts ("timestamps in several locales and epoch forms") | |
| Player name and Wizards id from `authenticateResponse`; name fallback from the match room | mtga_log_parser.dart | Real | mtgaLogParser.ts | mtgaLogParser.test.ts ("detects detailed logs and the local player") | |
| Decks from StartHook summaries, GetDeckLists (`Decks` map), legacy lists, bare deck objects, upserts (`Summary`+`Deck`), JSON-in-string payloads | mtga_log_parser.dart | Real | mtgaLogParser.ts | mtgaLogParser.test.ts ("extracts decks from StartHook, GetDeckLists and courses", "lets DeckUpsertDeckV2 override the older list"); deletedDecks.test.ts (DeckUpsertDeckV3) | Lab also reads V3 upserts |
| Course decks (`CourseDeckSummary`/`CourseDeck`) tied to their event; Draft/Sealed/Cube pool decks named "<event> deck", format Limited, never treated as Arena's | mtga_log_parser.dart | Real | mtgaLogParser.ts | mtgaLogParser.test.ts ("reads a Bo1 loss on the draw through the course deck") | The "named '<event> deck'" fallback has no direct Lab test that I found |
| Card lists as `{cardId, quantity}` or legacy flat `[id, count…]`; sideboard | mtga_log_parser.dart | Real | mtgaLogParser.ts | mtgaLogParser.test.ts ("reads legacy flat lists…") | |
| Arena localisation keys made readable (`?=?Loc/Decks/Precon/…` to "EPP BG Elves (Precon)"); precons and Arena-provided decks marked and kept out of the player's decks | mtga_log_parser.dart, models/arena_deck.dart | Real | mtgaLogParser.ts | mtgaLogParser.test.ts ("readable deck names", "makes precon names readable and marks them Arena-provided") | |
| Matches from `matchGameRoomStateChangedEvent`: Playing and MatchCompleted, only completed matches reported, game and match scope results, draws | mtga_log_parser.dart | Real | mtgaLogParser.ts | mtgaLogParser.test.ts ("reports only completed matches", "reads a Bo3 2-1 win"); investigation.gametypes.test.ts (draws, concessions, timeouts) | Lab goes further (winningTeamId 0 as a draw, result reasons) |
| Local player found by user id, then name without `#tag`, then GRE seat; opponent name | mtga_log_parser.dart | Real | mtgaLogParser.ts | mtgaLogParser.test.ts (indirect: local player, results) | No test isolates the three fallbacks |
| Play or draw from turn 1's active player, else the die roll winner | mtga_log_parser.dart | Real | mtgaLogParser.ts, gameLog.ts | mtgaLogParser.test.ts ("reads a Bo1 loss on the draw…"); investigation.gametypes.test.ts (play/draw per game) | |
| Deck for a match: event's deck, else last upserted, then refined to the known deck whose list equals the GRE `deckCards` | mtga_log_parser.dart | Real | mtgaLogParser.ts (`refineDeck`) | mtgaLogParser.test.ts ("falls back to the last upserted deck for a draw") | Refinement by exact card list: no dedicated Lab test found |
| Rank blocks (`constructedClass`/`limitedClass`, season) | mtga_log_parser.dart, models/arena_rank.dart | Real | mtgaLogParser.ts, toLab.ts (`ranksFrom`) | ranks.test.ts; deletedDecks.test.ts (a login list carrying the rank) | Rank pages are another audit's area |
| Detailed Logs detection: any API traffic means on | mtga_log_parser.dart (`sawApi`) | Real | mtgaLogParser.ts | mtgaLogParser.test.ts ("sees Detailed Logs off"); logSync.test.ts ("Detailed Logs check") | Lab also reads Arena's own `DETAILED LOGS: ENABLED/DISABLED` line in the sync parser (live reads that line only in the overlay watcher) |
| Player-prev.log merged with Player.log, later wins, matches deduped by id, a deck seen without cards keeps its older list | mtga_log_parser.dart (`merge`) | Real | mtgaLogParser.ts (`mergeLogs`) | mtgaLogParser.test.ts ("merges Player-prev.log and Player.log, later winning"); deletedDecks.test.ts | |
| Parser fed a line at a time with copyable state, so a growing log is parsed incrementally | mtga_log_parser.dart (`MtgaLogState`), services/incremental_logs.dart | Partial | mtgaLogParser.ts (`MtgaLogState`), services/logSyncService.ts | logSync.test.ts ("a quiet Sync skips an unchanged log") | Lab has the line-fed state but every sync re-reads and re-parses both whole files; no byte offsets, no checkpoints. Works, but slower on a large log |
| Per-game detail from GRE messages (turns, mulligans, opening hand, life, cards seen, sideboard swaps, concessions) | core/analysis/game_parser.dart | Real | core/log/gameLog.ts | gameLog.test.ts (parity with the live app on player_gre.log); investigation.gametypes.test.ts | Field-by-field parity not re-checked here; the test compares against the live app's expected games (`fixtures/py_games.json`, 15 KB) |
| Event id classified into format, best-of, ranked, Limited type, set code, readable name | core/analysis/game_format.dart (`classifyEvent`) | Partial | core/log/eventFormat.ts | mtgaLogParser.test.ts ("classifies Arena event ids"); investigation.gametypes.test.ts ("Bo1 and Bo3 per format", events) | Lab's version is a declared "simplified port": Alchemy and Timeless fold into Historic, Explorer into Pioneer, all Brawl variants into Brawl, no "Other constructed"/"Special event"/Power Cube groups. Format pages are another audit's area |
| A deck deleted in Arena (delete request, or missing from the login list) | not in live parser | Not applicable | mtgaLogParser.ts, toLab.ts | deletedDecks.test.ts | Lab-only (see section 5) |

### B. Where the log comes from, per platform

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Chromium: pick Arena's log folder once, handle remembered in IndexedDB, re-read on every visit | web/arena_fs.js, services/browser_folder*.dart | Real | services/logSource.ts (`BrowserLogSource`) | none for `BrowserLogSource` itself; FolderGuide.test.tsx covers `findLogFolder` and the guide; smallTouches.test.tsx covers Connect through the in-memory source | The class that talks to the browser (IndexedDB, permissions, File objects) is not imported by any test |
| Folder picker finds Player.log in the picked folder or one level down (any subfolder, up to 200 entries) | web/arena_fs.js (`findLogDir`) | Partial | logSource.ts (`findLogFolder`) | FolderGuide.test.tsx ("takes the folder picked, or the MTGA folder a level or three down") | Lab looks only down fixed names (MTGA, Wizards Of The Coast/MTGA, LocalLow/…, AppData/…, MTGA Logs). Picking Documents works; a custom-named log folder inside the picked folder is not found (live finds it) |
| A folder with no Player.log yet is remembered anyway ("nolog"), so auto-sync picks the log up once Arena writes it; relocates one level down later | web/arena_fs.js (`pick`, `files`) | Missing | logSource.ts (`pickFolder` returns `no-log` and remembers nothing) | none | Matters most on a Mac: the player makes Documents › MTGA Logs before Arena has written there |
| Permission states granted / prompt / denied; Sync asks for "Allow" from the click; one-time tip "choose Allow on every visit" | arena_fs.js, dashboard/sync_actions.dart | Partial | logSource.ts (`read`), sync/ConnectLog.tsx (`PROBLEM_TEXT`) | logSync.test.ts (auto-sync "flags a folder that needs a click", by setting `problem` by hand) | Lab asks on Sync and says "needs one click"; the "Allow on every visit" tip is missing; a denied answer reads the same as needs-permission |
| "Stuck" folder: Chrome never answers about a remembered folder (4 s / 10 s / 12 s timeouts), explained, with "Pick the folder again" | arena_fs.js (`within`), browser_folder.dart, dashboard/sync_problem.dart | Missing | none | none | In the Lab a hung `queryPermission` or `getFile` would leave Sync on "Reading Player.log" with no end. Live added this after seeing it on a Mac |
| Remembered folder whose Player.log is gone: "gone" state, chip beside Sync on every page, re-checked every 30 s | arena_fs.js (`fingerprint`), dashboard/no_log_warning.dart | Partial | logSource.ts (`failed`: "Player.log is not in that folder any more."), ConnectLog.tsx | none | Lab shows the message only after a manual Sync on the dashboard; no standing chip, no re-check |
| Read only the bytes Arena appended (stat + byte ranges, tail check for a rewritten log, new session detected by head hash) | services/incremental_logs.dart, arena_fs.js (`stat`, `readRange`) | Partial | logSource.ts (`peek`), services/matchEndWatch.ts | matchEnd.test.tsx ("reading just what the log gained") | Lab reads only new bytes for the match-end watch; Sync, the overlay and the draft watch read whole files |
| Upload log: file picker for Player.log (+ Player-prev.log), sorted oldest first; each pick replaces the last | services/log_source.dart (`PickedFileLogSource`), dashboard/sync_actions.dart | Real | sync/ConnectLog.tsx, logSource.ts (`useFiles`) | sync.test.tsx ("an uploaded Player.log replaces the demo games with the player's own") | Lab also accepts .txt |
| "That doesn't look like Arena's Player.log" when the picked file isn't one | dashboard/sync_actions.dart | Partial | ConnectLog.tsx (`no-detailed-logs` / `empty` texts) | logSync.test.ts ("explains a missing source and Detailed Logs being off") | Lab reports a wrong file as "Detailed Logs is off"; a non-.log/.txt file is ignored with no message |
| Drop Player.log anywhere on the page to sync it (any browser), Player.log sorted last | web/arena_fs.js (`arenaDrop`), services/log_drops*.dart | Real | sync/LogDropZone.tsx | none | No test fires a drop. Lab adds a "Drop Player.log to sync" overlay while dragging |
| UTF-8 with or without BOM, invalid bytes never fail | services/log_source.dart (`decodeLog`) | Real | logSource.ts (`File.text()`) | none | Browser `Blob.text()` decodes leniently and drops the BOM; not asserted anywhere |
| Desktop app (Windows/macOS/Linux): default Player.log path per OS (incl. sandboxed Mac home, Steam Proton and Wine paths), reads from disk | core/log/log_locations*.dart, services/file_access_io.dart, log_source.dart (`FileLogSource`) | Not applicable | none | none | Desktop only; the Lab is web only. PARITY says so |
| Desktop: "Test path" probe, Browse for a path, default path override, "More log locations" (extra Player.log paths read on every sync), per-deck log path | services/sync_service.dart (`probe`), settings/settings_page.dart, log_source.dart (`browseForPath`) | Not applicable | none | none | Desktop only |
| "Get the Windows app" download panel for Windows browsers | common/sync_help.dart (`WindowsAppDownload`) | Not applicable | none | none | Switched off in live (`available = false`) |
| Phone or tablet: Sync only refreshes what a computer synced ("Refresh from cloud"); notice explaining logs can't be read here | common/sync_help.dart (`MobileSyncNotice`), dashboard/sync_actions.dart, sync_pill.dart | Missing | shell/MobileTag.tsx, core/firstGames.ts (`phone` text) | none for the tag; smallTouches.test.tsx covers the first-games phone text | Lab explains the limit (Mobile tag) but has no cloud, so a phone shows nothing synced on a computer. Needs the backend |
| Firefox/Safari: "Auto-sync needs Google Chrome" banner with "Copy link for Chrome" | common/chrome_banner.dart | Partial | sync/FirstGames.tsx (`useConnectFolder` message), ConnectLog.tsx (folder button hidden) | none | Lab hides the folder button and offers upload; no banner, no copy-link |
| Mac: Chrome can't open ~/Library; steps to have Arena write to Documents › MTGA Logs via `-logFile` (Steam steps, Epic line), Mac user-name box that fills the launch option, copy buttons | dashboard/sync_help_button.dart (`MacSteamSteps`, `MacFolderPanel`, `MacLogLocation`), common/auto_sync_guide.dart | Partial | sync/FolderGuide.tsx | FolderGuide.test.tsx ("Mac: explains Library is blocked, offers upload and the -logFile route starting in Documents") | Lab gives the two routes with copy buttons and opens the picker in Documents. Missing: the user-name box (Lab copies a line with YOUR-NAME to edit by hand), the numbered Steam walk-through, "make the folder" step detail |
| Windows: numbered steps with the folder path and a copy button; paste into the picker's address bar | common/auto_sync_guide.dart, common/sync_help.dart (`BrowserLogHelp`) | Real | sync/FolderGuide.tsx, ConnectLog.tsx ("Where is Player.log?") | FolderGuide.test.tsx ("Windows: the exact path to paste, then the picker") | |
| "Confirm your log location" step, once per account on desktop browsers; "Change log location" dialog (path, found/not found status, choose folder or upload) | common/log_location_dialog.dart, dashboard/sync_actions.dart | Partial | ConnectLog.tsx ("Choose another folder", Disconnect) | none | Lab has change and disconnect in Settings; no first-run confirm step, no found/not-found status line |
| Forget folder | settings/settings_page.dart, arena_fs.js (`forget`) | Real | ConnectLog.tsx (Disconnect), logSource.ts (`disconnect`) | none | |

### C. Sync

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| One Sync button: read logs, look up cards, save, update decks; never two at once | services/sync_service.dart (`syncAll`) | Real | services/logSyncService.ts, dashboard/SyncButton.tsx | logSync.test.ts ("reads, parses and saves decks and games from Player.log", "adds nothing twice") | Saved to this browser, not an account (accounts are another audit) |
| Sync button in every section's header (Dashboard, Decks, Coach, Settings…) and in empty states | dashboard/sync_pill.dart (live has a test `sync_button_everywhere_test.dart`) | Partial | dashboard/SyncButton.tsx (used only in dashboard/Dashboard.tsx) | sync.test.tsx | In the Lab, Sync is on the Dashboard only |
| Progress while syncing: named steps (Reading logs, Looking up cards, Saving to your account, Updating decks, Done), percent ring, details ("890 cards", "3 of 12 decks") | sync_service.dart (`steps`), dashboard/sync_button.dart, sync_pill.dart | Partial | dashboard/SyncButton.tsx (three phases, three-segment bar) | sync.test.tsx (indirect) | Lab shows three steps without counts or percent |
| Result toast after every sync: "Synced from <Arena tag> · this browser", decks · matches · N new; "Up to date"; "No games found yet"; "Sync finished with problems" with the first error | dashboard/sync_toast.dart | Partial | dashboard/SyncButton.tsx (status line), sync/ConnectLog.tsx (`SyncProblemNote`) | sync.test.tsx; logSync.test.ts | Lab: a status line under the button and a problem note on the dashboard. No Arena tag, no toast on other pages |
| "Synced 5m ago" under the button; tap brings the last result back; "Never synced" | sync_pill.dart | Real | sync/AutoSyncToggle.tsx (`agoText`), sync/DataBanner.tsx | smallTouches.test.tsx ("says how long ago, in words", "shows the last sync under the Sync button…") | No "tap to see last result" |
| Idempotent by match id; an unchanged log writes nothing (fingerprints of log, tabs and content; parser version forces a re-read) | sync_service.dart (`logFingerprint`, `contentPrint`) | Partial | logSyncService.ts, logSource.ts (stamp of name:size:modified) | logSync.test.ts ("adds nothing twice", "a quiet Sync skips an unchanged log…") | Lab skips an unchanged file only for quiet syncs and has no parser-version re-read: after a parser fix, games already saved are re-imported only while the log still holds them (PARITY says this for per-game detail) |
| Mid-match tick writes nothing; a game in progress waits until it ends on automatic syncs | sync_service.dart | Real | mtgaLogParser.ts (only completed matches), matchEndWatch.ts | mtgaLogParser.test.ts ("reports only completed matches") | By construction rather than by a dedicated test |
| Only relevant decks are kept: played, has a tab, or among the 30 most recently edited; Arena's own decks dropped (and tidied up from older versions) | sync_service.dart (`relevantDeckIds`, `_dropArenaProvided`) | Partial | core/log/toLab.ts (`importParsed`) | mtgaLogParser.test.ts (Arena-provided marking); deletedDecks.test.ts | Lab keeps every player-made deck the log lists (no 30-deck cut). Decided on purpose per PARITY ("each Sync takes every deck as Arena has it now"). Decks area is another audit |
| A tab per played deck created on first sync; Limited pool decks never get a tab; deck list, colours and name refreshed each sync | sync_service.dart (`autoCreateTabs`, `_syncTab`) | Real | toLab.ts, services/deckRepository.ts | logSync.test.ts ("records a change to a deck list as history") | |
| Card lookup failure doesn't fail the sync ("names/colors not updated") | sync_service.dart (`_resolve`) | Real | services/cardService.ts (never throws) | cardService.test.ts ("a network error is not remembered as missing", "survives a failed list load") | |
| Raw log copies stored (gzipped) in the account, from every device; "Sync all logs" re-downloads and re-parses them all, with a confirm dialog | sync_service.dart (`saveRawLog`, `syncAllLogs`), dashboard/sync_actions.dart, sync_pill.dart | Missing | none | none | Needs the backend. This is what lets live recompute old games after a parser change; PARITY does not list it |
| Sync profile saved with each sync: source device, Arena tag, Wizards id, Detailed Logs, logs read; "Synced from" panel (Arena account(s), captured on, saved totals, Arena Coach login) | sync_service.dart (`LogArchive`), models/sync_profile.dart, dashboard/synced_from_panel.dart | Missing | logSyncService.ts (`report.playerName` is kept but shown nowhere) | none | The player can't see whose Arena account a log belonged to |
| Player stats summary published after a sync and once a day on open (for Admin › All players and the pooled draft ratings) | sync_service.dart (`publishStatsSummary`, `dailyStatsSummary`) | Missing | none | none | Server-side dependency; feeds live's "Arena Coach players" draft ratings |
| After a sync with new matches: toast "Synced N new matches · <deck> (<format>)" with "Go to deck"; a "Last synced" button by Sync that jumps to the latest deck's section | features/home/last_synced.dart, home_shell.dart (`_synced`) | Partial | sync/MatchEndNotice.tsx | matchEnd.test.tsx ("from the dashboard, opens the format just played and says what was synced") | Lab: notice with result and "Open match", and it moves you from the dashboard/format pages to the format played (live decided a sync never moves you). Only after a match-end sync, not after a manual Sync; no standing "Last synced" button |
| "Reset synced data" forgets the last result and incremental state | sync_service.dart (`forgetLastResult`), settings/reset_data.dart | Real | settings/SettingsPage.tsx (reset), logSyncService.ts (`reset`) | none found for the Settings reset button | Reset is mainly another audit's area |
| `?debug=sync` logs every auto-sync tick, stat and read to the console | services/auto_sync.dart, web/arena_fs.js | Missing | none | none | Support/diagnostic aid |
| Sync errors collected and shown, never thrown (folder read failed, parse failed, save failed) | sync_service.dart | Partial | logSyncService.ts (`fail`), ConnectLog.tsx | logSync.test.ts ("explains a missing source and Detailed Logs being off") | The `failed` path (read error) has no test; a throw inside parse or import is not caught by `run` and would reject the Sync promise (SyncButton ignores the rejection, phase stays on the last step). Uncertain how reachable; parser itself never throws |

### D. Auto-sync

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Auto-sync while the site is open, only when the log changed (modified time and size), never asks for permission | services/auto_sync.dart | Real | services/autoSync.ts, logSyncService.ts (`syncQuietly`) | logSync.test.ts ("auto-sync ticks quietly on its interval and stops", "a quiet Sync skips an unchanged log…") | Interval is 30 min in the Lab (live: 30 s); the match-end watch covers the gap. PARITY documents this |
| Sync right after sign-in / on opening the site | auto_sync.dart (`_onChange` schedules `check`) | Missing | autoSync.ts (`start` only starts the 30-minute wait) | none | Games played while the site was closed don't arrive on open: the first automatic read is 30 minutes later, or when the tab is hidden and shown again, or when the next match ends. PARITY's "syncs on coming back to the tab" is true only for a hide/show |
| New games arrive within about 30 s of finishing | auto_sync.dart (30 s tick) | Real | services/matchEndWatch.ts (2 s peek for the match-completed line, then a quiet sync) | matchEnd.test.tsx ("syncs only when Arena writes the match-completed line…") | Different mechanism, faster. Needs a connected folder and auto-sync on |
| Paused while the tab is hidden; catches up on return | auto_sync.dart (`setVisible`) | Real | autoSync.ts (`onVisibility`) | logSync.test.ts ("auto-sync reports where the wait is, pauses while the tab is hidden…") | The catch-up sync on return is in the code; that test checks the pause, I did not see an assert on the sync firing at return |
| Paused when the browser wants "Allow" again: "Auto-sync paused · tap Sync to resume"; a manual sync resumes it | auto_sync.dart, sync_pill.dart | Real | autoSync.ts (`paused: 'permission'`), sync/AutoSyncToggle.tsx | logSync.test.ts; smallTouches.test.tsx ("says what auto-sync is doing") | |
| On/off per user per device; turned on automatically when a folder is connected | settings/settings_page.dart (`autoSyncSwitch`), dashboard/sync_actions.dart | Real | settings/SettingsPage.tsx, sync/AutoSyncToggle.tsx, sync/FirstGames.tsx (`useConnectFolder`) | smallTouches.test.tsx ("turns auto-sync off and on…", "Connect picks the folder, turns auto-sync on and syncs") | Lab's switch is per browser, not per user. The Settings checkbox itself has no test (the switch under Sync does) |
| Off on sign-out; never for a blocked account | auto_sync.dart (`enabled`) | Missing | App.tsx (`useRunAutoSync` follows the setting only) | none | Lab auto-sync runs whether or not anyone is signed in. Becomes relevant when accounts are real |
| Countdown to the next auto-sync: gold glow on the Sync icon, "Next sync in 12s", pop when it fires, thin bar on "Watching for new games…" | dashboard/sync_countdown.dart | Not applicable | sync/AutoSyncToggle.tsx | smallTouches.test.tsx ("…and no countdown") | Replaced on purpose (PARITY, 2026-12-02): last-sync time instead |
| Auto-sync status in Settings: "Auto-sync: on · watching "MTGA Logs"", last check time, last error | settings/settings_page.dart (`autoSyncStatus`) | Partial | sync/AutoSyncToggle.tsx (status under Sync), sync/FirstGames.tsx (`WatchingForGames`) | smallTouches.test.tsx | Lab shows state and last sync; no "last check" vs "last sync" distinction and no last-error line. An auto-sync failure other than permission is silent |
| Auto-sync error surfaced: "Auto-sync error · see Settings", "No Player.log in "<folder>"…", "Chrome stopped answering…" | auto_sync.dart (`lastError`), sync_pill.dart | Missing | autoSync.ts (catches and waits) | none | |
| Sync tooltip says what a press does on this device ("Sync now · Auto-sync on", "Upload log · Connect your log folder…", "Refresh from cloud", Mac Steam hint) | dashboard/sync_pill.dart | Missing | dashboard/SyncButton.tsx | none | Lab's button always says "Sync" |
| Reconnect banner after the move to arenacoach.io (signed in, synced before, no folder on this address) with Connect | common/reconnect_banner.dart | Real | sync/ReconnectBanner.tsx, core/config.ts | smallTouches.test.tsx ("reconnect banner": 3 tests) | "Synced before" is this browser's last sync until the backend supplies the account's sync profile (PARITY says "Ready") |

### E. Empty and error states

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Empty dashboard: "Play a game to see your stats" with what is connected (nothing / folder watched / phone) | dashboard/first_games.dart | Real | sync/FirstGames.tsx, core/firstGames.ts | smallTouches.test.tsx ("first games": 3 tests) | Lab adds auto-sync-off and uploaded-file variants |
| "Watching for new games…" with the last check | first_games.dart (`WatchingForGames`) | Real | sync/FirstGames.tsx | smallTouches.test.tsx ("with a watched folder it says the games show up by themselves") | |
| Folder connected but Arena hasn't written a log there yet: "Folder connected… it will appear here automatically" | first_games.dart (`noLogYet`) | Missing | none | none | Follows from the Lab not remembering a folder without Player.log |
| Log read, no finished match: "Connected, no games found yet…" | first_games.dart (`noMatches`), sync_toast.dart | Real | core/firstGames.ts, ConnectLog.tsx (`empty`) | smallTouches.test.tsx (first games); logSync.test.ts | |
| Detailed Logs off: explained with exact steps | setup/first_sync_check.dart, overlay_controller.dart (`detailedLogsSteps`) | Real | sync/DetailedLogs.tsx, ConnectLog.tsx | smallTouches.test.tsx ("Detailed Logs guidance": 3 tests); logSync.test.ts ("Detailed Logs check") | Lab adds a standing status in Settings and a dashboard warning |
| Sync problem dialog: stuck / still stuck / no log / failed, with "Pick the folder again", "Upload log instead", "Show setup steps", and "Your games are safe" | dashboard/sync_problem.dart | Partial | ConnectLog.tsx (`SyncProblemNote`) | sync.test.tsx ("without a log, Sync explains how to connect one") | Lab: an inline note with the connect panel for no-source and failed. No dialog, no stuck cases, no reassurance line |
| Offline banner ("Offline mode: cloud sync is unavailable…", demo mode notice) | features/home/home_shell.dart (`_OfflineBar`), bootstrap.dart | Not applicable | shell/AppShell.tsx (footer "Lab build…") | none | The Lab has no cloud to be offline from yet. Needed once the backend is wired |

### F. First-run setup and tutorial

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| First-run tutorial shown once per account (flag on the account), replay from Settings › "Show setup tutorial", Skip, Next/Back, dots, 6 steps | tutorial/tutorial_page.dart, app.dart, settings/support_section.dart | Partial | tutorial/TutorialPage.tsx (a static page at /app/tutorial in the nav) | sections.test.tsx ("tutorial has three steps and its last step opens Settings at the Arena log section") | Lab's tutorial is one static page of three text steps. Never shown automatically (`showTutorial` exists in settingsStore.ts and is read nowhere), no Skip/Next/Back |
| Tutorial step 1: welcome, "Syncing works on a PC or Mac only", "Free, with optional plans" | tutorial_page.dart (`_WelcomeStep`) | Missing | none | none | |
| Tutorial step 2: Detailed Logs, with a mock of Arena's Options › Account checkbox | tutorial_page.dart (`_DetailedLogsStep`) | Partial | TutorialPage.tsx (step 1 text) | sections.test.tsx (step count only) | Text only, no picture |
| Tutorial step 3: connect the log inside the tutorial, per device (phone: go to your computer; desktop app; Windows Chrome: Connect; Mac: launch option then Connect, or upload; Firefox/Safari: upload), with the result ("Found 12 matches. You're all set.", "No folder chosen…", stuck, blocked) | tutorial_page.dart (`_SyncStep`) | Partial | TutorialPage.tsx (step 2 paths, step 3 link to Settings) | sections.test.tsx (the link) | Lab sends the player to Settings to connect; nothing is done or confirmed in the tutorial. The Windows path shown here (`%AppData%\..\LocalLow\…`) differs from the one in the folder guide (`%USERPROFILE%\AppData\LocalLow\…`) |
| Tutorial step 4: "What you'll see" (12 tiles: record, matchups, play/draw, mulligans, mana, card impact, threats, pace, sideboarding, timelines, deck changes, changes to try) and "Better data, better advice" | tutorial_page.dart (`_TrackStep`, `_DataNote`) | Missing | none | none | |
| Tutorial step 5: "Reading tips" (teal/coral tone meaning, a tappable example suggestion) | tutorial_page.dart (`_SuggestionsStep`) | Missing | none | none | |
| Tutorial step 6: start ("Play a game… within about 30 seconds", Go to my dashboard) | tutorial_page.dart (`_StartStep`) | Partial | TutorialPage.tsx (step 3) | sections.test.tsx | |
| First-sync checklist on the empty dashboard and the tutorial's last step: live steps (computer and browser; connect folder; find Player.log; Detailed Logs; first game), each green when done, amber with its fix and a button when failed, "n of 5" count | setup/first_sync_check.dart | Missing | sync/FirstGames.tsx (one paragraph + connect panel) | none | The Lab says what to do in one sentence; it does not show which step is done or failing |
| "Show me how" walkthrough from the checklist; "Upload log instead" | first_sync_check.dart | Partial | sync/FolderGuide.tsx, ConnectLog.tsx | FolderGuide.test.tsx | Guide exists; not as a stepped walkthrough |
| Once-only "Sync is working. Your first games are in." card with the first few games and "Got it" | first_sync_check.dart (`FirstSyncSuccess`, `FirstGamesList`) | Missing | none | none | |
| "How syncing works" walkthrough behind the "?" by Sync (3 steps), shown once by itself after the tutorial | dashboard/sync_help_button.dart, common/section_walkthrough.dart | Partial | ConnectLog.tsx ("Where is Player.log?" details) | none | No "?" by Sync, no auto-show |
| Privacy line: log read in the browser, never uploaded; only stats saved | common/auto_sync_guide.dart | Real | ConnectLog.tsx, TutorialPage.tsx, DataBanner.tsx | sections.test.tsx (render only for this line) | |

### G. Draft overlay

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Follow a draft from the log: Quick Draft (`DraftPack`, bot picks), Premier/Traditional (`Draft.Notify` `PackCards`/`SelfPick`), JSON-string payloads, picks counted once though logged twice, Pick-Two (several cards per pick), final pool from `CardPool`, completion signals | core/log/draft_log.dart | Real | core/log/draftLog.ts | draftLog.test.ts ("follows a Quick Draft…", "follows a Premier Draft notify and a JSON-string payload") | Pick-Two and the `CardPool` override are ported (same field names) but I found no test for them |
| Sealed: whole pool at once, complete from the start, only for the event joined now or still at deck building, pool of 40+ | draft_log.dart (`_applySealed`) | Real | draftLog.ts (`applySealed`) | draftLog.test.ts ("reads a Sealed pool as complete with no picks"); draftWatch.test.ts | |
| A match starting ends the draft view | draft_log.dart | Real | draftLog.ts | draftLog.test.ts ("a match starting ends the draft view; garbage never throws") | |
| Watch the log every second while the overlay is open, reading only what was appended (2 MB backlog on first look; a shrunken log restarts) | services/live_draft.dart | Partial | services/liveDraft.ts | liveDraft.test.ts ("reads only what the log added, and follows a new file from the start") | Lab feeds only the new text to the reader, but gets it by re-reading the whole of Player-prev.log and Player.log whenever Player.log's size changes (every second during a draft or game). No 2 MB backlog cap. Functionally right; heavy on a large log |
| Always-on-top window (Document Picture-in-Picture), opened from a click, closes with the window | web/arena_overlay.js, core/overlay/overlay_window*.dart | Real | overlay/popout/PopoutProvider.tsx | PopoutProvider.test.tsx (opens, portals, cleans up on pagehide, refusal message, unsupported note) | |
| Overlay content mirrored in the tab (handy when the window is on another monitor) | features/overlay/overlay_page.dart (`_Mirror`) | Real | overlay/OverlayPage.tsx (`LiveOverlay`) | OverlayPage.test.tsx | In the Lab the page is a full overlay in its own right, usable without the pop-up |
| Browser can't open the window: "open Arena Coach in Google Chrome" (and "Works best in Google Chrome" on Edge), copy-link banner | overlay_page.dart, common/chrome_banner.dart, arena_overlay.js (`browser`) | Partial | OverlayPage.tsx (`PopoutRow`) | PopoutProvider.test.tsx ("without the API: no Pop out button, a one-line note…") | One-line note, no copy-link, no Edge note |
| "Your browser didn't open the overlay window. Allow pop-ups…" | overlay_page.dart | Real | PopoutProvider.tsx (`OPEN_FAILED`) | PopoutProvider.test.tsx ("says so when the browser refuses…") | |
| One screen or two: Auto (detects screens via window-management permission or `screen.isExtended`), One screen (compact 290×420), Two screens (340×560); one-time "Playing on one screen?" tip (Arena windowed, not macOS full screen) | overlay_controller.dart (`OverlayLayout`), overlay_page.dart (`_Layout`, `_OneScreenTip`), arena_overlay.js (`screens`) | Partial | PopoutProvider.tsx (saved size, clamped 300–480 × 420–720), popout.css (compact lines by window size) | PopoutProvider.test.tsx ("reuses the saved size, clamped…", "saves the last size seen while open…") | Lab remembers the size the player dragged to and adapts text to it. No screen detection, no layout choice, no windowed-mode tip (without which the overlay can't sit on top of a full-screen Arena) |
| Pack ranking: every card gets a 0–100 pick score; top pick "Take this" with a purple flame sized by score; strong cards a smaller glow; bottom 40% dimmed; reasons ("On color (UW)", "fills 2-drop", "removal (you have 1)"); hover breakdown (card quality ± adjustments) | core/analysis/draft_ranking.dart, core/overlay/overlay_view.dart | Partial | core/draft/draftPicks.ts (`packLists`, grades, reasons), core/log/draftLog.ts (`rankPack`), popout/PopoutPanel.tsx, PopParts.tsx | draftPicks.test.ts (grades, packLists, fit, reasons); PopoutPanel.test.tsx; OverlayPage.test.tsx ("ranks the pack by 17Lands win rate when drawn…") | Different model: letter grades (A+ to F) from 17Lands win rates, two lists (Best overall, Best in your colours), fit tags. Missing against live: curve/creature-count/removal needs, synergy from pick 11 (themes, tribes, gold cards), no-second-legendary, the 0–100 score and its breakdown |
| Ratings blended from sources by where the set is in its life: 17Lands, Arena Coach players' pooled results, Scryfall card-facts heuristic; confidence by games | core/analysis/rating_sources.dart, overlay_controller.dart (`ratingsFromDoc`) | Partial | services/ratingsService.ts, core/draft/ratingsAggregate.ts, scripts/build-ratings.mts | ratingsService.test.ts; ratingsAggregate.test.ts | Lab uses one source, 17Lands public datasets, bundled at build time (FRA, HOB, TRK today). Note live's server leaves `s17` empty (`functions/src/draftRatings.ts`), so in production live ranks on players' pooled results + the heuristic, while the Lab ranks on real 17Lands numbers |
| A set with no ratings yet: "Early estimate" from card facts (rarity, type, cost, rules-text tags such as removal, body for cost), with a note saying so | rating_sources.dart (`ScryfallHeuristicSource`), overlay_view.dart (`earlyEstimateNote`) | Partial | overlay/RatingsCredit.tsx ("No card ratings for X yet: ranking by colours and curve"), draftLog.ts (`rankPack`) | draftPicks.test.ts ("without a ratings file, orders by colours and curve"); PopoutPanel.test.tsx ("without a ratings file the credit says how it ranks") | Lab falls back to colours and curve only: no card-quality estimate at all for a new set, a cube, or any set outside the three bundled |
| Server builds a set's ratings on demand when the overlay meets a set it has none for (`ensureDraftRatings`, at most once per 6 h), and daily for sets released in the last 120 days | functions/src/draftRatings.ts, overlay_controller.dart (`requestRatings`) | Missing | scripts/build-ratings.mts (manual `npm run ratings`) | none | A new set needs someone to run the script and deploy. PARITY lists "a scheduled server job" as later work |
| Cards the bundled list lacks (new set) looked up on Scryfall in the background and the pack re-shown with names, costs, colours | overlay_controller.dart (`_lookUp`) | Real | overlay/useDraftModel.ts (`cards.resolve` on unknown ids) | cardService.test.ts ("asks Scryfall for ids the list lacks…") | The hook's effect itself is not asserted in an overlay test |
| Ratings credit shown ("Ratings: Data from 17Lands · …" with link) | overlay_view.dart (`_credits`) | Real | overlay/RatingsCredit.tsx | OverlayPage.test.tsx ("…credits 17Lands at the top") | |
| Your picks under the pack: count, committed colours, curve bars 1 to 6+ with short slots in gold, colour counts, creatures and removal counts | overlay_view.dart (`_poolHtml`), draft_ranking.dart (`PickContext`) | Partial | popout/PopParts.tsx (`PopTracker`, `PopCurve`, `YoursLine`), OverlayPage.tsx ("Your picks") | PopoutPanel.test.tsx; draftPicks.test.ts ("curve and key", "yourColours") | Lab has colours with counts, colour lane, curve. No gap marking, no creature/removal counts |
| Between picks: "Waiting for the next pack… N picked so far"; outside a draft: "Waiting for a draft to start…" | overlay_view.dart | Real | PopoutPanel.tsx, OverlayPage.tsx | PopoutPanel.test.tsx ("no draft yet…", "waiting: names the card you took and the next pick") | |
| Edge pulse (light blue) while the overlay is working; fade-in, staggered rows, reduced-motion respected | arena_overlay.js | Partial | popout/popout.css, PopParts.tsx (Live/Paused dot) | PopoutPanel.test.tsx ("the Live dot turns to Paused…") | Different signal (a Live dot). Visual only |
| Notices in the window when it can't follow the log: no folder connected; Chrome needs your OK again; can't read the log; no Player.log in the folder; Detailed Logs off (with steps) | overlay_controller.dart (`notice`) | Partial | PopoutPanel.tsx ("Not reading the log"), OverlayPage.tsx (no-source / needs-permission) | PopoutPanel.test.tsx ("not connected: says so…"); OverlayPage.test.tsx ("…asks for the log") | Lab covers no folder and needs-permission. Missing: Detailed Logs off (the overlay just waits forever for a draft), no Player.log, read error |
| "Reconnect log folder" button on the Overlay page; opening the overlay asks for the folder permission within the same click | overlay_page.dart, overlay_controller.dart (`open`) | Partial | OverlayPage.tsx ("Press Sync once on the dashboard so the browser can read the folder again") | none | Lab sends the player to the dashboard to press Sync; no in-place reconnect |
| When the draft completes (or a Sealed pool opens): up to three suggested 40-card decks in tabs ("Best", "Option 2"…), one per colour pair, built by BREAD and a target curve, 23 spells + 17 lands (24/16 for aggro), splash only for a bomb or removal with fixing, sideboard picks, and a plain-words synopsis (plan, synergies, key cards, how to play) | core/analysis/deck_builder.dart, overlay_view.dart (`_deckHtml`), overlay_controller.dart | Partial | core/draft/landPlan.ts (`suggestBuild`), OverlayPage.tsx (`BuildPanel`), PopoutPanel.tsx (finished view) | landPlan.test.ts ("suggested build": 5 tests); PopoutPanel.test.tsx ("finished: the land plan, basics split and Copy for Arena…"); OverlayPage.test.tsx (land count) | Lab suggests one build in the counted colours with an adjustable land count and Copy for Arena. Missing: alternative builds, synopsis, sideboard suggestions, splash logic, "Not enough playable cards" message |
| "Complete: start tracking games" button; then "Waiting for your next game…" | overlay_view.dart, overlay_controller.dart (`complete`) | Missing | none | none | Belongs with the deck tracker |
| Deck tracker during the event's games: cards left in library, lands and spells left, land chance next draw, each card "left/total" with its draw odds, cards with none left dimmed, resets each game (Bo3 games 2 and 3 after sideboarding), "Game 2 · over" | core/log/match_log.dart, overlay_controller.dart (`trackerView`), overlay_view.dart (`_trackerHtml`) | Missing | none | none | PARITY says "Not yet". The Lab's `gameLog.ts` reads the same GRE zones after the fact (replays), so the data path exists, but nothing shows it live |
| "Keep the deck tracker during games" switch (off: the overlay fades away when the event's first match starts) | overlay_controller.dart (`keepTracker`), overlay_page.dart | Missing | none | none | |
| Overlay follows the whole event: fades out over 3 s when Arena goes back to Home (reads `Client.SceneChange`), "Reopen overlay" picks up where it was | overlay_controller.dart (`_leftEvent`, `canReopen`), match_log.dart (`scene`) | Missing | none | none | The Lab's pop-up stays until closed; reopening re-reads the draft state from the log, which gives a similar result for picks |
| Hover a card name in the deck list or tracker for its Scryfall image | overlay_view.dart (`_img`), arena_overlay.js CSS | Partial | components/CardName.tsx (on the Overlay page) | CardName.test.tsx | On the Overlay page yes; the pop-up panel does not use `CardName` (no hover image there) |
| "Choose your set" before drafting: featured sets, "Any set or cube" search dialog, Draft/Sealed switch, and a 0–100 confidence per set (High/Good/Fair/Early) from game results, set age, card details and your own games, with a verdict line | features/overlay/set_picker.dart, core/analysis/set_confidence.dart, core/cards/set_catalog.dart | Missing | none | none | PARITY does not mention it |
| Set names and release dates from Scryfall `/sets`, cached | core/cards/set_catalog.dart | Missing | none | none | Lab shows set codes |
| "Your overlay" usage dashboard: times opened, drafts assisted, packs shown, picks made, took the top pick %, took a top or strong pick %, win rate and average wins with vs without the overlay, trophies, last used, by set; period filter | overlay_page.dart (`_UsageDashboard`), core/analysis/overlay_usage.dart | Missing | none | none | PARITY does not mention it |
| One usage summary saved per draft completed with the overlay (with the suggested deck), opens counted on the device | overlay_controller.dart (`_finish`), overlay_usage.dart | Missing | none | none | Also feeds Admin › Overlay usage |
| Overlay walkthrough (6 steps) on first visit and behind "?" | overlay_page.dart (`overlayWalkthrough`) | Missing | OverlayPage.tsx (one-line lede) | none | |
| Plan gating: opening the overlay needs the Limited Overlay plan ("Included with the Limited Overlay plan"), set picker free; "Email me overlay updates" | overlay_page.dart (`_Offer`, `_Included`, `_Subscribed`) | Fake | OverlayPage.tsx, account/ProLock.tsx, core/billing/tiers.ts | OverlayPage.test.tsx ("the overlay is free on first picks (Pro on every pick)…"); PopoutPanel.test.tsx ("free plan": 4 tests) | Different rule on purpose (free: pick 1 of each pack). Billing is fake (another audit). "Email me overlay updates" is missing |
| "It only shows information. It never clicks or picks for you." statement | overlay_page.dart | Missing | none | none | Small, but it is the compliance line for an overlay |

### H. Card data and lookups

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Bundled card list by Arena id (name, type, mana value, colours) and mana costs by name | core/cards/bundled_card_resolver.dart, assets/data | Real | services/cardService.ts (`BundledCardService`), public/data/cards.json, mana_costs.json | cardService.test.ts ("loads the bundled list and looks cards up by id and name") | Files copied from live; they need refreshing with each new set in both apps |
| Scryfall fallback by Arena id for cards the list lacks: rate limited, cached across visits, misses remembered, never throws | core/cards/scryfall_card_resolver.dart, shared_prefs_card_cache.dart | Real | services/cardService.ts | cardService.test.ts ("asks Scryfall for ids the list lacks, once per missing id", "remembers what Scryfall had no card… for", "a network error is not remembered as missing") | Live sends a `User-Agent: MTGArenaCoach/1.0` header (browsers ignore it anyway) |
| Deck colours from the mainboard's nonland cards | core/cards/card_resolver.dart (`deckColors`) | Real | core/log/toLab.ts, core/draft/landPlan.ts | investigation.gametypes.test.ts (commander counts in the deck's colours); landPlan.test.ts | |
| Card hover/tap preview with Scryfall image | core/widgets/card_name_link.dart | Real | components/CardName.tsx | CardName.test.tsx | Another audit may also cover it |
| Card ideas: swap suggestions from the legal Arena pool or the event's set (Scryfall search, 10 req/s, 7-day cache), legality check (banned / not legal), rules text per card | core/cards/card_ideas.dart | Missing | none | none | PARITY says "Not yet". Decks/analysis audits own the screens that use it |
| Rules text of the cards a Coach question names, fetched server-side from Scryfall (up to 6 cards) | functions/src/cardText.ts | Missing | services/coachService.ts (fake Coach reads type/cost only) | none | PARITY says Partial; Coach is another audit |
| Deck archetype naming on the server (signature cards, dual lands, colour names) for Admin › All players | functions/src/archetypes.ts | Not applicable | core/analysis/archetypes.ts, public/data/archetypes.json | archetypes.test.ts; archetypesFile.test.ts; archetypeService.test.ts | Live's file serves the admin rollup; the Lab names opponents client-side from MTGTop8 data instead (Lab-only feature). Admin is another audit |

### I. Demo data, platform helpers, home shell

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Demo mode: a build flag starts the app on a synthetic sample log (two decks, made-up cards) with in-memory backends | core/demo/sample_log.dart, bootstrap.dart | Real | core/fixtures.ts, core/data/*, appServices.tsx (`demoRepo`), sync/DataBanner.tsx | data.test.ts; sync.test.tsx ("switches back to demo games and to mine again"); smallTouches.test.tsx ("demo data keeps its full dashboard") | Lab's demo is much richer and is a user-facing switch, not a build flag |
| Save a file from the browser (Blob download) | core/platform/download*.dart | Real | core/download.ts | none in this area | Used by exports (another audit) |
| Device detection: desktop vs phone/tablet (incl. iPad posing as a Mac), Mac vs Windows | core/platform/platform_info.dart, device_hint_web.dart | Partial | hooks/useIsMobile, hooks/useMediaQuery, services/logSource.ts (`detectOs`) | FolderGuide.test.tsx ("knows the computer") | `PlayAGameFirst` treats "narrow screen and no folder picker" as a phone, so a narrow Firefox window on a desktop gets the phone text. iPad-as-Mac handling not checked |
| HTML splash until the first page paints | core/platform/splash*.dart, web/index.html | Not applicable | none | none | Flutter start-up concern; the Lab loads without one. Uncertain whether the Lab needs a loading state on slow connections |
| Browser tab badge: dot on the favicon and "(1)" in the title when support replied | web/tab_badge.js, core/platform/tab_badge*.dart, home/help_button.dart | Missing | draftPrompt/DraftPrompt.tsx (title marker for a draft only) | none | Depends on real support replies (another audit) |
| Floating "Need help?" button on every section (bounce, unread badge), Help panel: chat with support, your issues, email | features/home/help_button.dart | Missing | settings/SupportChat.tsx (Settings only) | SupportChat.test.tsx | Support is another audit; listed because it lives in features/home |
| Nav sections: Dashboard, Decks, Ladders, Constructed, Brawl, Limited, Coach, Overlay, Export, Settings (+ Admin for admins); phone bottom bar with "More" sheet | features/home/sections*.dart, home_shell.dart | Real | shell/nav.ts, Sidebar.tsx, BottomBar.tsx | shell.test.tsx | Lab adds Analysis, Tutorial, Brain. Shell is another audit |
| Reorder nav by long-press drag (and Alt+arrows), saved to the account; "Reset navigation order" | home_shell.dart (`_ReorderableNav`), home/nav_order.dart | Missing | none | none | Shell audit |
| Each section is a browser history entry (`?page=decks`), back/forward move between sections | home_shell.dart (`ShellNav` url) | Real | App.tsx (HashRouter), routes | shell.test.tsx | |
| Nav badges: dot on Settings when support replied; ticket count on Admin; toasts when a support message or ticket arrives | home/sections.dart, sections_admin.dart, home_shell.dart | Missing | none | none | Support/admin audits |

### 2. Missing or partial in the Lab (most user-visible first)

- **Games played while the site was closed don't arrive when it is opened.** Live syncs right after sign-in; the Lab's auto-sync starts with a 30-minute wait (`autoSync.ts` `start` → `wait`). The player must press Sync, or hide and show the tab.
- **Deck tracker during games** (cards left, draw odds, lands/spells split, per game incl. Bo3), with the "Keep the deck tracker" switch, the "Complete" step and the fade-out on Arena's home screen. Missing.
- **First-run tutorial** is a static three-step page, never shown automatically; live's six-step, per-device, do-it-here tutorial with results is not ported. `showTutorial` is stored and never read.
- **First-sync checklist** (five live steps, green/amber, a fix and a button per step) and the once-only "Sync is working" card with the first games. Missing.
- **Sync button only on the Dashboard**; live has it in every section's header.
- **A folder with no Player.log yet is not remembered** (Mac `Documents › MTGA Logs` before Arena has written there), and the matching "Folder connected, Arena hasn't written a log yet" state. Missing.
- **"Stuck" folder handling** (Chrome never answering about a remembered folder): no timeouts, so Sync can hang on "Reading Player.log". Missing.
- **No standing warning when the connected folder has lost its Player.log**, and auto-sync errors are silent (no last-error line, no "Auto-sync error").
- **Overlay for a set without bundled ratings** ranks by colours and curve only: live's card-facts estimate (rarity, removal, body for cost) is missing, and so is the on-demand/daily server build of ratings. Only FRA, HOB and TRK are bundled today.
- **Overlay pick ranking is a different, thinner model**: no curve/creature/removal needs, no synergy from pick 11, no 0–100 score breakdown.
- **Suggested deck**: one build; live gives up to three colour-pair builds with a written plan, sideboard picks and splash logic.
- **Overlay can't tell the player why nothing shows** when Detailed Logs is off, the folder has no log, or the read fails; no in-place "Reconnect log folder".
- **Choose your set + confidence score** (featured sets, any-set search, Draft/Sealed, High/Good/Fair/Early). Missing.
- **"Your overlay" usage dashboard** and the per-draft usage summary. Missing.
- **One-screen vs two-screen layout** with screen detection and the "set Arena to Windowed" tip. Lab only remembers the window size.
- **Mac setup help is thinner**: no user-name box that fills the launch option, no numbered Steam walk-through.
- **Raw log copies in the account and "Sync all logs"** (re-parse everything after a parser change, from every device). Missing; needs the backend.
- **"Synced from" panel** (Arena tag, Wizards id, device, totals). Missing; the Lab holds the player name and shows it nowhere.
- **Phone/tablet**: nothing to show, because nothing is synced to an account yet. Needs the backend.
- **Folder search** is by fixed folder names, not "any folder one level down".
- **Incremental reading**: Sync, the overlay and the draft watch re-read whole log files; live reads appended bytes only.
- **Event classification is simplified** (Alchemy/Timeless folded into Historic, Brawl variants into Brawl, no special-event or cube groups).
- **Smaller items**: Sync tooltip per device; "Allow on every visit" tip; "That doesn't look like Player.log"; Chrome banner with copy-link; "Confirm your log location" step; `?debug=sync`; overlay walkthrough; "never clicks or picks for you" line; "Email me overlay updates"; "Last synced" jump button; auto-sync off on sign-out / for blocked accounts; card ideas; set names from Scryfall; help button, tab badge, nav reorder and nav badges (other audits).

### 3. In the Lab but untested

- `BrowserLogSource` (`services/logSource.ts`): the real folder/IndexedDB/permission/peek code is not imported by any test. Everything about connecting, remembering, permission prompts, "not in that folder any more" and reading appended bytes in a real browser rests on the in-memory stand-in.
- Dropping Player.log on the page (`sync/LogDropZone.tsx`): no test.
- Sync `failed` path and an exception inside parse/import (`logSyncService.ts`): no test.
- Auto-sync's sync-on-return-to-tab: the pause is tested, the catch-up sync is not asserted (as far as I could see in `logSync.test.ts`).
- Settings › Arena log: the "Sync automatically" checkbox, "Tell me when a draft starts", "Also notify me when this tab is in the background", Disconnect, "Choose another folder", "Where is Player.log?": no test.
- Draft-start background signals: tab-title marker and desktop notification (`DraftPrompt.tsx`): no test (the banner itself is tested).
- Draft log: Pick-Two picks, the `CardPool` override of a short pick count, and event-name fallbacks: ported, no test found.
- Parser: deck refinement by exact GRE card list, the three local-player fallbacks, "<event> deck" naming for unnamed pool decks: no dedicated test.
- Overlay: looking up unknown (new-set) cards from the overlay hook.
- "Bring your history from the old app" UI (`ImportOldApp.tsx`): the importer is tested (`oldAppExport.test.ts`), the Settings control is not.
- Tutorial page: tested for step count and its link only.

### 4. PARITY.md is wrong or silent about

- **"Deck tracker during games: Not yet"** is right, but the checklist is silent on what goes with it: the Keep-tracker switch, the Complete step, following the event until Arena's home screen, Reopen.
- **"Live draft… Real"** and **"Draft pick ratings from 17lands: Done"** overstate parity: silent on live's pick-context ranking, the early estimate for unrated sets, the server's on-demand and daily ratings build, and players' pooled results. Also the row's premise is off: live's server does not read 17Lands at all (`s17` is left empty in `functions/src/draftRatings.ts`); the Lab is the one using 17Lands data.
- **"Land count and suggested build: Lab only"** is misleading: live suggests up to three 40-card decks with lands and a written plan. Only the adjustable land count and Copy for Arena are new.
- **Silent**: Choose your set and the confidence score; the "Your overlay" usage dashboard and per-draft summary; one/two-screen layout and the windowed-mode tip; overlay walkthrough; overlay notices for Detailed Logs off / no log.
- **"Auto-sync… syncs on coming back to the tab"**: true for hide/show only. Silent that nothing syncs when the site is opened, which live does.
- **"Read the log: remembered MTGA folder… Real"**: silent on the stuck-folder handling, remembering a folder with no log yet, the gone-log warning, and that the real browser class has no tests.
- **"Detailed Logs off / no log / empty log explained: Real"**: "no log" is only explained after a manual Sync; live's standing chip and the "Arena hasn't written a log here yet" state are absent.
- **"First-games guide for new players: Real"**: silent that live's first-sync checklist and success card are not ported.
- **Tutorial**: PARITY has no row for the first-run tutorial at all (only a mention inside the first-games row).
- **Silent**: Sync button on every page; sync progress detail; the result toast with the Arena tag; the "Synced from" panel; raw log storage and "Sync all logs"; the published stats summary; phone "Refresh from cloud"; Mac user-name box and Steam walk-through; `?debug=sync`; Chrome banner; "Confirm your log location".
- **"Player.log parser… Real"**: silent that event classification is a simplified port and that syncs re-parse whole files.
- **"Scryfall fallback… Real"** and **"Bundled card list… Real"**: fair. Silent on set names from Scryfall (`set_catalog.dart`).

### 5. Lab-only features (brief)

- Match-end watch: syncs within seconds of a match ending; notice with the result and "Open match".
- Detailed Logs status read from Arena's own header line, shown in Settings and the connect panel, with a dashboard warning.
- Decks deleted in Arena disappear (delete request or login list), games kept.
- Turn-by-turn replays stored in IndexedDB; play flags.
- Draft-start prompt on any page, tab-title marker, optional desktop notification.
- Overlay usable as a page without the pop-up; pop-up remembers its size and follows the theme; Live/Paused dot.
- Letter grades from 17Lands, two lists (Best overall / Best in your colours), set aside / count a pick, late picks uncounted by default, pick announcements for screen readers.
- Adjustable land count (12–20) driving curve, build and basics; Copy for Arena.
- Free tier on pick 1 of each pack.
- Demo/My games switch; richer demo data.
- Import of the old app's export (.zip/CSV/JSON).
- Drag overlay "Drop Player.log to sync"; .txt logs accepted.
- "New version ready: Reload" banner; "Mobile" tag explaining what a phone can't do.
- Opponent archetype names from bundled MTGTop8 data.

---

# Part 2: decks-stats-analysis

## Audit 2: decks, stats screens, analysis, export, themes (live app vs Lab)

Read-only audit, 2026-12-02. Live = `/home/user/mtgArenaCoach` (paths below are under `app/lib/` unless they start with `functions/`). Lab = `/home/user/arenacoachlab` (paths under `src/`).

How to read the table:
- **Lab status**: Real / Fake / Partial / Missing / Not applicable, as briefed.
- **Fake** here mostly means "exists only on the demo fixtures": the player's own synced data never fills it (see the Limited runs and Brawl commanders rows).
- **Test evidence**: a test file name means a test asserts that behaviour; "render only" means a test only checks the page or heading appears; "none" means no test touches it.
- I did not run either app or the test suites; everything is from reading code. Where I could not confirm, the Note says so.

Three structural facts that colour many rows:
1. **The live app has no Analysis section any more.** `features/home/home_shell.dart:122` sends the retired `analysis` page id to the Dashboard; its ~29 analysis cards now live on the Dashboard, the format sections and each deck page, and old links open an `AnalysisDetailPage` over the current page (`features/analysis/analysis_routes.dart`). The Lab keeps a separate Analysis page with 6 tabs. So "analysis tabs" parity is card-by-card, not tab-by-tab.
2. **In the Lab, Limited runs and Brawl commanders exist only in demo data.** `PlayerDeckRepository` (`core/services/deckRepository.ts:163`) is built with decks, matches and ranks only; `listRuns()` and `listCommanders()` return `[]` for the player's own data, and nothing in `core/log/toLab.ts` builds either. The Limited run list, run page, commander list and commander page are therefore empty for a real player.
3. **The Lab dashboard has no filters at all** (no period, no Bo1/Bo3, no format); the live dashboards are filter-driven end to end.

### 1. Behaviour table

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| **Dashboard: structure** | | | | | |
| Dashboard page with hero, Overview, Next steps, Activity (lazy list) | features/dashboard/dashboard_page.dart, dashboard_sections.dart | Partial | features/dashboard/Dashboard.tsx | Dashboard.test.tsx, Dashboard.full.test.tsx | Lab has a different set of panels (tiles, KPIs, By format, Next steps, Deck health, 2 charts, Rank history, Your games, Your decks). No Activity list, no hero with name/avatar/rank. |
| Hero "about you" header: avatar, Arena name with #tag, rank chips, "Sync to show your Arena name" | features/dashboard/dashboard_profile_header.dart, features/common/profile_header.dart | Missing | – | none | Lab header is just "Dashboard · All formats · months". Avatar picker and rank-details dialog (rank_chip.dart) also absent from the dashboard. |
| Hero KPIs: Game win rate (with bar, 50% mark, "vs last month" delta in points), Match win rate with match count, Streak; counting-up numbers | features/common/profile_header.dart, dashboard_profile_header.dart (`monthDelta`, needs min games in both months) | Partial | features/dashboard/StatTiles.tsx, KpiGrid.tsx | StatTiles.test.tsx (draws only), Dashboard.test.tsx (record, colors) | Lab shows Matches, Record, Win rate (match), Streak. No game win rate on the dashboard, no month-over-month delta. |
| Hero: Bo1 and Bo3 shown apart ("Bo1 15–9 · 63%", "Bo3 12–10 matches · 55%"), never merged | dashboard_profile_header.dart `bestOfLines`, format_dashboard.dart `RecordBars` | Partial | features/formatProfile/FormatProfile.tsx (Results: Bo1/Bo3 rows, format pages only) | FormatProfile.test.tsx (render only for these rows) | Not on the Lab dashboard; on format pages only. |
| Hero: ladder stats tile (ladders joined, won, top 3, best finish, ladder match record), opens Ladders; hidden if never in a ladder | features/dashboard/ladder_tile.dart | Missing | – | none | Lab dashboard has no ladder numbers. (Ladders themselves are another audit area.) |
| Dashboard Ladders card in "Matches, ladders & rank": your ladders in the period with place and record | ladder_tile.dart `LadderCard` | Missing | – | none | |
| Ready to play button centred in the dashboard header | features/dashboard/ready_to_play_button.dart | Not applicable | features/social (other area) | – | Belongs to the social audit; noted because it sits in the dashboard folder. |
| Sync button, sync pill, countdown, sync help "?", sync toast, synced-from panel, no-log warning chip, sync problem notes | features/dashboard/sync_*.dart, synced_from_panel.dart, no_log_warning.dart | Not applicable | features/dashboard/SyncButton.tsx, features/sync/* | Dashboard.test.tsx (Sync runs, busy state) | Sync is another audit area. Lab SyncButton with 3-phase label is Real and tested. |
| Sync errors listed under the header (first 3) | dashboard_page.dart `SyncNotices` | Real | features/sync/ConnectLog.tsx `SyncProblemNote` | features/sync/sync.test.tsx (not re-read in this audit) | Other area; listed for completeness. |
| Empty dashboard: "Play a game to see your stats" with what is connected and "Watching for new games…" | features/dashboard/first_games.dart | Real | features/sync/FirstGames.tsx, Dashboard.tsx | features/sync/smallTouches.test.tsx (not re-read) | PARITY claims Real; code path present in Dashboard.tsx (`firstGames`). |
| Loading skeleton with gold sheen at final sizes; "couldn't load your games" with Retry | features/common/skeleton.dart, load_error.dart | Not applicable | – | – | Lab data is local and synchronous; no network load state. A real Firestore backend will need both. |
| **Dashboard: Overview cards** | | | | | |
| Game win rate trend card: game-by-game line (window of last N games, starts at 5th game), or one point per day; 50% line; tooltips; caption "All N games since …" | format_dashboard.dart `DashTopRow`; core/analysis/dashboard_digest.dart `gameTrend`, `dailyWinRates` | Partial | Dashboard.tsx ("Win rate over your last 20 games", `core/analysis/trends.ts rolling`) | analysis.test.ts ("covers September to November" touches monthly only); charts.test.tsx (chart component) | Lab: fixed 20-game rolling window, empty under 20 games (live starts at game 5 and widens). No daily mode, no period. `rolling()` itself has no direct test. |
| Record card: Bo1 games and Bo3 matches as separate win/loss bars, delta vs previous period ("▲ 3 pts vs last month") | format_dashboard.dart `RecordBars`, `_RecordBar` | Partial | StatTiles.tsx (Record), KpiGrid.tsx | Dashboard.test.tsx, StatTiles.test.tsx | Lab: one match record; no Bo1/Bo3 bars, no delta. |
| Time played card: total time, average game, "N without a length", games-per-day bars | format_dashboard.dart `_GamesPerDay`; core/analysis/play_time.dart (cap on game length) | Partial | KpiGrid.tsx ("Average game": min and turns) | Dashboard.full.test.tsx (label present only) | Lab has average minutes only; no total time played, no per-day bars, no cap on absurd lengths (checked: `summary.ts avgMinutes` averages every `minutes`). |
| Recent deck changes card (format sections): decks whose 75 changed in the period, net cards in/out, "See all N" dialog, each row opens the deck's Changes card | features/dashboard/recent_deck_changes.dart; core/analysis/deck_versions.dart | Missing | – | none | Lab shows changes only on the deck's own page. |
| "By format" row: tile per format section with games, W–L, win rate in the period, opening that section with the same period | dashboard_sections.dart `_ByFormat` | Partial | features/dashboard/FormatStrip.tsx | Dashboard.full.test.tsx (links for Pioneer and Limited) | Lab lists per format (Standard, Historic, Pioneer, Limited, Brawl) with rate, record and colour band; no period carried (there is none). |
| Stat tile: TOTAL MATCHES | format_dashboard.dart `DashStatGrid` | Real | KpiGrid.tsx | Dashboard.full.test.tsx | |
| Stat tile: overall MATCH WIN RATE | DashStatGrid | Real | KpiGrid.tsx | Dashboard.full.test.tsx (label), stats.test.ts (calc) | |
| Stat tile: BEST DECK / BEST RUN / BEST COMMANDER (needs 5+ games/matches; set-name hover on best run) | DashStatGrid, `_SetNameTip` | Partial | KpiGrid.tsx (Best deck, needs 10 matches) | Dashboard.full.test.tsx (label only) | Threshold differs (10 vs 5). No best run or best commander anywhere in the Lab. |
| Stat tile: STREAK (match streak, +3 / −2) | DashStatGrid; dashboard_digest.dart streak (per match) | Partial | KpiGrid.tsx; core/analysis/summary.ts | analysis.test.ts (draw ends a streak) | Lab streak counts **games**, live counts **matches** (a Bo3 lost 1–2 then won is different). Unconfirmed which the owner wants; flagging the difference. |
| Stat tile: LAST 10 as W/L squares with tooltips | DashStatGrid `_Form` | Real | KpiGrid.tsx | FormatProfile.test.tsx ("dashboard Last 10 counts the draw apart") | Lab is last 10 games; live "last 10 games, oldest first". |
| Stat tile: GAME LENGTH (wins by turn X, losses by Y) | DashStatGrid; insights_grid.dart | Partial | KpiGrid.tsx (avg turns) | none for the value | No win-turn vs loss-turn split in the Lab. |
| Stat tile: MULLIGANS | DashStatGrid | Partial | FormatProfile.tsx (format pages), analysis/tabs/Hands.tsx | FormatProfile.test.tsx | Not on the Lab dashboard (moved to format pages on purpose per test name). |
| Stat tile: SCREW / FLOOD | DashStatGrid; core/analysis/metrics.dart mana | Partial | FormatProfile.tsx mana bar; Hands.tsx | FormatProfile.test.tsx, analysis.test.ts (hands) | Not on the Lab dashboard. Definitions differ: Lab screw = missed 2+ of first 4 land drops, flood = lands ≥ 85% of turns after turn 6 (`core/log/toLab.ts:214`); live uses its tracker port (metrics.dart). Not compared number-for-number. |
| Stat tile: WIN % PLAY / DRAW | DashStatGrid | Partial | FormatProfile.tsx; Overview.tsx summary | analysis.test.ts | Not on the Lab dashboard. |
| Stat tile: MOST FACED (archetype / colors / commander) with record | DashStatGrid | Real | features/dashboard/YourGames.tsx (Matchups tile) | none for the value (Dashboard.full.test.tsx checks the link) | |
| Red tile ring + one-line "Fix:" note when a Next step matches a bad tile | features/dashboard/biggest_lever.dart `fixFor`, `FixNote` | Missing | – | none | |
| Flame/glow on extremely good, trending-up or extremely poor tiles (never on small samples) | core/analysis/metric_glow.dart, features/common/highlight_glow.dart | Missing | – | none | Lab uses plain up/down colour on rates. |
| Every card/tile opens the games behind it with the page's filters (drill-down) | format_scope_view.dart `openScopedAnalysis`, `ScopeCarry` | Partial | YourGames.tsx, DeckGrid.tsx, FormatStrip.tsx | Dashboard.full.test.tsx (hrefs) | Lab KPI tiles are not links; only Your games, format strip and deck cards link. No filter carried. |
| Limited tiles on the dashboard: RUNS (finished · in progress), AVG WINS per finished run, TROPHY RATE | dashboard_sections.dart `_LimitedTiles` | Fake | features/limited/LimitedPage.tsx | formats.test.tsx (count of runs, "in progress") | Lab shows Finished runs, Average wins, 7-win runs, Gems, but only from demo runs (fact 2). No trophy rate as a percentage. |
| **Dashboard: filters** | | | | | |
| Period filter: All time, This month, Current season, Previous season, Last 30 days, Last 90 days, Custom range… (date picker) | features/dashboard/dashboard_filter_bar.dart; core/analysis/dashboard_digest.dart `periodMenu`, `periodRange` | Partial | features/analysis/FilterBar.tsx (All time, 90, 30, 7 days) — Analysis page only | AnalysisPage.test.tsx, analysis.test.ts (7 days) | No period on Lab dashboard, deck page or format pages. Lab lacks This month, Current/Previous season and Custom range; adds Last 7 days. |
| Match type filter All / Bo1 / Bo3 on every dashboard (Brawl has none) | dashboard_filter_bar.dart (`dashBestOf`) | Partial | FilterBar.tsx | AnalysisPage.test.tsx ("filters update the count") | Analysis page only. |
| Queue filter: Ranked / play queues / events | dashboard_filter_bar.dart (`dashQueue`) | Missing | – | none | |
| Main dashboard "Formats" filter (Constructed / Limited / Brawl only) | dashboard_filter_bar.dart (`dashFormats`) | Missing | – | none | Lab Analysis has a Format select; the dashboard has nothing. |
| Deck filter as searchable picker with games per deck in the period; "No decks played in this period." / "No deck matches …" | dashboard_filter_bar.dart `_DeckPicker` | Partial | FilterBar.tsx (plain select of every deck); features/decks/AllDecks.tsx (search, deck page only) | AnalysisPage.test.tsx; DeckPage.test.tsx (All decks search, no match, Escape) | Lab select lists all decks with no counts and includes decks with no games in the filter. |
| Menus offer only choices that have games in the period, with counts | core/analysis/filter_options.dart | Missing | – | none | |
| Deck reset note when another filter excludes the picked deck ("X isn't in Standard: showing all decks") | dashboard_filter_bar.dart `_cascade` | Partial | features/analysis/useFilter.ts (a deck that no longer exists falls back to all) | AnalysisPage.test.tsx ("saved deck that no longer exists…") | Lab: picking a deck plus a format it isn't in gives the "No games match" empty state, no reset or note. |
| "Clear filters" button and active-filter chips each with remove | dashboard_filter_bar.dart | Partial | FilterBar.tsx ("Reset filters") | AnalysisPage.test.tsx (Reset) | No per-filter chips. |
| Filters kept in the URL per section (`c_`, `l_`, `b_`, `d_` prefixes) so back/forward and links restore them; legacy `?tab=` links redirected | core/services/dashboard_filter.dart, dashboard_page.dart `_redirectLegacyLink` | Partial | useFilter.ts (`?bo=&period=&deck=&format=`, session memory) | AnalysisPage.test.tsx (8 tests in "filters last for the session"), analysis.test.ts (query round trip) | Analysis only. Old live links (`?page=`, `?tab=`, `c_period=`…) are not understood by the Lab; matters at the domain swap. |
| Limited filters: Type (Set Drafts, Power Cube, Special Drafts), Event type (Premier, Quick, Traditional, Pick Two, Sealed, Cube, specials), Set, Colors | dashboard_filter_bar.dart, features/limited/limited_page.dart | Missing | – | none | |
| Brawl filters: Variant (Competitive Brawl, Brawl, Standard Brawl), Commander | dashboard_filter_bar.dart, features/brawl/brawl_page.dart | Missing | – | none | |
| **Next steps and advice** | | | | | |
| Dashboard Next steps: play patterns (mulligans, play/draw, game length, screw/flood, stuck cards, tough matchups, Bo1 vs Bo3, sideboarding, loss streaks/tilt, time of day, early concessions), format-aware focus | features/dashboard/play_next_steps.dart; core/analysis/play_patterns.dart | Partial | features/dashboard/NextSteps.tsx; core/analysis/advice.ts | analysis.test.ts ("gives one to three next steps with words"), Dashboard.full.test.tsx, Dashboard.test.tsx (numbered) | Lab has 4 rules (worst matchup <45% over 8+ games, play/draw gap >12 pts, screw >7%, best matchup ≥60%) plus "Nothing urgent". No tilt, time of day, concessions, game length, Bo1 vs Bo3, stuck cards, or per-format focus. Each rule's threshold is untested. |
| Each step: evidence line, Fix/Watch chip, opens its detail; "Based on: Standard · Last 30 days · Bo1" | play_next_steps.dart `_StepRow`, `BasedOnLine` | Partial | NextSteps.tsx | Dashboard.test.tsx | Lab steps have Fix/Watch/Keep and a body; not clickable, no "Based on". |
| Minimum games gate: "Play N more games in this filter for advice." | play_next_steps.dart `playMoreLabel` | Partial | advice.ts ("Play a few games first" only at zero games) | none | Lab gives advice from any non-zero sample. |
| Small-sample note: "Based on N games: play more for reliable suggestions" | features/common/sample_note.dart | Missing | – | none | |
| Advice cadence: advice only changes after 3 new matches; "N new games since the last update · next update after M more syncs" | core/analysis/advice_cadence.dart | Missing | – | none | Lab advice recomputes on every render. |
| "Your biggest lever" panel: top step ranked by expected win-rate gain × confidence, "Show me how" executive summary, "See the full detail" | features/dashboard/biggest_lever.dart; core/analysis/lever_rank.dart | Missing | – | none | |
| Simulations behind the ranking: exact hypergeometric land odds and 10,000 goldfish hands for the most-played deck; "Based on: your 48 games · 10,000 simulated hands" | features/dashboard/lever_sims.dart; core/analysis/deck_odds.dart | Missing | – | none | |
| "Deck-specific changes are on each deck's page" pointer | play_next_steps.dart | Missing | – | none | Minor. |
| **Dashboard: Activity** | | | | | |
| Activity list: every game newest first with date/time, deck vs opponent deck type (and colors), format chip ("Draft – DSK · Bo3"), play/draw, turns, length, Bo3 game number and match score; each opens the match | features/dashboard/games_activity.dart | Partial | features/analysis/tabs/Games.tsx (Analysis › Games) | AnalysisPage.test.tsx (row links, keyboard, Draw style) | Not on the Lab dashboard. Lab table: Date, Deck, Opponent, Match, Result, Turns, Length. No format/event chip, no play/draw, no match score. Opponent column shows "—" when there is no archetype (see section 6). |
| Activity paging: 10 first, then 25 / 50 / all, "Show more games" / "Show less" | games_activity.dart | Partial | Games.tsx (50, then "Show all N") | none | |
| Newly synced games slide in at the top of lists | features/common/fade_in.dart `ArriveIn` | Missing | – | none | Cosmetic. |
| Recent games card on format sections: latest matches (once per match), each opens it; "No matches in this period yet." | features/dashboard/scope_cards.dart | Partial | features/decks/RecentMatches.tsx (deck page, run page, commander page) | DeckSubtabs.test.tsx (opens match) | Lab Constructed/Limited/Brawl overview pages have no recent-games list. Lab lists games, not matches. |
| **Dashboard: detail cards** | | | | | |
| Deck health: pick a deck (opens on most played in last 30 days), "Doing very well" / "Watch out for" items with impact × confidence, badge, takeaway sentence, good-vs-watch meter, daily win-rate spark, section tinted with the deck's colors, items open their detail | features/dashboard/month_and_health.dart; core/analysis/dashboard_digest.dart `deckHealth` | Partial | features/dashboard/DeckHealth.tsx; core/analysis/advice.ts `deckHealth` | Dashboard.full.test.tsx (render only: heading and picker exist) | Lab: top 4 decks by games (all time), up to ~5 one-line items from 5 rules. No takeaway, meter, spark, tint or links. The rules have no unit test. |
| "Your games" insight tiles: Recent form, Matchups (best and worst), Mana health, Mulligans, Trouble card (their card), Best card, Play/draw, Game length, Season tone dots, Sideboarding swing, Monthly game win rate; each opens its section | features/dashboard/insights_grid.dart | Partial | features/dashboard/YourGames.tsx (5 tiles: Matchups, Mana & hands, Cards, Games, Sideboard) | Dashboard.full.test.tsx (hrefs only) | Tile values untested. Lab "Cards" tile is your best card when drawn; live's Trouble card is an **opponent's** card. |
| Monthly win rate: latest month as a grid of per-game squares, earlier months as chips that open in place; bar chart with tooltips "Oct 2026 · 34 games · 18–16 · 52.9%" | features/common/monthly_grid.dart; features/analysis/monthly_chart.dart | Partial | Dashboard.tsx and analysis/tabs/Overview.tsx (`Bars`, `trends.ts monthly`) | charts.test.tsx (Bars tooltip), analysis.test.ts (months covered) | Lab has bars with tooltip and 50% reference. No per-game squares, no month drill-down. Lab months are UTC `playedAt.slice(0,7)`; live also UTC. |
| Most played: decks (or commanders) and cards with games, times cast, win rate when cast and when drawn | features/common/most_played.dart | Missing | – | none | Lab has no "times cast" data at all in `MatchResult`. |
| Chart interaction everywhere: hover/tap/arrow-key tooltip per item, click to drill, screen-reader node per item | features/common/chart_interaction.dart | Partial | components/charts/Lines.tsx, Bars.tsx | charts.test.tsx | Lab: tooltip on Bars hover, hidden data table for screen readers; no drill-down, keyboard stepping not seen. |
| Rank chips on the hero and "Your rank" dialog (ladder, step, season record, "Updated from your Arena log each time you sync") | features/dashboard/rank_chip.dart | Partial | features/ranks/RankStrip.tsx (Constructed and Limited pages) | sections.test.tsx, ranks.test.ts | Present on format pages, not the dashboard header. |
| **Decks section** | | | | | |
| Decks page default "Overview": every constructed deck combined, with its own dashboard (period, Bo1/Bo3, deck filters; `d_deck`, `d_period`, `d_bo` in the URL) | features/decks/decks_page.dart, `_DecksFilterBar` | Missing | features/decks/DeckPage.tsx | none | Lab `/app/decks` always opens one deck (first deck, `routes.test.tsx`). No combined view, no period or Bo filter on deck stats. |
| "Your decks": a card per deck in its colors with record and win rate, selected one outlined | decks_page.dart `_YourDecks`, `_DeckPill` | Real | features/decks/DeckTabs.tsx, FormatChips.tsx, AllDecks.tsx; dashboard/DeckGrid.tsx | DeckPage.test.tsx (15 tests), deckPicker.test.ts, Dashboard.test.tsx | Lab uses tabs + format chips + search; record per deck is on the dashboard grid, not the tab. |
| Add deck ("+": new tab, opens configure sheet) | features/decks/add_deck_flow.dart | Missing | – | DeckSheets.test.tsx asserts it is absent | Removed on purpose (PARITY, owner decision 2026-12-01). |
| Configure deck sheet: tab name (validated), pick/rescan the Arena deck, "Link later", Player.log path with Browse / Use default / Test path, tab colors with "Auto from cards", Save | features/decks/configure_deck_sheet.dart | Missing | – | DeckSheets.test.tsx (absence) | Removed on purpose. Rename therefore impossible in the Lab (name follows Arena). |
| Delete deck tab with confirm ("…its stored match history will be removed") | configure_deck_sheet.dart `_delete` | Missing | – | DeckSheets.test.tsx (absence); routes.test.tsx (deck deleted in Arena disappears) | Removed on purpose; Lab removes a deck only when Arena deleted it. |
| Reorder decks: Move left / Move right (long-press or right-click menu) | decks_page.dart `_deckMenu` | Missing | – | none | PARITY does not mention reordering. Lab order is fixed. |
| Untracked decks: Arena decks you played that no tab tracks, one click to track, "+N more" | features/decks/untracked_decks.dart | Not applicable | – | – | Lab tracks every Arena deck automatically, so there is nothing untracked. |
| Limited and Brawl-only decks kept out of Decks | features/dashboard/deck_grid.dart `isLimitedTab`, `isConstructedTab` | Partial | DeckPage.tsx (`pickable` drops Brawl; Limited stays as a format chip) | deckPicker.test.ts | Lab shows Limited decks in Decks (a "Limited" chip); live hides them there. |
| Arena's own decks (precons, Color Challenge) kept out | core/analysis (deck_label, limited_stats) | Real | core/stats.ts `visibleDecks` (hidden flag) | not verified in this audit (log-parser area) | PARITY claims Real; I only confirmed the `hidden` filter is applied in Dashboard and DeckPage. |
| Empty state: "No deck tabs yet / Add a tab…" | deck_grid.dart `EmptyDecks`, decks_page.dart | Real | features/decks/NoDecks.tsx | routes.test.tsx | Text differs by design (decks come from Arena). |
| **Deck page** | | | | | |
| Deck header in the deck's color gradient: name, "Arena deck: …", match count, "Last played 3d ago" | features/decks/deck_tab_body.dart `DeckStatsCard` | Partial | DeckPage.tsx header | DeckPage.test.tsx | No "last played" shown (computed in `deckSummary`, unused). |
| Deck stats: Record, Match win rate, Matches, Last played, win-rate bar; each opens the deck's overview | deck_tab_body.dart `_HeaderStat` | Partial | DeckPage.tsx (Win rate ring, Record, Average game) | DeckPage.test.tsx ("shows the record and win rate") | No matches count, last played; adds average turns. |
| Whole deck page themed in the deck's colors (main color of a two-color deck from its cards) | features/decks/deck_main_color.dart; core/theme/mana_theme.dart | Real | core/mana.ts `deckAccent`, `deckWash` | mana.test.ts | Main-colour-by-card-share rule not ported (Lab uses gradient of both); cosmetic. |
| Jump bar chips to each card on the page | deck_tab_body.dart `_jump` | Not applicable | DeckPage.tsx sub-tabs | DeckSubtabs.test.tsx | Lab uses 4 sub-tabs (Overview, Suggestions, Sideboard plans, Deck list) instead of one long page. |
| Export deck: Arena import format, Copy for Arena, Download .txt, preview | features/decks/export_deck_sheet.dart | Real | features/decks/DeckSheets.tsx `ExportDeckSheet`; core/deckText.ts | DeckSheets.test.tsx ("exports in Arena format"), deckText.test.ts | |
| "Deck changes to try": tips — Keep X, Consider cutting X, Back up X (key card underperforming), X gets stuck in hand, Add/Cut a land (with format land norms), Mana base looks right, Limited creature count and curve, Use the free mulligan (Brawl), Keep more 7s, Work on [worst matchup] with sideboard verdict, Removal trading well / Save removal, play/draw gap | features/decks/deck_suggestions.dart `deckTips` | Partial | features/decks/DeckViews.tsx `Suggestions` | DeckSubtabs.test.tsx (render only) | Lab: the 4 dashboard rules for this deck + trouble card <45% + best card ≥60% + deck-health watch items. No land-count norms, stuck cards, removal trades, mulligan advice, Limited/Brawl awareness. No unit test of the rules. |
| Minimum games gate for suggestions ("Play N more games with this deck…") | deck_suggestions.dart `DeckSuggestions.minGames` | Partial | DeckViews.tsx ("Nothing to change yet") | none | Lab only says so when no rule fires. |
| Suggestions rebuilt every 3 games with a 3-dot progress note | deck_suggestions.dart `DeckCadenceNote` | Missing | – | none | |
| Deck plan line and key cards ("KEY CARDS · NEVER SUGGESTED AS CUTS"): commander, combo pieces, tribal/theme engines, finishers, playsets | deck_suggestions.dart `_DeckPlan`; core/analysis/deck_strategy.dart | Missing | core/analysis/deckRole.ts (aggro/midrange/control only, not shown on the deck page that I could find) | deckRole.test.ts | |
| "Keep this card" / un-keep: user marks a card so it is never suggested as a cut (saved on the deck) | deck_suggestions.dart `_setKeep` | Missing | – | none | |
| Legality flag: "Not legal in Pioneer: X, Y (banned or rotated)" from Scryfall | deck_suggestions.dart `_LegalityFlag`, `notLegalCards` | Missing | – | none | |
| Card ideas ("Ideas to test"): Scryfall searches inside the format's legal pool / the Limited set, in the deck's colors, same type/role/cost, with "Why test it" | deck_suggestions.dart `_CardIdeasList`, `cardIdeas` | Missing | – | none | PARITY says "Not yet" (correct). |
| Suggested list tab: current list vs suggested list with red Cut / green Add rows and reasons | deck_tab_body.dart `DeckListCard`, `_SwapList` | Missing | – | none | |
| Swap actions: "Try another card", "Keep X" (deny), "Use this" alternative, "Show dismissed (N)" with Restore; dismissed swaps saved on the deck | deck_tab_body.dart `_SwapCard`, `_SwapDetails` | Missing | – | none | |
| Swap rundown: "Why, matchups and other options" (card vs each archetype, curve, timing, play/draw, openers, role count) | deck_suggestions.dart `SwapInsight` | Missing | – | none | |
| Deck list grouped by type with counts | deck_tab_body.dart `_DeckListBody` (Creatures, Instants & Sorceries, Other spells, Lands) | Real | features/decks/DeckList.tsx (Commander, Creatures, Instants, Sorceries, Enchantments, Artifacts, Planeswalkers, Battles, Other, Lands) | DeckList.test.tsx | Lab grouping is finer. |
| Deck list summary line: "60 cards · 24 lands · avg MV 2.4 · colors" | deck_tab_body.dart | Partial | DeckViews.tsx `FullList` ("N spells and creatures, N lands") | DeckSubtabs.test.tsx (render only) | No average mana value. |
| Mana cost pips per row (generic, hybrid, Phyrexian, X) | core/widgets/mana_cost_pips.dart | Real | DeckList.tsx `ManaCost`; core/cards/manaCost.ts | DeckList.test.tsx, manaCost.test.ts | |
| Per-card win rate when drawn on each deck-list row ("You win 61% of the 18 games you draw it") | deck_tab_body.dart `_Group`; deck_suggestions.dart rates | Missing | – | none | Lab has the data (`drawn`) but shows it only in Analysis › Cards. |
| Per-card flame on the deck list (clearly better / clearly worse when drawn, or a suggested cut) | deck_suggestions.dart `loadCardGlows` | Missing | – | none | |
| Rows tinted in the card's colors | deck_tab_body.dart `_tint` | Missing | – | none | Cosmetic. |
| Deck side panel: mana curve bars (0 to 6+) with tooltips, colors as share of colored cards | deck_tab_body.dart `_DeckSidePanel`, `_Curve` | Missing | – | none | No mana curve anywhere in the Lab. |
| Sideboard shown with the list (collapsible) | deck_tab_body.dart | Real | DeckList.tsx | DeckList.test.tsx | |
| Card name hover/tap preview with Scryfall image, flip, "Open on Scryfall" | core/widgets/card_name_link.dart | Real | components/CardName.tsx | CardName.test.tsx | |
| Changes card: each saved version of the 75 (only game 1 lists; main+side together; by card name; commander swaps), cards in/out, **win rate before → after** per change, "Not enough games yet to compare (N before, M after; K each needed)", "Version 1 · first played" | features/decks/deck_changes.dart; core/analysis/deck_versions.dart | Partial | DeckSheets.tsx `DeckChanges` | DeckSheets.test.tsx ("a Sync takes the deck as Arena has it now… with the change recorded") | Lab records a diff per Sync (not per match), shows the latest 5 as +/− cards. No before/after win rate, no version numbers, no history from games already played. |
| Recent matches on the deck page: last 5, "Show more games" (15, then 50 more), "Show less"; opponent name, play/draw | deck_tab_body.dart `_RecentMatches` | Partial | DeckPage.tsx (`recent(matches, 8)`), RecentMatches.tsx | DeckSubtabs.test.tsx | Fixed 8 games, no "more". |
| Deck Next steps and Most played cards | deck_tab_body.dart; features/common/next_steps.dart, most_played.dart | Partial | DeckViews.tsx Suggestions | render only | Most played missing. |
| Deck analysis groups on the page: Sideboard, Matchups, Card performance, Synergy and answers, Deck shape | deck_tab_body.dart `_DeckAnalysis` | Partial | DeckPage.tsx link "Analysis for this deck" | DeckPage.test.tsx (link opens Analysis filtered) | Lab sends you to Analysis with the deck filter; see the analysis rows for which cards exist. There is **no deck Matchups view on the Lab deck page**. |
| Sideboard plans by matchup on the deck page: BRING IN / TAKE OUT chips, record in post-board games, confidence (low/…) chip | deck_suggestions.dart `_SideboardPlanCard`, `sideboardPlansByMatchup` | Partial | DeckViews.tsx `SideboardPlans`; core/analysis/sideboard.ts | DeckSubtabs.test.tsx (render only) | Lab: most common swap per opponent with games and win rate. No confidence. Opponent shows "—" for any game without `opponentArchetype` (section 6). `sideboardPlans` has no unit test. |
| "Ask the coach about this deck" | (coach area) | Real | DeckPage.tsx | DeckPage.test.tsx | Coach itself is Fake (other area). |
| Deck notes / archive | – | Not applicable | – | – | The brief lists these; the live app has neither (searched `features/decks` and `core/models/deck_config.dart`). |
| **Match and game detail** | | | | | |
| Match view page opened from any game row, at a given game | features/decks/match_view_page.dart | Real | features/match/MatchPage.tsx (`?game=`) | MatchPage.test.tsx | |
| Match summary chips: Bo1/Bo3, minutes (≤240), on the play/draw, date, deck | match_view_page.dart `_Header` | Partial | MatchPage.tsx chips (Bo, date, deck, "They showed" colors) | MatchPage.test.tsx | No minutes or play/draw chip (play/draw is in the game line). |
| "What decided it" recap | match_view_page.dart; core/analysis/match_report.dart | Missing | – | none | Lab has per-game lines only. |
| "What you could do better" | match_view_page.dart | Partial | MatchPage.tsx; core/analysis/matchReport.ts `couldDoBetter` (3 rules) | none (matchReport.test.ts does not cover `couldDoBetter`) | |
| Both players' sides (what each did, what went wrong, advice) | features/common/player_notes_view.dart; core/analysis/match_report.dart | Missing | – | none | Used for ladder matches in live; uncertain how often it shows for ordinary matches. |
| Games row: result per game, click to switch game; sideboarding between games with verdict ("Not working" etc.) | match_view_page.dart `_MatchLevel` | Partial | MatchPage.tsx game tabs + "Sideboarding:" line | MatchPage.test.tsx | No verdict on the swap. |
| Game path badge ("Won through early pressure", "Lost to a late-game engine") | match_view_page.dart; core/analysis/match_view.dart | Missing | – | none | |
| Charts by turn: Life, Board (power and creatures), Hand and library, with shaded key-moment bands; tap picks a turn and highlights it in the turn log | match_view_page.dart `_TurnChart` | Partial | MatchPage.tsx (Life, Board, Cards in hand via `Lines`) | MatchPage.test.tsx ("three charts and a turn-by-turn list") | No library line, no tap-to-jump. Bands only for big damage swings. |
| Key moment chips ("T4 …") that jump to the turn | match_view_page.dart | Partial | MatchPage.tsx "Key moments" list; matchReport.ts `moments` | matchReport.test.ts (ending text) | List, not jump chips. |
| Synergy and answers callouts for the game | match_view_page.dart | Missing | – | none | |
| Possible improvements per game, with "Keeps happening" badge (seen across the deck's last 20 games) and turn chip | match_view_page.dart; match_view.dart `GameTip` | Partial | core/analysis/playFlags.ts (missed land drops, unspent sorcery-speed spells, risky keeps) | playFlags.test.ts | Where flags are shown was not traced in this audit (ReplayView deliberately shows none; `ReplayView.test.tsx` asserts that). No "keeps happening". |
| Card ideas for a "Keeps happening" tip (Scryfall, 1–3 cards) | match_view_page.dart `_TipIdeas` | Missing | – | none | |
| Turn-by-turn log: who cast what, land, responses, life, board power and creatures, damage | match_view_page.dart `_TurnLine` | Real | features/match/ReplayView.tsx (play by play) and MatchPage.tsx fallback list | ReplayView.test.tsx, MatchPage.test.tsx | Lab's replay is richer (combat, removals). Free plan: only the newest 10 games' replays (tested). |
| "This match's turn-by-turn games are not stored yet" empty state; load error with Retry | match_view_page.dart | Real | MatchPage.tsx `no-replay` | ReplayView.test.tsx ("your own game without detail says why") | |
| Draw / opponent-left handling in the title | – (live shows Won/Lost) | Real | MatchPage.tsx | MatchPage.test.tsx (3 tests) | Lab is better here. |
| **Analysis cards (live: folded into Dashboard, format and deck pages; opened as detail pages)** | | | | | |
| Old Analysis links routed to where the card lives now, target card scrolled to and flashed | features/analysis/analysis_routes.dart | Not applicable | features/analysis/AnalysisPage.tsx | AnalysisPage.test.tsx | Lab keeps a real Analysis page with tabs. |
| Detail page header: "Standard · Bo1 · 48 games" scope line; "No games match these filters." | features/analysis/analysis_pieces.dart `AnalysisDetailPage` | Real | AnalysisPage.tsx, parts.tsx `Empty` | AnalysisPage.test.tsx (count, empty state per tab) | |
| Every card: "?" plain-language definition, Bo3 chip, takeaway footer with tone, "More" | features/analysis/analysis_card.dart | Missing | features/analysis/parts.tsx `Section` (title + sub) | none | |
| Tables: top N rows with "Show all N", per-row SUGGESTION column, narrow layout as stacked blocks on phones, "Not enough games yet (need N)" | analysis_page.dart `_Table`, `_narrowRows` | Partial | parts.tsx `Table` (scroll wrapper) | AnalysisPage.test.tsx ("tables have column headers") | No per-row suggestions, no min-games message, phone layout is horizontal scroll. |
| Season so far: strengths / to watch / to fix cards with small charts | analysis_page.dart `_Season`; metrics.dart `season`, `seasonVisuals` | Partial | analysis/tabs/Overview.tsx "At a glance" (the 1–3 next steps) | AnalysisPage.test.tsx (render only) | |
| Summary tiles: win % on the play, on the draw, Game 1 (Bo3), After sideboard, Mulligan rate (with "High: check your keeps"), Avg turns, Avg game / per match minutes, Damage taken | analysis_page.dart (summary) | Partial | Overview.tsx Summary grid; core/analysis/summary.ts | analysis.test.ts (summary rates, mulligan rate, play/draw unknown) | Lab lacks damage taken and per-match minutes; adds streak and last 10. |
| Monthly win rates with "This month X vs Y last month" | analysis_page.dart; monthly_chart.dart | Partial | Overview.tsx | analysis.test.ts | No takeaway line. |
| Win rate over time: cumulative **and** rolling-20 lines, each game a point with date/result tooltip, click opens that game | analysis_page.dart `TimelineChart`; metrics.dart `timeline` | Partial | Overview.tsx (rolling only, window = min(20, games)) | none for `rolling` | No cumulative line, no click-through. |
| Decks you face: one row per opponent deck type with share of your games, Bo1 games and Bo3 matches, key cards, expandable "how it plays against you" text; Top 5/10/25/All | analysis_page.dart `_DecksFaced`; metrics_deep.dart profiles | Partial | analysis/tabs/Matchups.tsx | AnalysisPage.test.tsx (MTGTop8 name + credit; Limited colors) | Lab: table with games, win %, match win %, after sideboard. No key cards, no write-up, no share. |
| Matchups table with expandable rows listing the matches vs that deck type (each opens the match) | analysis_page.dart `_MatchupMatches` | Missing | – | none | |
| Matchup fixes: "N matchups to fix · click one for what to change" with steps | analysis_page.dart `MatchupFixes` | Missing | – | none | |
| How you win: what your wins against each deck type have in common | analysis_page.dart (paths); metrics_deep.dart | Missing | – | none | |
| Mana screw and flood table | analysis_page.dart (mana) | Real | analysis/tabs/Hands.tsx | analysis.test.ts ("splits hands…") – screw/flood rows render only | |
| Lands on curve: win rate by lands played total, by turn 3, by turn 4 | analysis_page.dart (lands); metrics.dart:480 | Missing | – | none | |
| Opening hands by land count, "Best: N lands" | analysis_page.dart (opening) | Real | Hands.tsx; core/analysis/hands.ts | analysis.test.ts | No "best" takeaway. |
| Mulligans: kept 7 / 6 / fewer, by play/draw, **and when the opponent mulliganed**; Brawl free mulligan counted | analysis_page.dart (mulligans); metrics.dart:511 | Partial | Hands.tsx | analysis.test.ts | No opponent-mulligan rows; Brawl free mulligan rule not seen in `toLab.ts`/`hands.ts` (unconfirmed in the parser). |
| Mulligan tiles incl. simulated odds of a keepable 7 for your land count | analysis_page.dart:150-160 | Missing | – | none | |
| Pace and clock: avg win turn, avg loss turn ("Fast losses"), turn you fell behind, first hit, their/your damage per turn, time per turn | analysis_page.dart (pace) | Missing | – | none | |
| How games end: damage, concession, decking; avg turn; board edge | analysis_page.dart (ends) | Missing | – | none | Lab stores `endReason` and uses it only in match text. |
| Game length: win rate by number of your turns | analysis_page.dart (length) | Missing | – | none | |
| Your cards: win % drawn vs not drawn, impact, win % cast | analysis_page.dart (cards); metrics.dart cardStats | Partial | analysis/tabs/Cards.tsx; core/analysis/cards.ts | analysis.test.ts ("needs 5 draws…") | Lab: games drawn and win % when drawn only, top 40, no "not drawn", no cast data. |
| Card roles (removal, creatures, others) | analysis_page.dart (roles); metrics_deep.dart | Missing | – | none | |
| Opening-hand cards: win rate with each card in the opener | analysis_page.dart (opener) | Missing | – | none | |
| Mana curve chart of the deck's latest list with takeaway; click a bar to list its cards | analysis_page.dart `ManaCurveChart`, `deckCurve` | Missing | – | none | |
| Dead cards: stuck in hand at game end | analysis_page.dart (dead) | Missing | – | none | |
| Card pairs: cast together, win %, board swing, answered by | analysis_page.dart (pairs) | Missing | – | none | |
| Cards that gave you trouble (opponent cards: win % when seen, removed yours) | analysis_page.dart (threats) | Missing | – | none | Lab stores `opponentCards` but only uses them for archetype naming. |
| Your answers (which of your cards removed theirs) | analysis_page.dart (answers) | Missing | – | none | |
| Removal trades: mana spent vs mana removed | analysis_page.dart (trades) | Missing | – | none | |
| Did sideboarding help? Game 1 vs after, per deck type, change | analysis_page.dart (sideboard) | Partial | analysis/tabs/Sideboard.tsx | AnalysisPage.test.tsx (render only) | **Bug found**: rows are built with `g.opponentArchetype === m.archetype`, but for opponents labelled by colors only `opponentArchetype` is unset, so those rows show 0 game-1s and "—" (Sideboard.tsx:10). Demo data hides it because every demo game has an archetype. |
| Sideboard guide: "What to do" actions, tiles (Game 1, After sideboarding with swing, You sideboard %, Cards swapped), Cards in and out with verdict (times, with/without, drawn, cast when drawn), Plans by matchup (usual, best so far, "never brought in but worth a try"), Over time by month, sideboard 15 changes with before → after, slots to reconsider, Execution per post-board game | features/analysis/sideboard_view.dart; core/analysis/sideboard_guide.dart | Partial | Sideboard.tsx (2 tables) | render only | Lab has the game-1-vs-after table and the most common swap per opponent. Everything else missing. |
| Recent games stories with tips ("WHAT WOULD HAVE HELPED", "+N more in the match view") | analysis_page.dart `_RecentGames` | Missing | – | none | |
| Deck name links from tables open the deck | analysis_page.dart `_DeckLink` | Missing | Games.tsx (deck name is plain text) | none | |
| Free vs paid: live gates non-Overview groups behind `Feature.fullAnalysis` with a LockedPanel; code comment says "every stat is free" now | analysis_pieces.dart:115-125, analysis_page.dart:1193 | Partial | AnalysisPage.tsx (`FREE.analysisTabs`: Overview and Games free; others Pro) | AnalysisPage.test.tsx ("free plan") | **Resolved (owner, 2026-12-03):** every Analysis tab is free in the Lab. |
| **Constructed section** | | | | | |
| Tabs: Standard, Pioneer (Explorer counts as Pioneer), Timeless, Historic, Other (Alchemy, Pauper, Gladiator… only when played); last tab remembered; picks the busiest tab by default | features/constructed/constructed_page.dart | Partial | features/constructed/ConstructedPage.tsx (Standard, Historic, Pioneer) | formats.test.tsx (default Standard, switch), ConstructedPage.test.tsx | **No Timeless and no Other** in the Lab (`Format` type has no such value; such games fall to the deck's format or nowhere). Default is always Standard, not remembered. |
| Constructed dashboard with deck, period, Bo1/Bo3 filters | section_dashboard.dart | Missing | – | none | Lab page has no filters. |
| Hero + Overview + Next steps + Activity for the format | dashboard_sections.dart | Partial | features/formatProfile/FormatProfile.tsx (Results, Openings and mana, Who you face) | FormatProfile.test.tsx | Different content; no next steps or activity on the page. |
| Detail cards: Deck health, Your games tiles, Most played decks and cards | month_and_health.dart `constructedDetails` | Partial | ConstructedPage.tsx ("{format} decks" cards with record and rate) | ConstructedPage.test.tsx (game counted in the format played; deck under both) | |
| Rank this season / last season | – (live: rank chips only) | Real | features/ranks/RankStrip.tsx | sections.test.tsx, ranks.test.ts | |
| Empty tab: "Play a Standard game to see stats here / Then sync…" | constructed_page.dart `_EmptyTab` | Real | FormatProfile.tsx ("No Standard games yet…") | none | |
| **Limited section** | | | | | |
| Runs detected from the player's games (one event entry each), with status finished / in progress / ended early | core/analysis/limited_stats.dart; features/limited/limited_page.dart | Fake | features/limited/LimitedPage.tsx; core/services/deckRepository.ts | formats.test.tsx (demo fixtures) | Demo only (fact 2). A real player sees "0 runs" and an empty list; Limited games still count in the format profile. |
| Limited empty state: "No Limited games yet…" | limited_page.dart `_Empty` | Partial | FormatProfile.tsx "No Limited games yet" | none | With real Limited games the Lab shows the profile but a blank runs area with no explanation. |
| Runs list newest first, "Show all N runs", each opens the run; set name from Scryfall; record chip; games W–L | limited_page.dart `_runsCard` | Fake | LimitedPage.tsx | formats.test.tsx | Demo only. |
| Sets drafted tiles; pick a set to filter; set detail (game win rate, wins per run, its runs) | limited_page.dart `_setsGrid`, `_setDetail` | Missing | – | none | |
| Color combinations: your decks' main colors, runs, win rate, wins per run; tap to filter | limited_page.dart `_combos` | Missing | – | none | |
| Final records bars (7-0 … 0-3): share of finished runs; tap to filter | limited_page.dart `_records` | Missing | – | none | |
| By set and By event type tables (win rate, trophy rate, wins per run) | limited_page.dart | Missing | – | none | |
| Deck shape vs typical winning decks (lands, creatures, curve, splash), BREAD bar, synergy %, "How each shape did" | limited_page.dart `_shape`; features/limited/deck_profile_view.dart; core/analysis/limited_deck_profile.dart | Missing | – | none | |
| Best and worst cards (win rate with the card in hand, impact vs not drawn) | limited_page.dart `_cards` | Missing | – | none | |
| Opponent colors faced with win rate | limited_page.dart `_opponents` | Real | FormatProfile.tsx "Who you face" | FormatProfile.test.tsx, AnalysisPage.test.tsx (Limited keeps color names) | |
| Chart-bar filters with removable chips (Event, Colors, Record) and "No runs here / Clear filters" | limited_page.dart `_chartFilters` | Missing | – | none | |
| Run page: record, game win rate, 40-card list by type with sideboard count, Export deck, games (each opens the match; play/draw, mulligan), deck shape, card performance (win rate, not drawn) | features/limited/limited_run_page.dart | Fake | features/limited/RunPage.tsx | formats.test.tsx (picks by pack, 8 games) | Demo only. Lab run page has counts (creatures/spells/lands), games, and **picks by pack** (the live app has no picks: `limited_stats.dart:5`). No export button, no card performance, "40 cards" is hard-coded. |
| Limited rank this/last season and history | – | Real | RankStrip.tsx, RankHistory.tsx | sections.test.tsx | |
| **Brawl section** | | | | | |
| Brawl dashboard with variant, deck, period filters; mixed-variant note | features/brawl/brawl_page.dart, brawl_cards.dart `BrawlOverviewCard` | Partial | features/brawl/BrawlPage.tsx (FormatProfile for Brawl decks) | formats.test.tsx | No variants (Standard / Historic / Competitive Brawl are one "Brawl" in the Lab `Format`). |
| Favorite commanders: art (Scryfall crop), name, color identity, games, win rate, turns, variant badges, decks using it; tap to focus the section | brawl_cards.dart `FavoriteCommandersCard`; brawl/commander_art.dart | Fake | BrawlPage.tsx commanders list | formats.test.tsx (demo commanders with records) | Demo only (fact 2): real Brawl decks do carry a `commander` card (`toLab.ts:82`) but no `Commander` records are built, so the list is empty. No art. |
| Commander performance: casts, first cast turn, recasts (commander tax), win rate by "on curve / later / never cast" | brawl_cards.dart `CommanderPerformanceCard` | Missing | – | none | |
| Synergy plays (pairs cast together, lift) | brawl_cards.dart `SynergyCard` | Missing | – | none | |
| Biggest swings (turn with the largest life/board swing; opens the match) | brawl_cards.dart `SwingsCard` | Missing | – | none | |
| Colors played (win rate by color identity) | brawl_cards.dart `ColorsCard` | Partial | FormatProfile.tsx color band (share only) | FormatProfile.test.tsx | No win rate per identity. |
| Commanders faced with win rate | brawl_cards.dart `OpponentsCard` | Missing | – | none | Lab shows opponent colors only for Brawl. |
| Length, mulligans (free one only vs more), play/draw; longest game link | brawl_cards.dart `HabitsCard` | Partial | FormatProfile.tsx | FormatProfile.test.tsx | |
| Your Brawl decks list, each opening its page | brawl_cards.dart `BrawlDecksCard` | Fake | BrawlPage.tsx (via commanders) | formats.test.tsx | Real Brawl decks are reachable only by direct deck URL; they are excluded from the Decks picker (`DeckPage.tsx pickable`) and the commander list is empty. **A real player has no way to navigate to a Brawl deck.** Worth verifying by hand. |
| Competitive Brawl ranked win rate over time (5 games a point), direction, "Arena's log doesn't record a Brawl rank" | brawl_cards.dart `RankedTrendCard` | Missing | – | none | |
| Deck norms per variant (deck size, usual lands, your lands, free mulligan) | brawl_cards.dart `BrawlNormsCard` | Missing | – | none | |
| Brawl deck page: commander, games, win rate, commander cast / recasts, list, Export for Arena (commander first), games, next steps | features/brawl/brawl_deck_page.dart | Fake | features/brawl/CommanderPage.tsx; DeckSheets.tsx (commander-first export) | formats.test.tsx | Demo only for the commander page. "100 cards" is hard-coded (Standard Brawl is 60). Commander-first export exists in `ExportDeckSheet` but the commander page has no export button. |
| Brawl empty state | brawl_cards.dart `BrawlEmpty` | Real | FormatProfile.tsx "No Brawl games yet" | none | |
| **Export (data)** | | | | | |
| One .zip: README.md, summary.json, csv/ and json/ for 7 tables (matches, games, decks, deck_lists, deck_changes, opponents, cards_per_game) | core/export/data_export.dart; features/export/export_page.dart | Partial | features/export/ExportPage.tsx; core/export.ts | export.test.ts, sections.test.tsx ("previews CSV and copies it") | Lab: one flat games table, CSV **or** JSON, 12 columns (date, deck, format, event, bo, game, result, score, play, opponent, turns, minutes). No zip, README, summary, or the other 6 tables. Live games table alone has ~35 columns (mulligans, opening lands, life, damage, conceded, commander…). |
| CSV safety: formula-injection guard (leading apostrophe for = + - @), quoting | data_export.dart `csvCell` | Partial | core/export.ts `cell` | export.test.ts (quotes commas and quotes) | **No formula-injection guard in the Lab**; opponent names and deck names are free text from other players. |
| Export per deck filter | – | Real | ExportPage.tsx | none | Lab extra. Uses the deck's format for the `format` column, not the game's (`export.ts:12`), unlike the rest of the Lab. |
| Export credits: exports left, breakdown "Trial 1 · Yearly 49 · Bought 2", buy one, unlimited | export_page.dart | Fake | ExportPage.tsx (`billing.useExportCredit`) | none in this area | Fake credits (billing area). The "needs a credit" and "paid for" paths are untested here. |
| Past exports list (newest 20), re-download free, rebuilt from current data | export_page.dart `_redownload` | Missing | – | none | |
| "What's included" panel | export_page.dart | Real | ExportPage.tsx `Manifest` (counts of games, matches, decks, opponents) | none | |
| **Themes, display, layout** | | | | | |
| Theme: Dark (default) / Light / **System**, remembered | features/settings/settings_page.dart `ThemeModeSection`; core/theme/app_theme.dart | Partial | hooks/useTheme.ts; features/settings/SettingsPage.tsx; shell toggle | sections.test.tsx, routes.test.tsx, shell.test.tsx, useTheme.test.tsx, styles/palette.test.ts | No "System" option. |
| Display size: Auto (scales up on wide screens: 1.15 at 1920, 1.35 at 2560, 1.6 from 3440) or a fixed size | core/theme/ui_scale.dart; settings_page.dart:853 | Missing | – | none | PARITY silent. |
| Win-rate colour scale (40% red → 50% amber → 60% green), AA-readable in both themes | core/theme/trend_color.dart | Partial | per-component up/down classes; styles/tokens.css | palette.test.ts (contrast) | Lab is two-state (above/below 50%), not a scale. |
| Per-deck theming from mana colors (gradient, accent gold for 3+, silver colorless) | core/theme/mana_theme.dart | Real | core/mana.ts | mana.test.ts | |
| Phone layout: bottom bar + More sheet; page title in the bar; secondary actions fold into ⋮; header stacks; tables become stacked blocks | features/common/page_bar.dart, section_scaffold.dart, profile_header.dart, analysis_page.dart `_narrowRows` | Partial | features/shell/BottomBar.tsx; DeckPage.tsx (phone deck switcher); CSS | shell.test.tsx (phone shows four sections and More), DeckPage.test.tsx ("phones get a deck switcher") | Per-page phone behaviour beyond the shell and deck switcher is CSS only and untested (jsdom cannot check it). |
| Wide-screen content column grows, grids add columns | section_scaffold.dart `maxWidthFor`, stat_tile.dart `TileGrid` | Partial | CSS | none | Not verified visually. |
| Reduced-motion handling on count-ups, sheens, glints | features/common/fade_in.dart, skeleton.dart | Partial | DeckTabs.tsx (`useReducedMotion`), CSS | none | Not audited line by line. |
| Toasts (one shared style) for copy/save/export results | core/widgets/toast.dart | Partial | inline `role="status"` text | DeckSheets.test.tsx (not asserting the status) | Lab uses inline status lines, no toasts. |
| Free text from players/logs rendered through a sanitiser (deck names, opponent names) | core/widgets/safe_text.dart; core/safety/sanitize.dart | Partial | React escapes HTML by default | none | No equivalent of `safeDisplay` (control characters, bidi overrides, length) found in the Lab's stats screens. Low risk in HTML, but opponent names are attacker-controlled. Unconfirmed whether the log parser sanitises on the way in. |
| **Server** | | | | | |
| `playerSummary`: per-player stats summary doc (`users/{uid}/stats/summary`): day and month counts per format-and-Bo bucket, leaderboards (deck types, decks, commanders, matchups, cards drawn), size caps, fingerprint; parity-tested against the app | functions/src/playerSummary.ts; core/analysis/player_summary.dart | Missing | – | none | Server-side; feeds Admin › All players and shared profiles. PARITY's "Making the Lab real" list does not mention it. Needed once the Lab writes to Firestore, or admin stats stop updating for Lab users. |
| Opponent archetype classifier shared by app and server | functions/src/archetypes.ts; core/analysis/metrics.dart `archetype` | Partial | core/analysis/archetypes.ts (MTGTop8 list) | archetypes.test.ts, archetypeService.test.ts | Different algorithm and names; see section 6. |
| **How numbers are computed** | | | | | |
| Records count matches; Bo3 = one result; Arena's match result wins | core/analysis/dashboard_digest.dart; metrics.dart | Real | core/stats.ts `record`, analysis/util.ts `matchOutcome` | stats.test.ts (4 tests) | |
| Game win rate vs match win rate kept apart, with a tooltip explaining both | core/theme/app_theme.dart:457 | Partial | summary.ts, FormatProfile.tsx | analysis.test.ts | No explanatory tooltip. |
| Each game counted in the format it was played in | core/analysis/game_format.dart | Partial | core/stats.ts `gameFormat` (dashboard, format pages) | stats.test.ts, ConstructedPage.test.tsx | **Analysis filter and export use the deck's format instead** (`filters.ts applyFilter`, `export.ts`), so Analysis › Format: Pioneer and the Pioneer page can disagree. |
| Rounding matches the original tracker (banker's rounding, 4 decimals) | metrics.dart:14 | Not applicable | `Math.round` on percentages | – | Only matters for number-for-number parity checks. |
| Period maths: season starts on the 1st; previous period for deltas | dashboard_digest.dart `periodRange` | Missing | – | none | |

### 2. Missing or partial in the Lab (most user-visible first)

- **Limited runs and Brawl commanders never appear for a real player.** The run list, run page, commander list and commander page read `listRuns()` / `listCommanders()`, which are empty outside demo data. Real Brawl decks are also left out of the Decks picker, so there is no navigation path to them.
- **No filters on the dashboard, deck page or format pages.** Live has period (incl. This month, Current/Previous season, Custom range), Bo1/Bo3, queue, deck, format/variant/type/set/commander on every dashboard. Lab has four filters on Analysis only.
- **Opponent deck types are often colors only, or a dash** (owner's report; details in section 6): old-app imports and games without card detail can never be named, Historic has no archetype list, and three places ignore the color fallback.
- **Analysis › Sideboard is wrong for color-labelled opponents** (rows show 0 games and "—").
- **Most analysis cards are absent**: pace and clock, how games end, game length, lands on curve, opening-hand cards, dead cards, card roles, card pairs, their trouble cards, your answers, removal trades, how you win, matchup fixes, matchup → matches drill-down, mana curve, recent-game stories, cumulative win-rate line, the full sideboard guide.
- **Deck page lacks**: suggested list with swaps (try another / keep / use this / dismissed), card ideas, key cards and "Keep this card", legality flag, per-card win rate and flame on the list, mana curve and color shares, version history with before/after win rate, most played cards, deck matchups view, period filter, "show more games".
- **Next steps are thin**: 4 rules against the live ~12 pattern families; no biggest lever, simulations, "Based on", cadence, or minimum-games gate.
- **Dashboard lacks**: hero (name, avatar, rank chips), game win rate with month-over-month delta, Bo1/Bo3 split record, time played, recent deck changes, Activity list, ladder numbers, most played, fix notes, drill-down from every tile.
- **Constructed**: no Timeless or Other tab; tab not remembered.
- **Limited**: sets, color combinations, final records, by set / event type, deck shape and BREAD, best and worst cards, all filters.
- **Brawl**: variants, commander performance, synergy plays, biggest swings, commanders faced, ranked trend, deck norms, commander art.
- **Export**: no zip, README, summary or the 6 other tables; far fewer columns; no formula-injection guard; no past exports.
- **Deck management** (add, rename, colors, link, delete, reorder) removed on purpose; reorder is not mentioned in the decision.
- **Display size setting** and **System theme** missing.
- **Match page**: "what decided it", game path, synergy callouts, "keeps happening" tips with card ideas, both players' sides.
- **Server `playerSummary`** has no Lab counterpart or plan entry.
- Possible paywall regression: Lab locks four Analysis tabs for free players (needs the billing audit to confirm the live state).
- Streak counts games in the Lab, matches in the live app.

### 3. In the Lab but untested

- `core/analysis/advice.ts`: every `nextSteps` threshold and all of `deckHealth` (only "1–3 steps with words" is asserted).
- `core/analysis/sideboard.ts sideboardPlans` and the whole Analysis › Sideboard tab (render only); this is where the color-label bug sits.
- `core/analysis/trends.ts rolling` (window, empty under the window size).
- `core/analysis/matchReport.ts couldDoBetter` and `gameLine`.
- Deck page Suggestions, Sideboard plans and Deck list sub-tabs (render only).
- Dashboard Deck health (render only), Your games tile values, KPI "Best deck" (10-match rule), Average game.
- Format strip values; Constructed deck cards' record/rate (only the cross-format count is tested).
- Analysis › Games "Show all N"; Hands KPIs (keep rate, after a mulligan, lands in opener); Cards table cap of 40.
- Export: deck filter, credit gate ("no exports left", "paid for"), download, backup/restore UI (`fromBackup` is unit-tested, the page flow is not), manifest counts.
- Run page and commander page beyond headings and counts; both only ever run on demo data.
- Rank history chart (hover, year marks, gaps) – only presence is checked in `sections.test.tsx`; `ranks.test.ts` covers the maths.
- Opponent naming on the dashboard tile, match page title, Recent games rows and format-page "Who you face" for real (non-demo) games.
- Phone layouts of every stats page (only the shell bar and deck switcher are tested).
- Empty states on format pages ("No Standard games yet…").

### 4. PARITY.md is wrong or silent about

- "Dashboard, analysis tabs, Constructed, Limited, Brawl pages: **Real** on your data" – wrong for Limited runs, run pages, Brawl commanders and commander pages (demo only), and it hides that most live cards have no Lab counterpart.
- "Opponent archetype names … for Standard, Pioneer (+Explorer) and **Historic (+Alchemy)**" – `public/data/archetypes.json` has 28 Standard, 26 Pioneer and **0 Historic** archetypes.
- Says nothing about the live app's filters (period incl. seasons and custom range, queue, variant, set, commander) being absent outside Analysis.
- Says nothing about the live Analysis section being retired and its cards living on dashboards and deck pages.
- "Add / configure / delete a deck: Removed on purpose" – does not mention reordering decks, tab colors, or the Player.log path per deck going with it.
- "Deck changes picked up on Sync … recorded under Recent changes" – silent that the live version history (per match, with before/after win rates) is not carried over, and that the dashboard's Recent deck changes card is gone.
- "Sideboard: Real / shown in the list; exported" – silent on the live sideboard guide.
- "Card ideas: Not yet" – correct, but the related suggested-list/swap workflow, key cards, "Keep this card" and legality flag are not listed anywhere.
- "Paid exports: Fake credits, **real** files" – the files are a different, much smaller export (one table, 12 columns) than the live zip; no mention of past exports or the CSV formula guard.
- Silent on: biggest lever and simulations, advice cadence, Time played, Most played, Activity, hero header, ladder tiles on the dashboard, Display size, System theme, Timeless/Other constructed formats, Brawl variants, `playerSummary`.
- "Turn-by-turn replay: Lab only" – the live match view already has a turn log, charts and moments; the Lab's is a richer replacement, not a new feature.
- "Records … Each game counts in the format it was played in" – true for the dashboard and format pages, not for the Analysis format filter or the export.

### 5. Lab-only features (brief)

- Turn-by-turn replay with combat, removals, opening hand (free: newest 10 games).
- Play flags from Arena's offered actions (`playFlags.ts`).
- Rank history chart over seasons with tier bands and a season table; this/last season strip.
- MTGTop8 archetype names with the generic type underneath and a credit line.
- Format chips, deck search (All decks) and phone deck switcher on the deck page; deck sub-tabs.
- Deck line art traced from Scryfall art crops.
- Draw handling throughout (W/L/D letters, neutral dots, "opponent left").
- Backup and restore of everything as one JSON file; "bring your history from the old app" importer.
- Picks by pack on the run page (demo data only; the live app has no pick data).
- Last 7 days period; Analysis filter remembered for the session; gems won on Limited.
- Brain page (project log), demo-data switch.

### 6. Where the Lab shows an opponent's deck type, and which name it uses

How naming works (`core/analysis/archetypes.ts`, `core/services/appServices.tsx:181-195`):
- Games read through `useMatches()` or `useOpponentLabels()` are passed through `labelOpponents`. A match gets an MTGTop8 name only if **all** of these hold: the game has `opponentCards`; the format (the game's, else the deck's) has a list; the opponent showed **at least 2** of one archetype's signature cards (lists hold 3–8 cards each); no other archetype ties; and **every** color the opponent showed is inside the archetype's colors.
- Otherwise the label is `opponentLabel()` (`formatProfile.ts:48`): the colors in words with **no play style** ("Green-Black", "Mono-Red", "Jund"), or "Unknown deck" when no colors were seen. A synced real game never has `opponentArchetype` of its own (`toLab.ts` sets only colors and cards); only demo data does.

Why a Pioneer deck can show colors only (most likely first; I could not look at the owner's data):
1. **Games imported from the old app never carry `opponentCards`** (`core/import/oldAppExport.ts:175-200` writes `opponentColors` only, although the export's `cards_per_game` has `opponent_revealed` rows it already reads for colors). Those games can never get an archetype name.
2. Games synced without Detailed Logs / GRE detail have no revealed cards; and games saved before `opponentCards` existed keep colors only unless a later Sync still finds them in the log (not verified).
3. The two-card rule against short signature lists (e.g. "Greasefang Parhelion" has 3 cards, "Dimir Aggro" 6): one seen signature card, or a tie between two archetypes sharing staples (Fatal Push and Thoughtseize sit in many lists), gives no name.
4. The color check: one off-color card shown (a splash, a hybrid or two-color card) rules the archetype out.
5. The 26-archetype Pioneer list is a snapshot (built 2026-12-02); Arena's Explorer/Pioneer queues contain many decks outside it. The live app, by contrast, names from **one** signature card and falls back to guild names ("Golgari (other)").

| Place | File | Name used | Note |
|---|---|---|---|
| Analysis › Matchups: table, Best/Worst matchup KPIs, "most common opponent" line | features/analysis/tabs/Matchups.tsx | MTGTop8 name with generic type under it when matched; else colors in words | Tested on demo data (AnalysisPage.test.tsx). Credit line shows only when at least one row is named. |
| Analysis › Overview "At a glance" steps ("Plan for X", "Keep queueing into X") | features/analysis/tabs/Overview.tsx, core/analysis/advice.ts | MTGTop8 name or colors (text only, no type line) | |
| Analysis › Games, Opponent column | features/analysis/tabs/Games.tsx:27 | MTGTop8 name, else **"—"** | Ignores the color fallback: an unmatched opponent shows a dash, not "Green-Black". The row's aria-label falls back to the opponent's screen name. |
| Analysis › Sideboard, "Did sideboarding help?" | features/analysis/tabs/Sideboard.tsx | Row label: MTGTop8 name or colors (plain text, no type line) | **Bug**: counts and rates are filtered by `opponentArchetype`, so color-labelled rows show 0 and "—". |
| Analysis › Sideboard, "Sideboard plans" | core/analysis/sideboard.ts:11 | MTGTop8 name, else **"—"** | All unmatched opponents collapse into one "—" row. |
| Analysis › Mana & hands, Cards | – | none shown | |
| Deck page › Overview, Recent games rows | features/decks/RecentMatches.tsx | Color pips, plus MTGTop8 name if matched, else the event name or play/draw | Deck page labels through `useOpponentLabels` (DeckPage.tsx:36). No generic type line. |
| Deck page › Suggestions | features/decks/DeckViews.tsx | MTGTop8 name or colors (via `nextSteps`, `deckHealth`) | |
| Deck page › Sideboard plans | features/decks/DeckViews.tsx | MTGTop8 name, else **"—"** ("vs —") | Same fallback gap as Analysis. |
| Deck page › Matchups | – | **does not exist** | The Lab deck page has no Matchups view; "Analysis for this deck" opens Analysis filtered to the deck (then the Matchups tab, free since 2026-12-03). |
| Match page title ("Won 2–1 vs …") | features/match/MatchPage.tsx:49 | MTGTop8 name, else the **opponent's screen name**, else "opponent" | Never the colors in words; colors appear as pips in the "They showed" chip. |
| Dashboard › Your games › Matchups tile | features/dashboard/YourGames.tsx | MTGTop8 name with type and "· name from MTGTop8", else colors | |
| Dashboard › Next steps and Deck health | features/dashboard/NextSteps.tsx, DeckHealth.tsx | MTGTop8 name or colors (text) | |
| Constructed / Limited / Brawl pages › "Who you face" | features/formatProfile/FormatProfile.tsx | MTGTop8 name with type, else colors, with color pips; "Unknown deck" sorted last | Limited and Brawl are always colors (no lists). **Historic is always colors** (empty list). Credit shown when a top-6 row is named. |
| Limited run page and commander page, game rows | features/decks/RecentMatches.tsx | as Deck page rows | Demo only. |
| Export (CSV/JSON `opponent` column) | core/export.ts:17 | Raw `opponentArchetype` (demo only), else the opponent's screen name | ExportPage reads `useMatches()`, so matched games export the MTGTop8 name and unmatched ones the screen name: the column mixes deck types and player names. |

Summary for the owner: MTGTop8 names are wired into every place that shows an opponent type, but only as an overlay on games that have revealed-card detail and pass a strict match. The fallbacks are inconsistent: colors in Matchups, dashboard and format pages; a dash in Games and Sideboard plans; the player's screen name on the match page and in the export.

---

# Part 3: ladders-social-discord

## Audit 3: ladders, Ready to play, Discord, public profile, avatars

Read-only audit, 2026-12-02. Live app: `/home/user/mtgArenaCoach`. Lab: `/home/user/arenacoachlab` (at `acc6b28`).

How to read the statuses:

- **Real**: works for real in the Lab, with nothing standing in for a server.
- **Fake**: a screen exists and works, but on a stand-in service (ladders kept in this browser's localStorage with made-up opponents who confirm themselves; share pages and Ready to play kept in this browser only).
- **Partial**: some of it exists. Very often here that means "the rule is in `rules.ts` or `ladderService.ts` and is unit-tested, but no screen calls it". The Note says which.
- **Missing**: nothing in the Lab.
- **Not applicable**: with the reason.

The single most important finding: the Lab's ladder **rules and service** are a faithful, well-tested port (84 tests pass in the four ladder/social test files), but the ladder **screens** call only seven service methods: `create` (5 of the 16 live settings, plus a Lab-only Season label), `addPlayer` (Lab-only), `approve`, `removePlayer` (decline only), `reportMatch` (winner only), `setStatus('ended')`, and the app-wide local Ready button. Every other ladder action a live player can take has no button in the Lab. The parts' own `TODO(step 4, …)` comments say so.

File shorthand. Live: `LP` = `app/lib/features/ladders/ladders_page.dart`, `LS` = `app/lib/core/services/ladder_service.dart`, `FR` = `firestore.rules`, `LR.ts` = `functions/src/ladderResults.ts`, `IDX` = `functions/src/index.ts`. Lab: `rules.ts` = `src/core/ladders/rules.ts`, `svc` = `src/core/services/ladderService.ts`, `social` = `src/core/services/socialService.ts`; tests `rules.test.ts`, `ladderService.test.ts` (both under `src/core/…`), `ladders.test.tsx` (`src/features/ladders`), `social.test.tsx` (`src/features/social`), `sections.test.tsx` (`src/features`).

### 1. Behaviour table

| # | Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|---|
| **A** | **Ladders list page** | | | | | |
| 1 | Ladders page lists every ladder (up to 200, newest first), live from Firestore | LP `_LaddersPageState`, LS `watchLadders` | Fake | `src/features/ladders/LaddersPage.tsx`, svc `list` | sections.test.tsx ("ladder list shows the ended Wager ladder…"), ladderService.test.ts ("list() is the same array…") | Three demo ladders plus any you create, saved in this browser. No other real person can see them. |
| 2 | Tabs "Current ladders (n)" / "Past ladders (n)", remembered on the device | LP `_LadderListState` | Missing | — | none | Lab shows one flat list; an ended ladder is marked "· ended" on its badge. |
| 3 | Search ladders by name or organizer | LP `_LadderList` | Missing | — | none | |
| 4 | Filter by format chips, with "Any of these / All of these" when 2+ picked | LP | Missing | — | none | |
| 5 | Filter by status (All / Running / Starting soon), "Clear filters", "No ladders match these filters" | LP | Missing | — | none | |
| 6 | Sort: running first, then starting soonest; past by most recently ended | LP | Missing | — | none | Lab order is storage order. |
| 7 | Ladder card: name, "Run by X", season chip (Starts…/Ends in n days/Ends today/Paused/Season over), format chain with "(now)", Best of, scoring, entry state (Anyone can join / Ask to join / Locked / Entries closed), min rank chip | LP `_LadderRow`, `_seasonLabel` | Partial | `LaddersPage.tsx` | sections.test.tsx (ended badge and "pts" only) | Lab card shows name, season label, player count, match count, and your place, record and rating. None of the live card's format, Bo, scoring, entry, rank or organizer facts. Lab's "matches" counts every match, counted or not. |
| 8 | Past ladder card shows "Won by Ana · 7–2 · 1612 Elo" (ties, "No winner"), read once and cached on the device | LP `_WinnerLine`, `ladder_results.dart` `LadderResults` | Partial | rules.ts `ladderResult` | rules.test.ts ("one winner: Name · W–L · rating", shared places) | The winner line is computed and tested but shown nowhere. No result cache (not needed without a server). |
| 9 | Delete a finished ladder straight from the Past list (owner or admin), with a confirm dialog | LP `onDelete` | Partial | svc `deleteLadder` | ladderService.test.ts ("your own ladder: edit, mods, start season, end, delete"), sections.test.tsx (calls the service directly) | Service only; no delete button anywhere in the Lab. |
| 10 | Loading skeleton, "Couldn't load the ladders", empty states ("No ladders yet…" for organizers and for players) | LP | Not applicable | — | none | Local data never loads or fails. An empty list shows nothing at all, though (no empty message). |
| 11 | "How ladders work" walkthrough: opens on first visit, and from the "?" and the button (6 steps) | LP `laddersWalkthrough` | Missing | — | none | The Lab Tutorial page has no ladder content (grep). |
| 12 | "Discord" button on the Ladders page (opens the server invite) | LP, `features/settings/discord_section.dart` | Missing | — | none | Lab has only Settings › "Join the Discord", which opens a "not in the Lab" notice. |
| 13 | "Connect your Discord to ladders" prompt card when you have no Discord name | LP `LadderDiscordPrompt` | Missing | — | none | |
| 14 | Click a ladder → popout: description, format schedule with dates, Bo, ranking rule, who can join, entries close (with countdown), season, players n of max, matches played, run by, rules list, top 5 standings, your status; Close / Copy link / Join / Open ladder | LP `_LadderPopout` | Missing | — | none | Lab goes straight to the ladder page. |
| 15 | A refresh returns to the ladder that was open | LP `_setOpen` (`ladders_open`) | Real | `src/routes.tsx` (`/app/ladders/:ladderId`) | shell.test.tsx (ladder routes) | The Lab uses real URLs, which is better. |
| **B** | **Create and edit a ladder** | | | | | |
| 16 | Only admins and Organizers see "Create ladder" | LP `canCreate`, FR `isOrganizer` | Fake | `LaddersPage.tsx`, svc `mayCreate` | ladders.test.tsx ("without the Organizer role there is no Create ladder"), ladderService.test.ts ("non-organizers can't create") | In the Lab everyone is an Organizer by default (`organizer ?? true`); nobody grants the role. |
| 17 | At most 2 running ladders per person, admins exempt, with the same message | LP `onCreate`, LS `maxRunningLadders` | Fake | svc `canCreate`/`create`, rules.ts `runningLaddersOf` | ladders.test.tsx ("the running limit is said in the sheet"), ladderService.test.ts ("…then the limit", "admins are exempt") | Live refuses before opening the dialog; the Lab says it inside the sheet. Live enforces this in the app only, not in the rules. |
| 18 | Create: name (required, 60) | LP `LadderFormDialog` | Fake | `src/features/ladders/LadderSheets.tsx` | ladders.test.tsx ("a name is required") | |
| 19 | Create: description (500) | LP | Partial | svc `LadderInput.description`, `checked` | ladderService.test.ts ("settings are checked and clamped") | Service only; no field in the sheet. Description is not shown on the Lab ladder page either. |
| 20 | Create: first format (6 formats) | LP, LS `ladderFormats` | Fake | `LadderSheets.tsx` | ladders.test.tsx ("creates a ladder with its format, matches, access and ranking") | |
| 21 | Create: later formats by week ("Add another format later in the season", up to 6, remove) | LP `_phases` | Partial | svc `phases`, rules.ts `formatAt`, `formatsOf` | rules.test.ts ("formatAt: each phase's format from its start") | Rule only; no way to add a phase in the sheet. The current format is not shown on any Lab screen. |
| 22 | Create: Best of 1 / Best of 3 (new ladders default to Bo3) | LP | Fake | `LadderSheets.tsx` | ladders.test.tsx (same create test) | Lab defaults to Best of 1. |
| 23 | Create: who can join (Anyone / You approve) | LP | Fake | `LadderSheets.tsx` | ladders.test.tsx | |
| 24 | Create: ranking Elo / Points (3 per win) / Wager, with the Wager explanation ("ladder points only: never money") | LP | Fake | `LadderSheets.tsx` | ladders.test.tsx | Lab has the three options but not the Wager explanation text. |
| 25 | Create: season length 1, 2, 4, 8 or 12 weeks | LP `_seasons` | Partial | svc `endsAt` (default 28 days), `checked` (max 400 days) | ladderService.test.ts ("settings are checked and clamped") | No field; every Lab ladder is 28 days. |
| 26 | Create: max players 8–256 | LP `_sizes` | Partial | svc `maxPlayers`, `checked` | ladderService.test.ts (same) | No field; always 32. |
| 27 | Create: minimum rank (Any, Bronze…Mythic) | LP | Partial | svc `minRank`, rules.ts `rankAllows` | rules.test.ts ("rankAllows…"), ladderService.test.ts (join: rank refused) | No field. |
| 28 | Create: "Same opponent a week" limit (No limit, 1, 2, 3, 5) | LP | Partial | svc `maxPerOpponentWeek`, rules.ts `overLimit` | rules.test.ts ("weekly limit per opponent", 5 tests) | No field. |
| 29 | Create: late entry penalty (0–25% per day after a 24-hour grace) with helper text | LP | Partial | svc `latePenaltyPct`, rules.ts `latePenaltyAt` | rules.test.ts ("late penalty", 4 tests) | No field; default 5% as live. |
| 30 | Create: "Matches must come from the Arena log" (on by default for new ladders) | LP | Partial | svc `requireLog` | ladderService.test.ts ("…and the log rule") | No field, and the Lab default is off. Since the Lab cannot pick a log match (row 62), turning it on would block all results. |
| 31 | Create: "Decklist required to enter" and "Players see each other's decklists" | LP, LS `requireDecklist`, `decklistsPublic` | Missing | — | none | Not in the Lab model at all. See section E. |
| 32 | Create: season starts "I start it" (default) or "On a date" (date and time picker, your local time) | LP `_manual`, `_pickJoinBy` | Partial | rules.ts `manualStart`, `playStarts`; svc `joinBy` | rules.test.ts ("manualStart", "playStarts") | No field. A Lab-created ladder has `joinBy: null`, so play starts at once; a live one waits for Start season by default. |
| 33 | The creator is the first player (approved at once on an approve-entry ladder; must Join with a decklist when one is required) | LP `_save` | Fake | svc `create` | ladderService.test.ts ("an approve-entry ladder still lets its creator in") | |
| 34 | After Create: opens the new ladder, toast "Ladder created. Share it so players can join." | LP | Fake | `LadderSheets.tsx` | ladders.test.tsx, social.test.tsx ("the Create ladder sheet opens the new ladder") | The Lab sheet says instead "here you add them by name". |
| 35 | Edit ladder (anyone who runs it): every setting above except the start; "Ladder updated." | LP `LadderFormDialog(initial)`, LS `editableMap`, FR update | Partial | svc `update` | ladderService.test.ts ("only the creator, a mod or an admin changes someone else's ladder", "your own ladder: edit…") | Service only; no Edit button. |
| 36 | Server-side validation of ladder settings (name/desc length, formats, Bo, access, scoring, 2–256 players, end after start and under 400 days, limits 0–50, at most 6 phases, owner is the caller, no mods at creation) | FR `validLadder`, `validLadderSettings` | Partial | svc `checked` | ladderService.test.ts ("settings are checked and clamped") | The same checks run in the browser, where they protect nothing; real enforcement needs the rules. Lab accepts only the 6 current formats (rules also allow Explorer, Alchemy, Limited for old ladders). |
| **C** | **Sharing a ladder and invite links** | | | | | |
| 37 | "Share ladder" / "Copy link" copies `https://arenacoach.io/l/<id>?by=<name>&ref=<invite code>` with a toast | LP `_shareLadder`, LS `shareUrlBy` | Partial | svc `inviteLink` | ladderService.test.ts ("inviteLink is a Lab route with who shared it") | The link builder exists and is tested but no button calls it, and it is a Lab route (`/app/ladders/<id>?by=`) with no invite code. |
| 38 | Opening a share link lands on that ladder (`/app/?page=ladders&ladder=<id>&by=`) | LP `initState`, `core/services/url_query.dart` | Partial | `src/routes.tsx` | shell.test.tsx (route only) | The route opens a ladder that exists in this browser. A link from another person can never work: their ladder is not in your browser. |
| 39 | Banner "X shared this Arena Coach ladder with you · starts/started …" | LP `ladderSharedBanner` | Missing | — | none | `?by=` is never read in the Lab. |
| 40 | Link preview page for `/l/<id>`: title "X invited you to the "N" ladder", description (organizer, formats, Bo, ranking, start in Mountain Time, players, entry), then redirect to the app | `functions/src/ladderMeta.ts`, `firebase.share-functions.json` | Missing | — | none | Server-side. |
| 41 | Ladder card image `/og/l/<id>.png` (1200x630: name, who shared it, format, start, players, rules), versioned URL, static-card fallback | `ladderMeta.ts` `renderLadderSvg`, `shareAssets.ts` | Missing | — | none | Server-side. |
| 42 | Invite text builder (who shared, formats, start, entries close, link) | LP `ladderInviteText` | Missing | — | none | Live keeps it but `_shareLadder` copies only the link; uncertain whether anything still calls it. |
| **D** | **Joining, requests, leaving, removal** | | | | | |
| 43 | Join an open ladder ("Join ladder" → "You're on the ladder.") | LP `_join`, LS `join`, FR players create | Partial | svc `join` | ladderService.test.ts ("join: open joins at once…") | Service only: there is no Join button on any Lab screen. |
| 44 | Ask to join an approve-entry ladder ("Request sent to the organizer."), shown as "Request pending · Cancel" | LP, LS | Partial | svc `join` | ladderService.test.ts (same) | Service only. |
| 45 | Join button states: Locked / Entries closed / Ladder full, disabled | LP `joinButton`, FR | Partial | svc `entryCheck`, rules.ts `takesEntries` | ladderService.test.ts ("rank, locked, full and ended are refused"), rules.test.ts ("takesEntries") | Refusals only; no button to show the states. |
| 46 | Minimum rank refusal: "This ladder needs Gold rank or higher. Sync after a ranked game…" (your rank from the log) | LP `_join`, `_myTier` | Partial | svc `join(opts.rank)` | ladderService.test.ts (same join test) | Service only; nothing passes the player's real rank in. Live enforces this in the app only, not in the rules. |
| 47 | Late-join warning dialog: "You'd join N days late", what it costs (Elo/Points and Wager wording), "Join with X% less" | LP `ladderLateWarning` | Missing | rules.ts has the numbers | rules.test.ts (numbers only) | The penalty is computed; no warning is shown. |
| 48 | After joining with no Discord name: "Add your Discord?" dialog | LP `ladderDiscordAsk` | Missing | — | none | |
| 49 | Your name on the ladder is your Arena name (else account name); your Arena name is stored to match log opponents | LP `_myName`, `_myArenaName` | Fake | svc `entry`, `you()` | ladderService.test.ts (creating/joining) | Lab uses the `you` option, default "LabPlayer#20481". |
| 50 | Leave ("Leave X?" confirm: "Your confirmed matches stop counting") / cancel a request | LP `ladderLeave`, FR players delete | Partial | svc `leave` | ladderService.test.ts ("…leave…") | Service only. |
| 51 | Organizer sees "Requests to join" with Approve / Decline | LP `ladderManage`, FR | Fake | `src/features/ladders/parts/Membership.tsx`, svc `approve`, `removePlayer` | ladders.test.tsx ("the organizer approves a request", "declines a request", "players who don't run the ladder don't see requests") | Best-covered screen in the Lab. |
| 52 | Approve disabled when the ladder is full, or once a season with an entry deadline has started | LP | Fake | `Membership.tsx` `closed` | none | The disable rule is copied but no test exercises it. |
| 53 | Organizer/mod removes a player from the standings ("Remove X?" confirm; not yourself, not the owner) | LP `onRemove`, FR | Partial | svc `removePlayer` | ladderService.test.ts ("approve a join request; remove a player") | Service only for active players; the UI calls it only to decline. The service does not stop a mod removing the owner (live UI does). |
| 54 | A removed or departed player's matches stop counting and show as "Former player" | LS `ladderStandings`, LP `nameOf` | Partial | rules.ts `countedMatches` | rules.test.ts ("only between active players…") | Counting is right. The Lab shows the raw player id instead of "Former player" (`YourMatches.tsx`, `PlayerPage.tsx`). |
| 55 | Blocked accounts cannot create, join, report or write a ladder | FR `!isBlocked()` | Missing | — | none | No blocked-account idea in the Lab ladder service. |
| 56 | Lab-only stand-in: organizer adds a made-up player by name | — | Not applicable | `parts/Manage.tsx`, svc `addPlayer` | social.test.tsx, ladderService.test.ts ("addPlayer (Lab only)…") | Not a live feature; it exists because nobody can really join. Must go at the swap. |
| **E** | **Decklists** | | | | | |
| 57 | Paste a decklist (Arena export), "Paste from Arena", live card counts | `features/ladders/ladder_decklist_view.dart` `DecklistSubmitDialog` | Missing | — | none | |
| 58 | Decklist parsing (headers, About/Name, Commander/Companion, old no-header export, duplicate printings merged) | `core/services/ladder_decklist.dart` `parseArenaDecklist` | Missing | — | none | The Lab has `src/core/deckText.ts` for deck export; it was not checked as a decklist validator and nothing in ladders uses it. |
| 59 | Shape checks per format (60+ cards, 15 sideboard, 4 copies; Brawl 100/60 with commander, singleton, no sideboard; any-number cards) with plain-word problems | `ladder_decklist.dart` `decklistProblems`, `copyLimit` | Missing | — | none | |
| 60 | Card legality check against the format via Scryfall, with "couldn't be checked" fallback | `ladder_decklist_view.dart` `_submit` | Missing | — | none | |
| 61 | Decklists section on the ladder: your list (Send / View / Update until play starts or for a new phase's format), every player's list for organizer/mods (or all when public), "n of m sent", "Copy for Arena", decklist button on a join request; rules for who reads and writes | `ladder_decklist_view.dart`, LS `watchDecklists`, FR `decklists` | Missing | — | none | |
| **F** | **Ladder page** | | | | | |
| 62 | Header line: formats · Bo · scoring · Open/Invite only · season label · n/max players; "All ladders" back button | LP `_LadderDetail` | Partial | `src/features/ladders/LadderPage.tsx` | sections.test.tsx (page heading only: render only) | Lab header shows the name, the season label and "· ended". No format, Bo, scoring, entry or player count. |
| 63 | Overview card: description and "HOUSE RULES" list (rank, weekly limit, wager, late penalty, log only, decklist, entries close) | LP `_LadderOverview`, LS `constraints` | Missing | — | none | A player on the Lab cannot see a ladder's rules anywhere. |
| 64 | Start banner: live countdown to the start ("Entries close and the ladder starts in"), "Waiting for the organizer to start the season", "n players in so far / locked in", "The ladder has started" | LP `LadderStartBanner` | Missing | rules.ts `started`, `manualStart` | rules.test.ts (helpers only) | |
| 65 | Standings table: rank medal, name, W–L, rating, scoring rule as subtitle | LP `_StandingRow`, LS `ladderStandings` | Fake | `parts/Standings.tsx` | sections.test.tsx ("shows standings sorted by rating"), ladderService.test.ts ("players carry rating, wins and losses derived from the matches") | Lab adds a Deck column (not in live). |
| 66 | Your own row highlighted, "(you)" | LP | Fake | `Standings.tsx` | none (the "You" badge is not asserted) | |
| 67 | Late entrant note on the row: "Joined 2 days late · wins count 10% less" (Wager wording differs) | LP `ladderLate-` | Partial | svc `derive` (`latePct`, `daysLate` on each player) | ladderService.test.ts (values), rules.test.ts | Values are there; the row does not show them. |
| 68 | "Mod" chip on a mod's row | LP | Missing | — | none | |
| 69 | Click a player's name → profile | LP `showLadderPlayerProfile` | Fake | `Standings.tsx` link → `PlayerPage.tsx` | sections.test.tsx ("player profile shows record and match log") | See section J. |
| 70 | Winner banner on a finished ladder ("Winner" / "Tied for first" / "No winner", the winner line) | LP `_WinnerBanner` | Partial | rules.ts `ladderResult` | rules.test.ts (places and winner line) | Lab shows only "This ladder has ended; the standings are final." |
| 71 | Skeletons while players and matches load | LP | Not applicable | — | none | Local data. |
| **G** | **Elo, points, wager and what counts (the scoring engine)** | | | | | |
| 72 | Elo: start 1500, K 32, exact numbers replayed oldest first | LS `ladderStandings` | Real | rules.ts `ladderOutcome` | rules.test.ts ("standings: Elo", 3 tests) | Pure logic, faithfully ported. Checked line by line against LS and `LR.ts`. |
| 73 | Points: 3 per win | LS | Real | rules.ts | rules.test.ts ("Points: 3 for a win…") | |
| 74 | Wager: start 1000, winner takes 8% of the loser's points | LS | Real | rules.ts | rules.test.ts (2 Wager tests) | |
| 75 | Late penalty: 24-hour grace, whole days × %, capped at 90%, only with an entry deadline; Elo/Points wins gain less, Wager starts lower | LS `daysLateAt`, `latePenaltyAt` | Real | rules.ts | rules.test.ts ("late penalty" 4 tests, late Elo/Points/Wager tests) | |
| 76 | Counts: confirmed, or pending from an Arena log; never disputed or hand-entered pending | LS `counts` | Real | rules.ts `counts` | rules.test.ts ("which matches count") | |
| 77 | The same Arena match reported by both players counts once | LS | Real | rules.ts `countedMatches` | rules.test.ts ("…counts once") | |
| 78 | Weekly limit per opponent: rolling 7 days by played time; over-limit matches listed but not counted | LS `ladderOverLimit` | Real | rules.ts `overLimit` | rules.test.ts (5 tests) | |
| 79 | Order and ties: rating, then wins, then fewer games; shared places compare ratings as shown | LS, `ladder_results.dart` `ladderResult` | Real | rules.ts `byStanding`, `ladderResult` | rules.test.ts ("order and shared places") | |
| 80 | Rating display: Elo rounded, Wager "n pts", Points whole or one decimal | LS `LadderScoringText.show` | Real | rules.ts `showRating` | rules.test.ts ("showRating") | |
| 81 | Season state: play starts at the entry deadline; over when ended or past the end date; takes matches only when active, started, in season | LS `Ladder` getters | Real | rules.ts | rules.test.ts ("season helpers", 8 tests) | |
| **H** | **Recording results** | | | | | |
| 82 | "Add a match result" dialog: pick the opponent (shows their Arena name) | LP `_ReportMatchDialog` | Fake | `parts/Results.tsx` | sections.test.tsx (button present: render only); service path in social.test.tsx, ladderService.test.ts | An inline form, not a dialog. No UI test submits the form. |
| 83 | Pick the match from your synced Arena log (Direct Challenges against that opponent this season, up to 6, with deck, time, format, and why one can't be used) | LP `_logMatches`, `features/ladders/ladder_log.dart` `logMatches` | Missing | svc `ReportInput.arenaMatchId`, `playedAt` accept one | ladderService.test.ts (accepts and validates a log match id and time) | The service can take a log match, but nothing reads the player's log to find one. This is the heart of how live ladders work. |
| 84 | Enter by hand: I won / I lost, and 2–0 or 2–1 for Bo3 | LP `ladderByHand`, `ladderScore` | Partial | `Results.tsx` | ladderService.test.ts (score validation per best-of) | Winner only. On a Bo3 ladder the form always sends "2-0" (`validScores(bestOf)[0]`); a 2–1 result cannot be recorded. |
| 85 | Blocked with a reason: weekly limit reached; "Pick the match from your Arena log (this ladder requires it)" | LP `_blocked` | Fake | svc `reportMatch` | ladderService.test.ts ("checks the score per best-of, the players, the season, the weekly limit and the log rule") | Same words, shown after submitting (live disables the button first). |
| 86 | Not offered when the ladder is paused, not started, over, or has fewer than 2 players | LP, FR matches create | Fake | `Results.tsx` (`takesMatches`), svc | ladderService.test.ts, social.test.tsx (ended refuses) | |
| 87 | Server checks on a new result (reporter is the caller, opponent is another active player, winner is one of the two, score fits the best-of, status pending, ladder active and in season) | FR matches create | Partial | svc `reportMatch` | ladderService.test.ts (same test) | Browser-side only. |
| 88 | Automatic: after every sync, Direct Challenges in your log against ladder players report themselves | LP `_autoReport`, `_onSync` | Missing | — | none | |
| 89 | "Found in your Arena log" section with "Add result" for ones that failed to report | LP `ladderFound` | Missing | — | none | |
| 90 | Automatic: a pending result against you that your own log shows the same way is confirmed without a tap | LP `_autoConfirm` | Missing | — | none | The Lab's self-confirming opponents (row 97) are a different, fake thing. |
| 91 | Automatic: a result added mid-match, or that your finished log now shows differently, is taken back and added again | LP `_correct` | Missing | — | none | |
| 92 | Match facts from the log: finished or not (Arena's match result, concessions), Bo3 detection, score from the winner's side | `ladder_log.dart` `LogMatch` | Missing | — | none | The Lab's own log parser has match results, but nothing turns them into ladder matches. |
| 93 | Which log games fit a ladder format (Brawl takes Brawl and Historic Brawl, Explorer is Pioneer…) and why one doesn't fit (unfinished, wrong best-of, wrong format, before the ladder) | `ladder_log.dart` `ladderFormatTakes`, LP `logMatchProblem` | Missing | — | none | |
| **I** | **Confirmation, disputes, corrections** | | | | | |
| 94 | "Confirm your results" section: Confirm → "Confirmed. The standings are updated." | LP `ladderToConfirm`, FR matches update | Partial | svc `confirm` | ladderService.test.ts ("confirming a pending result against you makes it count") | Service only. The Lab shows "Waiting for you" on the match but offers no button. |
| 95 | "Different result": enter the result you saw (who won, 2–0/2–1); agreeing entries confirm, different ones dispute | LP `_enterResult`, `_EditMatchDialog(player)`, LS `entered` | Partial | svc `enterResult`, rules.ts `entered` | rules.test.ts ("entered results…" 3 tests), ladderService.test.ts ("entering the same result as the other player settles a dispute") | Service only. |
| 96 | "Results to sort out": both entries side by side, "Agree with theirs", "Change mine", "Ask a mod" ("Sent to the ladder's mods"), "Raised to the mods by X" | LP `_disputeTile`, `ladder_match_note.dart` `ladderEntriesLine` | Partial | svc `enterResult`, `raiseToMods`, rules.ts `resultBy` | ladderService.test.ts (dispute and settle); `raiseToMods` has no test | Service only. No "X says … · Y says …" line in the Lab. |
| 97 | Lab-only stand-in: made-up opponents confirm your result by themselves after 2 seconds (also after a reload) | — | Not applicable | svc `autoConfirm` | ladderService.test.ts ("a made-up opponent confirms your result after a short delay", "…after a reload") | Exists because there is no second player. Must go at the swap. |
| 98 | Organizer/mod "Disputed matches" list (raised ones first): "Throw out", "Count X's", "Count Y's" | LP `ladderManage` | Partial | svc `confirm` (mod), `editMatch`, `deleteMatch` | ladderService.test.ts ("a mod corrects a result… or deletes it; a player can't edit", "disputing it leaves it out; only the opponent decides a pending one") | Service only. |
| 99 | Organizer/mod corrects any match (pencil): who won, score, or "Remove match"; shows as "Corrected by a mod" | LP `_editMatch`, `_EditMatchDialog`, FR | Partial | svc `editMatch`, `deleteMatch` | ladderService.test.ts (same); ladders.test.tsx (label "Corrected by a mod") | Service only. |
| 100 | The reporter can delete their own result | FR matches delete | Partial | svc `deleteMatch` | none for the reporter's own path | Service only. |
| 101 | Permission rules for each of those writes (only the opponent decides a pending one; reporter changes theirs only once disputed; only the two players raise; only those who run it edit) | FR matches update (4 rules) | Partial | svc | ladderService.test.ts | Same decisions, browser-side only. |
| **J** | **Matches list, why a match counts, write-ups, player profile** | | | | | |
| 102 | "Matches" panel: every ladder match (latest 50, each Arena match once), "A beat B", score chip, status icon, time; new results slide in | LP `_MatchRow` | Partial | `parts/YourMatches.tsx` | sections.test.tsx ("lists your matches with no notes") | Lab lists only your own matches, as "A vs B" with Win/Loss, no score. Other players' matches are visible only on their player page. |
| 103 | Why a match counts or not, as a row label (Confirmed / Counted from the Arena log / Waiting for X / Disputed / Over the weekly limit / Corrected by a mod / X isn't approved yet / X left the ladder) | `ladder_match_note.dart` `ladderMatchNote` | Partial | `parts/matchLabel.ts`, rules.ts `matchStatus` | ladders.test.tsx ("says why a match counts or not"), rules.test.ts ("matchStatus…") | Five short labels. Missing: "not approved yet" and "left the ladder" labels, and confirmed matches say nothing. |
| 104 | The full reason in sentences, on hover and at the top of the match popout ("Counts toward the standings" / "Doesn't count yet" / "Doesn't count") | `ladder_match_note.dart`, LP `_NoteTooltip`, `_NotePanel` | Missing | — | none | |
| 105 | "From your Arena log, not added": matches against ladder players that were not added, each with why (not finished, not a Direct Challenge, wrong best-of, wrong format, before the ladder, before/after the season), with a popout | `ladder_match_note.dart` `logMatchNote`, LP `_NotAddedRow` | Missing | — | none | |
| 106 | Match write-up (rundown) saved with a log-picked ladder match and opened by anyone on the ladder: headline, one line per game, "What decided it", each player's side (did, went wrong, advice), deck, time | LP `_RundownDialog`, `ladder_log.dart` `rundown`, `core/analysis/match_report.dart`, FR `validRundown` | Missing | — | none | The Lab has a match write-up for your own games (`src/core/analysis/matchReport.ts`, tested in `matchReport.test.ts`) on the Match page, but nothing attaches one to a ladder match or shares it with the other players. |
| 107 | "This result was entered by hand, so there's no game-by-game rundown" | LP | Missing | — | none | |
| 108 | Player profile: place "n of m", record, win rate, rating | `features/ladders/ladder_player_profile.dart` | Partial | `src/features/ladders/PlayerPage.tsx` | sections.test.tsx ("player profile shows record and match log") | Lab shows record, rating and a match count. No place, no win rate. Lab's "Matches" figure and log include matches that don't count. |
| 109 | Profile: "Against you: W–L" | `ladder_player_profile.dart` | Missing | — | none | |
| 110 | Profile: Discord name with copy button, or "No Discord name added" | `ladder_player_profile.dart` | Missing | — | none | `discord` exists on the Lab model but is never set or shown. |
| 111 | Profile: latest 5 counted matches ("Beat X 2–1") | `ladder_player_profile.dart` | Partial | `PlayerPage.tsx` | sections.test.tsx (list present: render only) | Lab lists all their matches, Win/Loss vs name and date, no score. |
| 112 | Profile: "Full profile" button to their shared page, kept in step with their Sharing setting; "has not shared a full profile" | `ladder_player_profile.dart`, LP `_syncMyCard`, LS `setPlayerCard`, FR | Missing | — | none | `shareId` exists on the Lab model but is never set. |
| **K** | **Organizer and moderator tools** | | | | | |
| 113 | "Run this ladder" panel visible only to the owner, mods and admins | LP `ladderManage` | Fake | `parts/Manage.tsx`, `parts/useRunsLadder.ts` | sections.test.tsx ("only the organizer and mods manage a ladder; players record results") | |
| 114 | Start season (confirm dialog with the player count; "Season started. Matches count now."), also from the banner | LP `_startSeason` | Partial | svc `startSeason` | ladderService.test.ts ("start season" test) | Service only. |
| 115 | Pause / Resume ("Paused." / "Running again."); a paused ladder takes no results | LP, FR | Partial | svc `setStatus` | rules.test.ts ("takesMatches: active…") | Service accepts 'paused' but no button; no test pauses through the service. |
| 116 | End season (confirm "The standings freeze and no more results can be added", then back to the list: "Find it under Past ladders") | LP `ladderEnd` | Fake | `Manage.tsx` | sections.test.tsx (button visible to the organizer only: render only); service in social.test.tsx | No UI test clicks End. The Lab also lets you end a ladder and stays on the page. |
| 117 | A ladder past its end date ends by itself | LS `isOver` | Real | rules.ts `isOver` | rules.test.ts ("isOver: ended, or past the end date") | |
| 118 | Lock / unlock entries chip ("Locked: no new players") | LP `ladderLock`, FR | Partial | svc `setLocked` | ladderService.test.ts (mods), `src/features/account/account.test.tsx` (uses it) | Service only. |
| 119 | Make a player a mod / remove as mod (owner or admin only, up to 20) | LP `onToggleMod`, FR | Partial | svc `setMods` | ladderService.test.ts ("a mod runs it but can't pick mods or delete it") | Service only. |
| 120 | Delete ladder from its page (owner or admin; confirm; removes matches, decklists, players, then the ladder) | LP `ladderDelete`, LS `deleteLadder` | Partial | svc `deleteLadder` | ladderService.test.ts, sections.test.tsx ("a ladder deleted while open shows Ladder not found") | Service only. The "not found" page is a good Lab touch. |
| 121 | Admin makes a player an Organizer (Admin › Registered chip: "They can create ladders now.") | `features/admin/all_accounts.dart` `OrganizerChip`, LS `setOrganizer`, FR `organizers` | Missing | — | none | See row 16. |
| 122 | Admins can run every ladder | LP `canManage`, FR `isAdmin` | Fake | svc `admin()`, `useRunsLadder.ts` | ladderService.test.ts ("admins are exempt…") | |
| **L** | **Ready to play** | | | | | |
| 123 | Dashboard button "Ready to play": pick format (Any + 6), Best of 1 / 3 / Either, optional note (80) | `features/dashboard/ready_to_play_button.dart`, `core/services/ready_to_play.dart` | Fake | `src/features/social/ReadyToPlay.tsx`, social `LocalReadyService` | social.test.tsx ("the Ladders page button shows you as ready", note focus test) | The Lab moved it to the Ladders page on purpose. Nothing is posted anywhere. |
| 124 | Brawl formats force Best of 1 ("Brawl is best of 1 on Arena.") | `ready_to_play.dart` `readyBo1Only`, `readyToPlay.ts` `BO1_ONLY` | Fake | social `readyBo1Only`, `ReadyToPlay.tsx` | social.test.tsx ("lasts an hour and keeps Brawl to Bo1") | |
| 125 | Posts to Discord #looking-for-games: bold title, name, Discord name, "Looking until <time>", note, how to reach them | `functions/src/readyToPlay.ts` `readyMessage`, IDX `readyToPlay` | Missing | — | none | The whole point of the live feature. Server-side. |
| 126 | Lasts an hour; button reads "Looking" with the time left | `ready_to_play_button.dart`, `READY_MINUTES` | Fake | social `LocalReadyService.state` | social.test.tsx ("lasts an hour…") | Lab shows "Ready · format · Bo", no time left. Lab state is in memory only and is lost on reload (live keeps the post on the device). |
| 127 | "Found a game": the Discord post is crossed out ("~~title~~ X found a game.") | `ready_to_play_button.dart`, `readyToPlay.ts` `foundMessage` | Fake | `ReadyToPlay.tsx` "Not ready any more" | none | Lab clears the local flag only. |
| 128 | Limits: one post per player per 15 minutes ("You can post again in…"), 40 posts an hour site-wide ("Lots of players are posting right now") | `readyToPlay.ts` `COOLDOWN_MINUTES`, `SITE_HOURLY_CAP` | Missing | — | none | Server-side. |
| 129 | Note safety: links stripped, blocked words refused ("Please keep the note friendly."), Discord markdown escaped, mentions never ping, name masked | `readyToPlay.ts` `parseReadyRequest`, `escapeDiscord`, `functions/src/wordlist.ts` | Missing | — | none | The Lab has no word list anywhere in `src` (grep). |
| 130 | "Posts as NAME · Discord X" / "Add your Discord name in Settings" line; remembers your last format and Bo | `ready_to_play_button.dart` | Missing | — | none | |
| 131 | "Not switched on yet" when the webhook secret is missing; "Couldn't reach Discord" | `readyToPlay.ts` `ReadyUnavailable` | Not applicable | — | none | No server in the Lab. |
| 132 | Per-ladder Ready switch on your own standings row: on for an hour, "Ready · 42m · Stop" | LP `_ReadyButton`, `_toggleReady`, LS `setReady`, FR `readyUntil` (≤65 min, active players, ladder not ended) | Partial | svc `setReady` (`parts/ReadyToPlay.tsx` returns null) | ladderService.test.ts ("ready to play lasts an hour and switches off") | Service only; the ladder page part is an empty stub with a TODO. |
| 133 | Turning it on also posts the ladder's details to #looking-for-games (ladder name, format now, Bo, ranking, link; active players only); turning it off crosses the post out; toasts for posted / cooldown / busy | LP `_toggleReady`, `readyToPlay.ts` `ladderContext` | Missing | — | none | |
| 134 | Turns off by itself once you've played a ladder match since switching it on (and crosses out the Discord post) | LP `playedSinceReady`, LS | Missing | — | none | Not in the Lab rules. |
| 135 | Green dot on ready players' rows, with "Ready to play · Discord name" | LP `ReadyDot`, `_StandingRow` | Missing | — | none | |
| 136 | "n players are ready to play now" box on the ladder: name, Discord name with copy button, time left; repaints every minute | LP `_ReadyNow`, `_tickWhileReady` | Missing | social `others()` shows made-up names instead | none | The Lab's "Friends ready now" list is two invented names (`appServices.tsx` `FRIENDS_READY`) and says so on screen. Live has no "friends" list; it is the players on a ladder. |
| 137 | "Post in Discord" note text for a ladder | LP `discordReadyNote` | Missing | — | none | Uncertain whether the live UI still uses it (only the definition was found in `ladders_page.dart`). |
| **M** | **Discord posts and their lifecycle** | | | | | |
| 138 | New ladder → post in the "ladders" channel (content line, embed with format, scoring, players, season, entry, rules, link); once per ladder | IDX `ladderCreated`, `LR.ts` `postNewLadder`, `newLadderMessage` | Partial | rules.ts `newLadderMessage` | rules.test.ts ("new-ladder post: open, entry closed, closed") | The message builder is ported and tested; nothing sends it. |
| 139 | Post edited to "Entry closed" when the ladder is locked or an approve-entry ladder starts; back to open when unlocked | IDX `ladderEnded` (on every update), `LR.ts` `syncLadderPost`, `ladderPostState` | Partial | rules.ts `ladderPostState` | rules.test.ts (same test) | State logic only. |
| 140 | Post edited to "Closed" when the season is over | `LR.ts` `closeLadderPost` | Partial | rules.ts | rules.test.ts (same) | State logic only. |
| 141 | Season ended by the organizer → final results post in "Ladder Results": congratulations line, recap, top 10 standings, format, scoring, matches, footer; once per ladder; not posted when no match counted | IDX `ladderEnded`, `LR.ts` `postLadderResults`, `discordMessage` | Partial | rules.ts `discordMessage`, `ladderOutcome` | rules.test.ts ("results message…", "ladderOutcome…") | Builder only. Claiming (once per ladder), retry on failure and replacing an earlier post are not in the Lab. |
| 142 | Recap written by Claude from the season's facts (about a paragraph and a half; no invented facts, no "MTG"), cleaned | `LR.ts` `recapFacts`, `RECAP_SYSTEM`, `recapText` | Missing | — | none | Server-side. |
| 143 | Plain recap when the model is unavailable | `LR.ts` `fallbackRecap` | Partial | rules.ts `fallbackRecap` | rules.test.ts ("fallback recap names the winner, and says when no match counted") | Builder only. The Lab version lacks notable-match rundowns (it has no rundowns). |
| 144 | Every 15 minutes: ladders whose end date passed in the last 48 hours post results and close their post; entry deadlines that passed mark the post entry-closed | IDX `ladderResultsSweep` | Missing | — | none | Scheduled job. |
| 145 | Ladder deleted → its Discord posts (ladders channel and results) are deleted | IDX `ladderDeleted`, `LR.ts` `removeLadderPosts` | Missing | — | none | |
| 146 | Admin › Operations › "Ladders on Discord": save the two webhook URLs (validated as Discord webhooks) | `features/admin/ladder_results_card.dart`, FR `adminSettings/ladderResults` | Missing | — | none | Lab admin has no ladder or Discord controls (grep). |
| 147 | Admin "Post a ladder now": pick a ladder, "Post to ladders channel" or "Post results" again, with result toasts (posted / save a webhook first / no matches / not over / gone) | `ladder_results_card.dart`, IDX `postLadderResultsNow` | Missing | — | none | |
| 148 | Server-only records: `ladderResultsPosted`, `ladderDiscordPosts`, `readyToPlay`, `readyToPlayHours` | FR, IDX | Missing | — | none | |
| **N** | **Discord name** | | | | | |
| 149 | Settings › Discord: save your Discord username (validated, "@" stripped), Connect / Update / remove, "Join the Arena Coach Discord" | `features/settings/discord_section.dart`, LS `cleanDiscordName` | Missing | `src/features/settings/SettingsPage.tsx` has only "Join the Discord" | none | The Lab button opens a "can't do this in the Lab" notice. No Discord name field. |
| 150 | Your Discord name is copied onto your row of each ladder (and cleared when removed) so opponents can reach you | LP `_syncMyCard`, FR players update (`shareId`, `discord` only) | Missing | — | none | |
| **O** | **Public profile sharing** | | | | | |
| 151 | "Share my profile" switch (off by default) in Settings | `features/sharing/sharing_panel.dart` | Fake | `src/features/social/SharePanel.tsx`, social `LocalShareService` | social.test.tsx ("the public page shows the shared profile" turns it on in Settings) | Stored in this browser's localStorage. |
| 152 | Share button next to Sync on the dashboard opens the same panel in a sheet | `sharing_panel.dart` `ShareButton` | Missing | — | none | Lab: Settings only. |
| 153 | Your link `https://arenacoach.io/p/<22-char id>`, Copy link, Open, native "Share…" where the browser supports it | `sharing_panel.dart`, `core/sharing/page_meta_web.dart` | Fake | `SharePanel.tsx` | none for Copy or Open | Lab link is `…#/app/u/<8-char id>` and opens only in the same browser, so it cannot actually be shared. Lab id comes from `Math.random` (live: 22 secure-random characters); fine for a fake, not for the swap. No native share. |
| 154 | The link carries your invite code (a friend who joins earns you Ad-free time) | `sharing_panel.dart` `withMyInvite` | Missing | — | none | The Lab's separate Invite friends panel (`src/features/account/InviteSection.tsx`) is fake and belongs to the accounts audit. |
| 155 | "Stop sharing?" confirm; the page is deleted and a later share gets a new link | `sharing_panel.dart` `_confirmStop`, `share_service.dart` `stop` | Partial | social `stop` | social.test.tsx ("…stops with the link…") | Lab unticks with no confirm, and keeps the same id, so turning sharing back on revives the old link (live gives a new one). |
| 156 | "Reset link": new link, old one stops working | `share_service.dart` `resetLink` | Fake | `SharePanel.tsx` "New link", social `resetLink` | social.test.tsx ("a new link retires the old") | |
| 157 | "Name on your page" (40; empty = Arena name without the #tag; rejected if it fails the name check) | `sharing_panel.dart` | Partial | `SharePanel.tsx` | social.test.tsx (display name published) | Lab default is "Arena player", not your Arena name; no bad-word check. |
| 158 | What's visible: 8 switches (rank, record and win rate, monthly win rates, decks, deck lists, matchups, top cards, recent matches) | `sharing_panel.dart`, `core/sharing/share_snapshot.dart` `ShareSettings` | Partial | `SharePanel.tsx` | social.test.tsx ("publishes only what is allowed") | Lab has 2 switches: record and decks. |
| 159 | By format: a tab per format (Standard, Pioneer, Timeless, Historic, Limited, Brawl), each on/off with its own sections (12 section kinds) | `sharing_panel.dart` `_FormatShareTile`, `core/sharing/share_formats.dart` | Missing | — | none | |
| 160 | Page status under the link: "Updating…", "Up to date · last synced…", failure with Retry, "Refresh shared page" | `sharing_panel.dart` `_PageStatus` | Missing | — | none | |
| 161 | The page republishes after a sync that saved something, on a settings change and once per sign-in; written only when its content changed | `share_service.dart` `publish`, `contentHash` | Fake | `src/core/services/appServices.tsx` (publish on deck and share changes) | social.test.tsx (publish called directly) | The wiring in `appServices.tsx` itself is not tested. |
| 162 | Blocked accounts cannot publish; a blocked owner's page stops being readable | `share_service.dart` `isBlocked`, FR `publicProfiles` | Missing | — | none | |
| 163 | Snapshot never contains email, Wizards id, #tag, opponents' names; size kept under 200 KB by dropping deck lists; server validates the shape | `share_snapshot.dart`, FR `validProfile` | Partial | social `publish` | social.test.tsx (hidden sections are left out) | The Lab snapshot holds only a name, record and deck names, so there is little to leak, but there is no size cap or validation. |
| 164 | Public page `/p/<id>` with no sign-in: header (avatar, name, rank), "Synced…/Updated…" line | `features/sharing/public_profile_page.dart` | Fake | `src/features/social/PublicProfilePage.tsx` | social.test.tsx ("the public page shows the shared profile": heading and "Win rate") | Works only in the browser that shared it. |
| 165 | Page: Overview with All / Best of 1 / Best of 3 switch, match and game win rate, matches, games | `public_profile_page.dart` | Partial | `PublicProfilePage.tsx` | social.test.tsx (render only for the tiles) | Lab: win rate, record, games. No Bo1/Bo3 split, no match vs game rates. |
| 166 | Page: monthly win-rate chips (12 months, tap for detail) | `public_profile_page.dart` `_MonthChips` | Missing | — | none | |
| 167 | Page: decks most played first, expandable, per-format and Bo records, the list when shared (cards open on Scryfall), Export | `features/sharing/public_format_tabs.dart` `_DeckTile` | Partial | `PublicProfilePage.tsx` | none (no test asserts the deck list) | Lab: name, format, colors and record for up to 12 decks. No lists, no export. |
| 168 | Page: matchups and top cards; recent matches (opponent's deck type, never their name) | `public_profile_page.dart` | Missing | — | none | |
| 169 | Page: format tabs (pinned under the header on wide screens) with Limited (sets, colors, best runs) and Brawl (commanders, swings, decks) sections | `public_format_tabs.dart` | Missing | — | none | |
| 170 | Page: "This profile isn't shared." / "This profile is unavailable." | `public_profile_page.dart` | Fake | `PublicProfilePage.tsx` ("Not shared") | none | |
| 171 | Page: "Want stats like these for your own games? Track your own stats" call to action | `public_profile_page.dart` `trackYourOwn` | Missing | — | none | |
| 172 | Page sets the browser tab title and description to the player's | `public_profile_page.dart` `setPageMeta` | Missing | — | none | |
| 173 | View count: "Viewed by n people" / "No one has opened your page yet" | `sharing_panel.dart`, `share_service.dart` `loadViews` | Fake | `SharePanel.tsx` "Views: n", social `views`, `recordView` | none | Because a Lab page opens only in the owner's browser and the owner's visits are skipped, the Lab count can never rise above 0 in practice. |
| 174 | View counting rules: each person once ever (browser id, or account when signed in), never the owner, never bots, at most 20 new viewers a day per network, owner-only read | `functions/src/profileViews.ts`, IDX `recordProfileView`, `getProfileViews` | Missing | — | none | Lab counts every open (other than your own id) with no de-duplication. |
| 175 | Link preview for `/p/<id>`: personalised title ("X's Arena stats · shared via Arena Coach"), description (ranks, win rate, games, formats), falls back to the static page | `functions/src/shareMeta.ts`, `app/web/p/index.html`, `firebase.share-functions.json` | Missing | — | none | Uncertain whether this is switched on in production: the rewrites are in `firebase.share-functions.json`, and the live `firebase.json` has only a cache header for `/p/**`. |
| 176 | Preview card image `/og/p/<id>.png` (1200x630: ribbon, avatar, name, colors, rank chips, win-rate ring, games, formats), versioned URL, static fallback when the PNG renderer is absent | `shareMeta.ts` `renderCardSvg`, `functions/src/shareAssets.ts` | Missing | — | none | |
| 177 | Rules: anyone reads a profile by id, nobody lists them; only the owner writes or deletes | FR `publicProfiles` | Missing | — | none | |
| **P** | **Avatars** | | | | | |
| 178 | Avatar: initials or a built-in emblem on a color (violet, gold, or any mix of the five colors and colorless), never a photo | `features/common/avatar.dart` | Missing | — | none | No avatar anywhere in the Lab app (grep; the only hit is a landing-page preview test). |
| 179 | Avatar picker (Settings › Profile and from the dashboard header): preview, colors, styles by category; saves as you pick | `avatar.dart` `AvatarPicker`, `AvatarSetting` | Missing | — | none | |
| 180 | Avatar on the shared page and drawn on the preview card (same emblems, ink chosen for contrast, most-played color pips) | `functions/src/shareAvatar.ts`, `share_snapshot.dart` | Missing | — | none | |
| **Q** | **Dashboard and other surfaces** | | | | | |
| 181 | Dashboard Ladders tile in the header row: ladders joined, won, top 3, best finish, ladder match record for the period; hidden if never in a ladder; opens Ladders | `features/dashboard/ladder_tile.dart`, `ladder_results.dart` `summarizeLadders` | Missing | — | none | |
| 182 | Dashboard Ladders card ("Matches, ladders & rank"): your ladders in the period with place, field and record; "Open Ladders to join one" | `ladder_tile.dart` | Missing | — | none | |
| 183 | Ladders in the navigation | app shell | Real | `src/features/shell/nav.ts` | shell.test.tsx | |
| 184 | Deleting your account | `functions` `deleteAccount` | Fake | `appServices.tsx` (`ladders.reset()` on delete) | `src/features/account/account.test.tsx` ("deleting the account… resets the ladders and their saved copy") | Uncertain what live `deleteAccount` does with a player's ladder entries and shared page; not read in this audit. |
| 185 | Blocklist shared by the app and server for displayed free text (ladder names, notes, display names) | `functions/src/wordlist.ts`, `app/lib/core/safety` | Missing | — | none | No word list in the Lab `src` (grep), despite PARITY saying "Word list refuses" for Coach. |

### 2. Missing or partial in the Lab (most user-visible first)

- **Nobody else can be on your ladder.** Ladders live in one browser; other players are invented and confirm results by themselves. Invite links (`/l/<id>`), their previews and the "shared with you" banner do not exist. Everything below sits on top of this.
- **No Join, Ask to join, Leave or Cancel request button.** The service does all four and is tested; no screen calls them. No late-join warning.
- **Results cannot come from the Arena log.** No picking a log match, no automatic reporting after a sync, no automatic confirmation when both logs agree, no automatic correction, no "found in your log" or "not added, and why" lists. In live this is how most results arrive and why they count at once.
- **A best-of-3 result is always recorded as 2–0.** The form has no score choice.
- **No way to confirm or dispute a result against you**, enter a different result, agree, change yours, or ask a mod. The match just says "Waiting for you" or "Disputed: not counted".
- **Create ladder has 5 of the 16 live settings** (name, format, best of, who can join, ranking). Missing from the sheet: description, later formats, season length, max players, minimum rank, weekly limit, late penalty, log-only, decklist required, and how the season starts. Defaults differ from live (Bo1 not Bo3, log-only off not on, starts at once not "I start it").
- **No Edit ladder, Start season, Pause/Resume, Lock, mods, remove a player, correct or throw out a match, or Delete ladder** on any screen. Only "Add a player" (Lab-only) and "End ladder".
- **A player cannot see a ladder's rules, format, best-of, scoring, dates or description** on the ladder page or its card. No start countdown banner, no winner banner on a finished ladder.
- **Decklists: entirely missing** (requirement, paste and check, legality, viewing, organizer review).
- **Match write-ups on ladder matches: missing.** No rundown is saved or opened; no full "why this counts" explanation.
- **Ready to play posts nothing.** No Discord post, no "found a game" strike-through, no limits, no note screening. The per-ladder Ready switch, green dots, "ready now" box and auto-off after a match are missing; the "Friends ready now" list is invented.
- **Every Discord post is missing as a behaviour**: new ladder, entry closed, closed, results with recap, the 15-minute sweep, deletion, and the admin card to save webhooks and re-post. Four message builders are ported and tested but nothing sends them.
- **Discord name: missing** (Settings field, ladder prompts, shown on rows and profiles).
- **Public profile works only in the browser that shared it.** Two visibility switches against live's eight plus per-format tabs; no monthly chips, matchups, top cards, recent matches, deck lists, format tabs, call to action, page status or Refresh; no link previews or card image; view count cannot rise.
- **Stop sharing keeps the same link** (live retires it) and has no confirm.
- **Avatars: missing.**
- **Ladders list: no Current/Past tabs, search, format or status filters, popout, winner line, walkthrough or Discord button.**
- **Player profile lacks** place, win rate, record against you, Discord name, link to their full profile; it counts matches that don't count.
- **Dashboard Ladders tile and card: missing.**
- **Organizer role is not granted by anyone** (everyone is one); no blocked-account checks; no free-text word list.

### 3. In the Lab but untested

- `parts/Results.tsx`: no test submits the Record result form (the service underneath is tested). The always-"2-0" behaviour on Bo3 is therefore unnoticed.
- `parts/Manage.tsx` "End ladder…": tests only check the button is visible to the organizer; none clicks it or the confirm.
- `parts/Membership.tsx`: the Approve button being disabled when the ladder is full or the season has started.
- `PlayerPage.tsx` and `parts/Standings.tsx`: render only (heading, record text, list present; sort order of ratings). The "You" badge, deck column and match-log rows are not asserted.
- `LaddersPage.tsx`: your place and record on a card are not asserted.
- svc `raiseToMods`, the reporter deleting their own result, pausing through `setStatus('paused')`, and a mod trying to remove the owner have no test.
- `SharePanel.tsx`: Copy link, Open my page, New link button, the Views figure and the two visibility checkboxes are not exercised through the UI (the service is).
- `PublicProfilePage.tsx`: the deck list, the "Not shared" state and `recordView` on open.
- social `LocalShareService.views`/`recordView`: no test at all.
- `ReadyToPlay.tsx`: "Not ready any more", "Update", and the Friends list.
- `appServices.tsx`: the wiring that republishes the shared page when games or settings change.

### 4. PARITY.md is wrong or silent about

- **"Ladders: standings, notes — Real (in memory)" is wrong twice.** By PARITY's own definitions this is Fake (a stand-in service with made-up players), and it is no longer in memory: it is saved to localStorage (`acl-ladders-v1`).
- **"notes … Per-match notes removed on purpose" misdescribes live.** Live has no notes a player types. Its "notes" are the why-it-counts verdict on every match and the game-by-game write-up from the log. The Lab keeps a five-label version of the first and has none of the second.
- **"Create a ladder, add players, record results (Elo), end — Real (in memory)" overstates it.** Create has 5 of the 16 live settings; "add players" is a Lab invention (live players join themselves); results are winner-only and never from the log; and "Live: invite links, Discord results posting" hides everything in section 2.
- **"Ready to play — Fake; Friends ready are made up" misses that live has no friends list.** Live posts to Discord #looking-for-games and has a per-ladder ready flag; the Lab does neither.
- **"Share my profile — Real (this browser)" should be Fake.** A link that opens only in the sharer's own browser shares nothing. It also omits that live has 8 visibility switches, per-format tabs, view-count rules and avatars.
- **Silent about:** joining and leaving; join-by-link and the shared banner; ladder link previews and card images (`ladderMeta.ts`); decklists; results from the Arena log and the three automatic behaviours; confirmation and disputes; mod tools (start, pause, lock, mods, remove, correct, delete); late-join warning; house rules and start countdown; winner lines; the Ladders list's tabs, search and filters; the walkthrough; the Discord name; every Discord post other than "results" (new ladder, entry closed, closed, recap, sweep, delete, admin re-post and webhooks); the Organizer role in Admin; the dashboard Ladders tile and card; avatars; profile view counting; link previews for shared profiles; blocked accounts; the free-text word list.
- **"Making the Lab real" step 5** ("ShareService, ReadyService, AdminService, ladders → the existing functions and collections") reads as a wiring job. For ladders it is mostly a screen-building job first: most live ladder actions have no Lab screen to wire.

### 5. Lab-only features (brief)

- Real URLs for a ladder and a player (`/app/ladders/<id>`, `/players/<id>`), and a "Ladder not found" page with a way back when one is deleted while open.
- A "Season" label on each ladder ("Season 4").
- A Deck column (name and colors) in the standings and on the player page.
- "Add a player" by name, and made-up opponents who confirm after 2 seconds (stand-ins to remove at the swap).
- Ready to play on the Ladders page instead of the Dashboard, with a made-up "Friends ready now" list.
- Demo ladders (Friday Night League, Office Ladder, Summer Wager Cup) and reset with account deletion.
- Saved-ladder integrity check: a broken or old saved copy falls back to the demo ladders (tested).

---

# Part 4: accounts-billing-coach-admin

## Audit 4: accounts, money, Coach, admin and the site around the app

Read-only audit, 2026-12-02. Live = `/home/user/mtgArenaCoach` (Flutter + Firebase). Lab = `/home/user/arenacoachlab` (React/Vite, commit acc6b28).

Headline: the Lab has **no backend dependency at all** (`package.json` has no Firebase, RevenueCat or Anthropic SDK; `functions/` does not exist). Every service in this area is a local stand-in. So no row below is "Real" in the sense of "works against the live backend"; "Real" is used only where the behaviour is complete without a server (theme, local reset, footer text).

Lab service interfaces (`src/core/services`), real vs fake, for this area:

| Interface | Implementation(s) | Real? |
|---|---|---|
| `AuthService` | `LocalAuthService` (localStorage) | Fake only |
| `SubscriptionService` | `LocalSubscriptionService` (localStorage, + Lab tester switch) | Fake only |
| `CoachService` | `FakeCoachService` (canned regex topics) | Fake only |
| `SupportService` | `FakeSupportService` (canned regex answers) | Fake only |
| `AdminService` | `FakeAdminService` (seeded made-up data) | Fake only |
| `ReadyService` / `ShareService` | `LocalReadyService` / `LocalShareService` | Fake only (other areas) |
| `SettingsStore` | `LocalSettingsStore` (localStorage) | Real (per-device, as live) |
| Coach quota (`CoachUsage`, `coachAllowance` in `core/coachQuota.ts`) | localStorage counters | Rules real, counts local and client-trusted |

Test evidence key: file name = a test that exercises the behaviour; "render only" = only mounted; "none" = no test found.

### 1. Feature table

### 1a. Sign-in, session, account

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Login is required: signed-out users see only the login page (no guest mode) | app/lib/app.dart (`_Root`), core/services/auth_service.dart | Partial | src/features/account/AccountPage.tsx, src/routes.tsx | none | Lab is the opposite: everything open signed out, plus "Continue as guest". Live has no anonymous sign-in anywhere (no `signInAnonymously` call). Product decision needed. |
| Email + password sign-in | features/auth/login_page.dart, auth_service.dart | Fake | accountService.ts `LocalAuthService.signIn`, AccountPage.tsx | account.test.tsx | Password "hash" kept in localStorage; nothing leaves the browser. |
| Create account: email, password (8+), confirm password field | login_page.dart | Fake | AccountPage.tsx, accountService.ts | account.test.tsx (validation, duplicate, UI sign-up) | Lab has no "Confirm password" field. |
| Verification email sent on account creation | auth_service.dart `createAccount` | Missing | - | none | Matters: admin and Free Users checks need a verified email. |
| Forgot password: reset mode, "Check <email> for a link" | login_page.dart, auth_service.dart | Fake | AccountPage.tsx ("In the live app this would email…") | none | Validates the address only. |
| Continue with Google (popup; redirect fallback when the popup is blocked, finished on next start) | auth_service.dart `_provider`, `finishRedirectSignIn`; bootstrap.dart | Fake | accountService.ts `signInWithGoogle` | none | Always signs in the same fixed made-up user. |
| Continue with Apple (Apple devices; web behind `APPLE_SIGN_IN_WEB`) | auth_service.dart, app_config.dart | Missing | - | none | PARITY says "Apple not shown". On web live it is flag-gated too. |
| Wrong-password hint that a Google-made account has no password | login_page.dart (`googleOnlyHint`) | Missing | - | none | |
| Firebase error codes mapped to readable messages | auth_service.dart `authErrorMessage` | Fake | accountService.ts `AuthError` | account.test.tsx | Only 4 local messages. |
| Show/hide password toggle, autofill hints | login_page.dart | Partial | AccountPage.tsx | none | autoComplete attributes yes; no show/hide. |
| "By continuing you agree to the Terms and Privacy Policy" links on login | login_page.dart | Missing | - | none | Lab has no legal pages to link to. |
| "A friend invited you…" note on login when the device holds a pending invite code | login_page.dart, core/billing/referrals.dart | Missing | - | none | |
| Offline/demo-mode notice on login when Firebase is unavailable (app falls back to in-memory services) | bootstrap.dart, login_page.dart | Not applicable | - | none | Lab is always local. Becomes relevant once a real backend is wired. |
| Profile doc written on sign-in (`users/{uid}`: displayName, createdAt, referredBy on first write) | auth_service.dart `_afterSignIn` | Missing | - | none | |
| Settings › Account: who is signed in and with which providers; "Use the same login on your PC, Mac, phone and the web" | features/settings/settings_page.dart `AccountSection` | Partial | AccountPage.tsx `SignedIn` | account.test.tsx (top bar shows email) | No provider list. |
| Change password (emails a reset link) | settings_page.dart | Missing | - | none | |
| Set a password on a Google/Apple account (re-auth then link; dialog with confirm) | settings_page.dart `SetPasswordDialog`, auth_service.dart `setPassword` | Missing | - | none | This is the live app's only account linking. |
| "Guest creates an account and keeps the uid" | (not in live) | Not applicable | accountService.ts | account.test.tsx | Lab-only; live has no anonymous accounts. |
| Admin access check tile (signed in with, email verified, on Admins list, in Free Users) | settings_page.dart `_AdminAccessTile`, admin_service.dart | Missing | - | none | Lab shows "Role: Admin" only. |
| Sign out (presence entry removed first) | settings_page.dart, auth_service.dart, bootstrap.dart | Fake | AccountPage.tsx | account.test.tsx (service level) | |
| Auto sign-out after 24 h with no interaction, with a message on the login page | core/services/inactivity.dart, app.dart | Missing | - | none | PARITY silent. |
| Admin "Sign out on all devices" (`users/{uid}.forceSignOutAt`), player sees "You were signed out" | inactivity.dart, features/admin/online_now.dart, firestore.rules | Missing | - | none | |
| Delete account: confirm dialog warning it does not cancel a subscription; server deletes `users/{uid}` tree, presence, billingCustomers, analyticsDays, then the Auth user | settings_page.dart, functions/src/account.ts, index.ts `deleteAccount` | Fake | AccountPage.tsx (type DELETE), accountService.ts, appServices.tsx `onDelete` | account.test.tsx (service + ladders reset); UI flow none | Lab deletes local data only and has no subscription warning. |
| Reset synced data: dialog listing what goes/stays, type RESET, progress, Retry resumes | features/settings/reset_data.dart | Partial | src/features/settings/SettingsPage.tsx (Reset data) | services2.test.ts (repo/settings reset only); UI none | Lab: simple confirm; also resets settings and ladders, which live keeps. |
| Blocked-account page (title, reason, "Email support", Sign out / Back to sign in); live listener on `blocked/{uid}` signs the player out within seconds; disabled sign-in routed to the same page | features/auth/blocked_page.dart, core/services/blocked_users.dart, app.dart | Missing | - | none | Lab's admin "Block" flips a flag on made-up accounts; nothing happens to a blocked user. |
| Blocked accounts cannot write decks/syncs/tickets/exports or ask Coach/support/ready-to-play | firestore.rules `isBlocked()`, index.ts `assertNotBlocked` | Missing | - | none | |
| Splash held until auth state known; tutorial shown once per account (`tutorialSeenAt`) | app.dart `_Root`, user_profile.dart | Partial | src/features/tutorial/TutorialPage.tsx | shell.test.tsx (heading only: render only) | Lab has a static tutorial page; no first-run gating. Owned mainly by another area. |

### 1b. Settings (every setting)

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Theme: Dark / Light / System | settings_page.dart `ThemeModeSection`, settings_store.dart | Partial | SettingsPage.tsx, hooks/useTheme.ts, shell/AppShell.tsx | shell.test.tsx, routes.test.tsx, useTheme.test.tsx | No "System" option. |
| Highlight clickable items switch | settings_page.dart | Missing | - | none | |
| Display size (Auto / fixed sizes), text scale clamp 1.3x | settings_page.dart `DisplaySizeTile`, app.dart | Missing | - | none | |
| Reset navigation order (long-press drag to reorder nav; saved to account) | settings_page.dart, features/home/nav_order.dart | Missing | - | none | Nav owned by another area; listed because the setting lives here. |
| Seasons: "My season starts on" day 1–28 | settings_page.dart `SeasonSection` | Missing | - | none | |
| Profile: avatar (initials or emblem on a color) | settings_page.dart, user_profile.dart | Missing | - | none | Owned by sharing/profile area; noted by name. |
| Discord: save Discord username (validated), "Join the Arena Coach Discord" | features/settings/discord_section.dart | Partial | SettingsPage.tsx ("Join the Discord" → NotInLab) | none | Username field missing; button is a stub. |
| Plan section: "Your plan: X", See plans, Admin (sandbox) note, trial time left, Manage subscription, Refresh my plan | features/settings/plan_section.dart | Partial | SettingsPage.tsx (Plan), PlansPage.tsx | account.test.tsx (labels at service level) | No Manage subscription (portal), no trial countdown in Settings. |
| Invite friends panel (see 1d) | features/settings/invite_section.dart | Fake | src/features/account/InviteSection.tsx | none | |
| Log folder, auto-sync switch, Synced from, Sharing | settings_page.dart | (other areas) | SettingsPage.tsx | - | Named only: owned by sync/sharing audits. |
| Get support section (see 1g) | features/settings/support_section.dart | Partial | SettingsPage.tsx, SupportChat.tsx | SupportChat.test.tsx | |
| Your data › Export my data tile → Export page | plan_section.dart `ExportDataTile` | Missing | - | none | Lab has Export in the nav instead; minor. |
| About: version + build sha, Privacy Policy, Privacy choices (Do Not Sell), Terms of Use, Open-source licenses, Fan Content disclaimer | settings_page.dart `_AboutSection`, app_config.dart | Partial | AppShell.tsx footer (disclaimer only) | landing.test.ts (notice on landing); app footer none | No version label, no legal links, no licenses page. |
| Unread-support dot on Settings / "Get support" | settings_page.dart `_badged`, features/home/sections.dart | Missing | - | none | |
| Settings deep link scrolls to a section | features/home/sections.dart (`SectionFocus`) | Real | SettingsPage.tsx (hash) | none | |
| Lab tester "everything included" switch | (not in live) | Not applicable | SettingsPage.tsx, settingsStore.ts | account.test.tsx | Lab-only; on by default; must be removed before launch (PARITY step 7). |

### 1c. Plans, prices, entitlements, purchase

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Catalogue: Ad-free $1.99/mo, Limited Overlay $9.99/mo, AI Coach $19.99/mo, All access yearly $149, Data export $1.99 (ids `mtgac_*`) | core/billing/products.dart, functions/src/entitlements.ts | Partial | src/core/billing/products.ts | account.test.tsx (legacy plans honored), previews.test.ts (prices on landing) | Same ids kept as "legacy" and hidden. Lab changes their entitlements (Coach/Overlay/All access also grant `pro`; All access grants overlay) and sells four NEW products (`mtgac_pro_*`, `mtgac_procoach_*`) that do not exist in RevenueCat, the webhook's `PRODUCT_ENTITLEMENTS`, or the rules. |
| Entitlements ad_free, limited_overlay, coach, export_pack (+ retired pro) | products.dart, entitlements.ts | Partial | products.ts | account.test.tsx | Lab keeps `pro` as an internal id for the Pro plan family (Coach allowance only since 2026-12-03); it gates nothing outside the AI tools. New entitlement id needed in RevenueCat (`docs/BACKEND.md`). |
| "Every stat and analysis is free"; only Coach volume, ads, exports and the overlay are paid | subscription_service.dart `hasFeature`, paywall_page.dart | Done | core/billing/tiers.ts | billing.test.ts, AnalysisPage.test.tsx ("free plan"), ReplayView.test.tsx | **Resolved (owner, 2026-12-03):** every Analysis tab and every replay is free in the Lab too; only Coach volume, the overlay beyond pick 1, the deck tracker beyond the event's first game and Export are paid (and ads, removable). |
| Plans page: headline, current plan, featured All access yearly ("Best value", monthly equivalent), AI Coach monthly card, greyed products not on sale | features/coach/paywall_page.dart | Fake | src/features/account/PlansPage.tsx | account.test.tsx (cards, yearly toggle, buy Pro) | Different plans and layout. |
| Purchase through RevenueCat Web SDK checkout (Stripe); fallback Web Purchase Link with `app_user_id`; cancel handling; thank-you toasts | paywall_page.dart, core/billing/revenuecat*.dart, app/web/revenuecat.js, subscription_service.dart `purchase` | Fake | accountService.ts `purchase` | account.test.tsx | Grants instantly, no charge, no checkout. |
| "I've purchased: refresh my plan" / Settings "Refresh my plan" (re-reads RevenueCat + `users/{uid}`) | paywall_page.dart, plan_section.dart | Fake | PlansPage.tsx "Restore purchases" | none | Re-reads localStorage. |
| Manage or cancel subscription (RevenueCat customer portal / managementURL) | paywall_page.dart, subscription_service.dart `manageUrl` | Fake | PlansPage.tsx Cancel buttons | account.test.tsx (service cancel) | Instant local cancel; live keeps access to period end via expiry dates. |
| Auto-renew disclosure text + Terms / Privacy links on the paywall | paywall_page.dart | Missing | - | none | Lab shows a "charges nothing" Lab note instead. |
| 3-day trial, once per account (server start time, rules refuse a second, capped at 3 days): no ads, Coach 20/day, 1 export | paywall_page.dart `TrialCard`, billing_store.dart, firestore.rules `validNewTrial` | Fake | accountService.ts `startTrial`, PlansPage.tsx | account.test.tsx | Lab trial also unlocks Pro + overlay; live trial does not include the overlay. Lab trial needs no purchase history check beyond local. |
| Trial card states: start / time left / ended | paywall_page.dart | Partial | PlansPage.tsx | none | Lab shows end date in header; no "ended" state. |
| Remove ads strip under the page bar ("Remove ads · $1.99/mo") and Remove ads sheet (only place Ad-free is sold) | features/common/page_bar.dart, paywall_page.dart `RemoveAdsSheet` | Partial | account/AdSlot.tsx (link "Go Ad-free for $1.99 a month") | none | Link leads to Plans, where Ad-free is NOT offered (legacy, hidden). Dead offer. |
| Paid UI hidden for "Free Users" (complimentary list): no prices, trial, Remove ads, paywalls; plan label "Complimentary" | subscription_service.dart `offersPurchases`, billing_store.dart `isFreeUser`, plan_section.dart, paywall_page.dart `_Complimentary` | Missing | accountService.ts (`offersPurchases` = signed in) | none | Lab's `offersPurchases` means something different (signed-in). No complimentary list. Closest analogue is admins getting everything, which live explicitly does NOT do. |
| Admins pay like everyone (no free entitlements); sandbox key kept for testing | subscription_service.dart | Partial | accountService.ts `entitlements()` | none | Lab gives admins every entitlement: opposite of live. |
| Launch switches: NEW_PRICING, COACH_ON, BILLING_WEBHOOK (products show "Not available yet" until on); "Plans can't be bought right now" note | app_config.dart, subscription_service.dart, paywall_page.dart | Missing | src/core/config.ts (only `siteMoved`) | none | |
| Entitlements read from RevenueCat customer info AND the `users/{uid}` mirror, with expiry, will-renew, billing issue | core/billing/account_state.dart | Fake | accountService.ts | account.test.tsx | Product list in localStorage; no expiry dates. |
| RevenueCat webhook: auth header check (constant time), 503 if secret unset, mirrors each entitlement to `users/{uid}`, idempotent credit grants per event id, handles aliases/anonymous ids, sandbox flag | functions/src/entitlements.ts, firestoreStore.ts `FirestoreEntitlementStore`, index.ts `revenuecatWebhook` | Missing | - | none | Stays in the live repo; needs new product ids added if Lab plans ship. |
| Export credits: purchased (+1 per Data export), yearly allowance (50, reset on renewal), trial's one; spent trial → yearly → purchased in a rules-checked transaction with an export record; past exports list | account_state.dart `ExportCredits`, billing_store.dart `recordExport`, firestore.rules `spendsExportCredit` | Fake | accountService.ts `useExportCredit`, features/export/ExportPage.tsx | account.test.tsx (credit count/use) | One local counter; Pro grants 2/month or 24/year (new numbers); no export history. Export page owned by another area. |
| Plan label ("Ad-free · AI Coach", "Trial", "Free", "Complimentary") | account_state.dart `planLabel` | Fake | accountService.ts `planLabel` | account.test.tsx | |
| "Email me updates" opt-in for a product not yet on sale (`notifyMe`) | subscription_service.dart, billing_store.dart | Missing | - | none | Uncertain where it is surfaced in the live UI (Overlay page, other area). |
| Server-only and guarded billing fields in rules (client cannot write isCoach, credits, trial twice, forceSignOutAt, referredBy) | firestore.rules `protectedUserFields` | Missing | - | none | No rules in the Lab; all plan state is client-editable localStorage. |

### 1d. Invite friends (referrals)

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Personal 8-char code created once (`referralCodes/{code}`), link `https://arenacoach.io/?ref=CODE` | core/billing/referrals.dart, subscription_service.dart, billing_store.dart | Fake | InviteSection.tsx, accountService.ts `referralCode` | none | Code derived from uid; link points at the Lab origin. |
| Copy link, native Share…, "Your shared profile and ladder links carry your invite too" | features/settings/invite_section.dart | Partial | InviteSection.tsx | none | Copy only. |
| Landing captures `?ref=` into device storage; sign-up writes `referredBy` once | app/web/site.js, auth_service.dart | Missing | - | none | Lab landing ignores `?ref`. |
| Friend's first synced games claim the reward once per Arena account (`referrals/{uid}` + `referralArena/{id}` batch, rules-checked) | subscription_service.dart `_onUserDoc`, firestore.rules Referrals | Missing | - | none | |
| A week of Ad-free per friend, stacking, capped ~6 months ahead; status line | referrals.dart `referralAdFreeUntil`, invite_section.dart | Fake | accountService.ts (`adFreeUntil` honored), InviteSection.tsx | none | Nothing ever sets `adFreeUntil` or `friendsJoined`; no stacking logic. |

### 1e. Ads

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Ad slots: dashboard-banner, page-bottom (dashboard), activity-inline (every 10th game) at IAB sizes | features/common/ad_slot.dart, dashboard_sections.dart, games_activity.dart | Fake | account/AdSlot.tsx (dashboard, coach) | account.test.tsx (ad shown to free user on dashboard) | House-ad placeholder. Placements differ (Lab: dashboard + under Coach chat). |
| Real AdSense fill only when publisher id + slot unit configured; script never loads otherwise; ads.txt generated at build | ad_slot.dart, app/web/adsense.js, app/tool/build_web.sh, app_config.dart | Missing | - | none | REVENUECAT_SETUP.md §10 says ads are "not in this release", so live shows none today either. |
| No ads / no ad script for Ad-free, trial, All access, AI Coach subscribers, Free Users | subscription_service.dart `showAds`, `loadAdScripts` | Partial | AdSlot.tsx (`has('ad_free')`) | account.test.tsx (buying Pro grants ad_free; hiding not asserted in UI) | Lab: legacy AI Coach monthly holders would still see ads (live hides them for coach). |
| Coach interstitial ad with each question for players without Ad-free/AI Coach (countdown, "Show my answer") | features/coach/coach_ad.dart, coach_page.dart | Missing | - | none | Live is itself a placeholder. |
| Admin-only dashed ad placeholders in dev builds | ad_slot.dart | Not applicable | - | none | Dev tooling. |
| Privacy choices: Do Not Sell/Share opt-out stored per browser, Global Privacy Control honored, non-personalized ads requested; EEA consent via Google's message | app/web/ad-choices.js, privacy-choices.html | Missing | - | none | Required before any real ads. |

### 1f. Coach

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Ask the Coach: question answered by Claude (Opus, high effort, 16k tokens) via `askCoach` | functions/src/coach.ts, index.ts, core/services/coach_service.dart | Fake | src/core/services/coachService.ts `FakeCoachService` | CoachPage.test.tsx, services.test.ts | Canned regex answers. |
| Sign-in required to ask | coach.ts `requireUid` | Partial | CoachPage.tsx (auto guest) | CoachQuota.test.tsx | Lab silently creates a guest on first question. |
| Deck selector / "General question"; deck context = decklist, sideboard, recent 20 matches (5 with app-built summary) | features/coach/coach_page.dart, functions/src/prompt.ts `buildDeckContext` | Fake | CoachPage.tsx (AllDecks picker), coachService.ts | CoachPage.test.tsx (picker, back links, deleted decks hidden) | UI real; context only used for name/record/card counts. |
| App-built deck summary sent with the question (sanitized server-side) | coach_page.dart, coach.ts `validateAskInput` | Missing | - | none | |
| Scope picker: format, Bo1/Bo3, period (7/30/90/all); scope line | features/coach/coach_scope.dart, prompt.ts `resolveScope` | Missing | - | none | |
| Player stats context from `users/{uid}/stats/summary`, signals (streaks, frustrations), player name | prompt.ts `buildPlayerContext`, `playerSignals` | Missing | - | none | |
| "What you can ask" panel with 4–6 example questions built from the player's own data | coach_scope.dart `CoachAskPanel` | Partial | CoachPage.tsx (3 fixed suggestions) | CoachPage.test.tsx (suggestions send) | Not personalised. |
| Card rules text: names found in the question, full Scryfall text/cost/type/legality added to the prompt | functions/src/cardText.ts (other area), coach.ts | Partial | coachService.ts `cardsInQuestion` | coachQuota.test.ts (name finding) | Lab reads only type and cost from the bundled list (PARITY says the same). |
| System prompt: coaching structure, format legality rules, Brawl/Limited rules, "Next game:" line, formatting subset | functions/src/prompt.ts `COACH_SYSTEM_PROMPT` | Missing | - | none | Server asset; stays in live functions. |
| Answer rendering: only **bold**, bullets, numbered steps; links/HTML/headings stripped | features/coach/coach_text.dart | Missing | src/features/coach/Message.tsx (plain text) | none | Lab renders raw text; a real model's markdown would show as asterisks. Safe (no HTML) but unformatted. |
| Conversation threads kept on the server (`coachThreads`, last 10 messages as history); "New chat" | coach.ts, firestoreStore.ts, coach_page.dart | Partial | CoachPage.tsx (localStorage per deck, last 60) | CoachQuota.test.tsx (kept, New conversation) | Per browser; history is not sent to the coach. Live UI keeps messages in memory only (uncertain whether old threads can be reopened in live UI; server stores them). |
| Quota: free 5/week, AI Coach 20/week, All access 50/week, trial 20/day (and 20/week); UTC Monday reset; counted server-side in a transaction | functions/src/quota.ts, firestoreStore.ts | Partial | src/core/coachQuota.ts, billing/tiers.ts | coachQuota.test.ts, CoachQuota.test.tsx | Same numbers plus new Pro 10 and Pro+Coach 50. Counts are localStorage: clearing storage or another browser resets them. Trial weekly cap not modelled. |
| Quota badge "3 of 5 questions left this week · resets in 2d 4h" from `getCoachQuota` | coach_page.dart `QuotaBadge`, coach.ts `getCoachQuotaHandler` | Partial | CoachPage.tsx (pips + "n left this week") | CoachQuota.test.tsx | No reset countdown in the badge. |
| Out of questions: tier-specific message, upgrade button, paywall opens; Free Users just told when they reset | coach_page.dart, coach.ts `outOfQuestionsMessage` | Partial | CoachPage.tsx | CoachQuota.test.tsx | One generic message. |
| Refund: failed call, refused question, off-topic and replaced answers are not counted | coach.ts | Partial | CoachPage.tsx, coachQuota.ts `refund` | coachQuota.test.ts (refund), CoachQuota.test.tsx (abuse not counted) | Failure path in the UI is not tested (fake never fails). |
| Input limits: 1000 chars, control/zero-width/bidi characters stripped; instant client pre-check with reason | core/services/coach_safety.dart, functions/src/safety.ts | Partial | coachQuota.ts `sanitize` | coachQuota.test.ts | Lab strips C0 controls only (not zero-width, bidi, tag characters); silently truncates, no message. |
| Safety: word list (profanity, slurs, sexual, harassment; leet and stretched letters) then Haiku classifier on input and output, 7 verdicts, per-category canned refusals, self-harm crisis line reply | functions/src/safety.ts, wordlist.ts | Partial | coachQuota.ts `safetyCheck` (5-term regex) | coachQuota.test.ts, CoachQuota.test.tsx | One generic refusal; no classifier, no off-topic handling, no self-harm reply, no output check. |
| Off-topic handling (`[OFF_TOPIC]` marker, not counted) and model refusal fallback | coach.ts `extractAnswer` | Missing | - | none | |
| Abuse lockout: 5 strikes in a UTC day locks the Coach 24 h; locked message with time | safety.ts `afterFlag`, coach.ts | Missing | - | none | PARITY says "no lockout" (correct). |
| Flags recorded (category + time, never text) for Admin; token usage and cost recorded per day | firestoreStore.ts `recordFlag`, `recordUsage`, functions/src/admin.ts | Missing | - | none | |
| Coach "coming soon" state when the model key is not set / COACH_ON off; "See Coach plans" | coach.ts `assertModelConfigured`, coach_page.dart | Missing | - | none | |
| Typing/progress indicator with step text and "About Ns left" | coach_page.dart `_Typing` | Partial | CoachPage.tsx (three dots) | CoachPage.test.tsx | |
| Error mapping (busy / unreachable / too long / misconfigured) | coach.ts `mapAnthropicError`, coach_service.dart | Partial | CoachPage.tsx (one message) | none | |
| Prompt-injection hardening: user text wrapped/escaped in tags, reserved tags stripped, safety prompt | safety.ts, prompt.ts | Missing | - | none | Server asset. |
| "Free Users" get the yearly Coach allowance | index.ts `callerIsFreeUser`, quota.ts `asComplimentary` | Missing | - | none | |
| Blocked accounts refused by Coach, attempt counted | index.ts `assertNotBlocked` | Missing | - | none | |

### 1g. Support

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| AI support chat (Haiku, answers only from the bundled knowledge base, 20 messages/day, nothing stored, history resent, behind `SUPPORT_CHAT` flag) | functions/src/supportChat.ts, kb.ts, features/settings/support_section.dart, core/services/support_service.dart | Fake | settings/SupportChat.tsx, services/supportService.ts | SupportChat.test.tsx | Lab limit is 10/day (PARITY also says 10; live code says 20). Inline in Settings, not a full page. |
| Knowledge base generated from `docs/help/kb.md` | functions/src/kb.ts, app/tool/gen_support_kb.dart | Missing | supportService.ts (7 canned answers) | none | Some canned answers quote old plan names/limits. |
| Support chat safety: classifier (support scope), refusals, shared lockout with Coach | supportChat.ts, safety.ts | Partial | supportService.ts (same 5-term regex) | none | A refused message still uses one of the day's messages in the Lab. |
| "Email us instead" and "Send this conversation to support" (prefilled email with transcript + diagnostics) | support_section.dart, features/settings/support_email.dart | Missing | - | none | |
| Email support: prefilled mailto or Gmail compose with Arena tag, account, page, build, browser/OS, plan, local time; copy-address fallback | support_section.dart, support_email.dart | Missing | SettingsPage.tsx ("Email support" → NotInLab) | none | Button is a stub. |
| Report a bug (prefilled steps / expected / actual email) | support_email.dart | Missing | - | none | |
| Submit an issue: category, subject, description, reply in app or by email; 5 a day (rules), size caps, text cleaned | features/settings/issues.dart, core/services/support_tickets.dart, firestore.rules `validTicket` | Built (2026-12-03) | support/SubmitIssuePage.tsx, core/tickets.ts, services/ticketService.ts, backend/firestoreTickets.ts | issues.test.tsx, ticketService.test.ts, tickets.emu.ts | Flag off: this browser (demo: in memory). "Email me" shows a Not-in-the-Lab line instead of opening the mail app. |
| Your issues: live list, thread view, reply, reopen a closed ticket, unread flag cleared on open | issues.dart `MyIssuesPage`, `IssueThreadPage` | Built (2026-12-03) | support/MyIssuesPage.tsx, IssueThreadPage.tsx | issues.test.tsx, tickets.emu.ts | Dot on Settings (and More on phones) while `supportUnread`; the floating Help button is still missing. |
| "New message from support": dot on Help/Settings, opens the unread thread directly | features/home/help_button.dart, user_profile.dart | Missing | - | none | |
| Show setup tutorial (replay) | support_section.dart | Partial | nav → Tutorial page | render only (shell.test.tsx heading) | |
| Help and FAQ link to /support | support_section.dart, app/web/support.html | Missing | - | none | |

### 1h. Free-text sanitizing

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| `safeDisplay` on every displayed free-text field (names, deck names, opponent names, ticket text): control/invisible chars and markup stripped, whitespace collapsed, blocklisted words masked ****, length capped; guard test enforces use | core/safety/sanitize.dart, core/widgets/safe_text.dart, test/qa/free_text_guard_test.dart | Partial | coachQuota.ts `sanitize` (Coach and support input only) | coachQuota.test.ts | React escapes HTML, so markup injection is covered; no word masking, no invisible-character stripping, not applied to names from logs/ladders/profiles. |
| Display/deck names rejected at entry when they contain blocked words | sanitize.dart (name check) | Missing | - | none | Applies to share name, ladder names (other areas). |
| Server-side `sanitizeField` for anything placed in a prompt | functions/src/safety.ts | Missing | - | none | Server asset. |

### 1i. Admin page

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Admin gate: verified email on the `Admins/...` Names list or `admins/{uid}` doc; nav item hidden otherwise; deep link shows nothing | core/services/admin_service.dart, firestore.rules `isAdmin`, functions/src/block.ts `isAdminCaller`, docs/ADMIN.md | Real on backend | backend/firestoreAdmin.ts `checkAdmin`, backend/backendAuthService.ts, admin/AdminPage.tsx, shell/nav.ts | admin.emu.ts (who is an admin), backendAuthService.test.ts, admin.test.tsx (nav, deep link) | Flag off: the fake allowlist (`admin@arenacoach.lab`), as before. |
| Two tabs: Operations and All players | features/admin/admin_page.dart `AdminTab` | Done | admin/AdminPage.tsx | admin.test.tsx | Tab remembered on this device, as live. |
| Refresh, "Loaded n ago", live arrival of new tickets/crashes/flags ("New" chip), period selector | admin_page.dart | Real on backend | AdminPage.tsx, firestoreAdmin.ts `watchIssues` | admin.test.tsx | Three listeners on the newest 20, first answers the baseline, as live. |
| Message everyone (broadcast, 280 chars, confirm dialog, take down); banner for signed-in users, close remembered per message per device | features/admin/broadcast.dart, admin_service.dart, firestore.rules `broadcast/current` | Real on backend | admin/BroadcastCard.tsx, BroadcastBanner.tsx, firestoreAdmin.ts | admin.test.tsx, adminService.test.ts, admin.emu.ts | Shows 24 h after sending (live `Broadcast.showFor`). Flag off: this browser only. |
| Users card: active (5 min), signed in today/7d/month, registered, new this month, seen since tracking, with synced games, 30-day sign-in trend | admin_page.dart `_UsersCard` | Real on backend | admin/UsersCard.tsx, firestoreAdmin.ts `load` | admin.test.tsx, admin.emu.ts (counts) | Trend needs live's adminRollup ("needs the data pipeline" until it runs). |
| Online now: live count from Realtime Database; pop-out with search by name/tag/Wizards id/email, section, since; click a name to message them; sign out on all devices | features/admin/online_now.dart, core/services/presence_service.dart | Real on backend | admin/UsersCard.tsx, firestoreAdmin.ts `watchOnline`, `forceSignOut` | admin.test.tsx, admin.emu.ts (RTDB rules, sign out) | The Lab writes no presence yet (1j): only live-app players appear until it does. |
| Registered pop-out: every Auth account paged (listUsers), search, sort, Load more, Block toggle per row | features/admin/all_accounts.dart, block.ts `listUsersHandler` | Real on backend | admin/UsersCard.tsx, firestoreAdmin.ts `listAccounts` | admin.test.tsx, admin.emu.ts (listUsers stand-in) |  |
| Organizer chip: make a player a ladder Organizer | all_accounts.dart `OrganizerChip` | Missing | - | none | Ladders area (organizers/{uid}); not part of this step. |
| Block / unblock with reason dialog; server disables Auth, revokes sessions, removes shared profile, emails the player once, records email result; fallback when function not deployed; "Email them about the block"; cannot block yourself | features/admin/block_user.dart, core/services/blocked_users.dart, functions/src/block.ts, email.ts | Real on backend | admin/BlockToggle.tsx, adminService.ts `BlockedDirectory`, firestoreAdmin.ts `setBlocked` | admin.test.tsx, adminService.test.ts, admin.emu.ts | Calls live's `setBlocked` (emulator: stand-in without the email). The block email itself is live's server's. |
| Trouble makers: tickets ≥ threshold (adjustable) or any flag in the Health range, "or 2+ flags", show cleared, blocked filter, row opens that account's tickets, access-attempt counts | features/admin/trouble_makers.dart, core/services/trouble_makers.dart | Real on backend | admin/TroubleMakersCard.tsx, core/admin/trouble.ts | admin.test.ts, admin.test.tsx, admin.emu.ts (access attempts) | Live's current default: 6+ tickets, 2+ flags or an access attempt. |
| Find a player by exact email (findPlayer) with Block toggle | trouble_makers.dart `FindPlayer`, block.ts | Real on backend | admin/TroubleMakersCard.tsx, firestoreAdmin.ts `findPlayer` | admin.test.tsx, admin.emu.ts |  |
| Games card: matches synced last hour/today/7d/30d/all time, syncs today, 30-day trend | admin_page.dart `_GamesCard`, functions/src/admin.ts | Real on backend | admin/MetricCards.tsx | admin.test.tsx, admin.emu.ts | Syncs today and the trend need live's pipeline. |
| Overlay usage card: players, sessions, drafts (week/month/all) | admin_page.dart `_OverlayCard` | Real on backend | admin/MetricCards.tsx, core/admin/allPlayers.ts `overlayTotals` | admin.test.ts, admin.emu.ts | The Lab doesn't save overlay drafts to the account yet: live players' only. |
| Health and crashes: site up, pipeline status, crash counts 1h/24h/7d, crash trend, abusive-prompt accounts and attempts, categories | admin_page.dart `_HealthCard` | Real on backend | admin/HealthCard.tsx | admin.test.tsx, admin.emu.ts |  |
| Health log: range chips (last hour … all time, custom UTC), crash log with stack/platform/version/section, flagged accounts, Load more, Export CSV/JSON with secrets redacted | features/admin/health_log.dart, core/services/health_export.dart, health_range.dart | Real on backend | admin/HealthCard.tsx, core/admin/health.ts | admin.test.ts (ranges, redaction, CSV/JSON), admin.test.tsx, admin.emu.ts (pages) | The Lab sends no crash reports itself yet (1j). |
| Crash issues: grouped by fingerprint, Open / In works / Closed (bulk), notes, filter by state, Regressed on a newer build | features/admin/crash_issues.dart, core/services/crash_issues.dart | Real on backend | admin/HealthCard.tsx, core/admin/health.ts (SHA-1 fingerprints as live) | admin.test.ts, admin.test.tsx, admin.emu.ts | Regressed is shown, not written back (live writes it back). |
| Error monitoring card: capture on/off, sample rate 5–100 %, Post to Discord (webhook), Email, Save | features/admin/error_monitoring_card.dart, core/services/error_monitoring.dart | Real on backend | admin/SettingsCards.tsx | admin.test.tsx, admin.emu.ts (rules refuse a non-Discord URL) | Settings only; the Lab never posts or emails (live's errorAlert function does). |
| Ladders on Discord card: webhooks, post results now, post to ladders channel | features/admin/ladder_results_card.dart | Partial | admin/SettingsCards.tsx, core/admin/ladderPost.ts | admin.test.tsx, admin.emu.ts | Webhooks saved (real on backend) and a preview of each post. Posting waits for the owner's go-ahead. |
| Technical support: counts (open, in progress, closed month/all), ticket list oldest open first, thread view, reply in app, status changes, Reply by email, Mark replied, who closed it, Remove/Restore, bulk permanent delete with confirm, Show more, filter to one account | admin_page.dart `_SupportCard`, features/settings/issues.dart, support_tickets.dart | Real on backend | admin/SupportCard.tsx, AdminThread.tsx, services.tickets | admin.test.tsx, tickets.emu.ts | On the support tickets branch's TicketService. |
| Admin notes on a ticket (private, author-only delete) | issues.dart `AdminNotesSection`, firestore.rules `adminTicketNotes` | Real on backend | admin/AdminThread.tsx | admin.test.tsx, tickets.emu.ts |  |
| Admin nav badge: open + in-progress ticket count | docs/ADMIN.md, features/home/sections.dart | Real on backend | admin/adminBadge.ts, shell/Sidebar.tsx, BottomBar.tsx | admin.test.tsx | No pulse/glow per unseen ticket yet. |
| Subscriptions and engagement: active per product, won't renew, trials started/active, exports sold, ever subscribed, 30-day purchases/renewals/cancels/expired, by product, Free Users test purchases kept apart, Coach answers/blocked/tokens/cost, clicks by section, key actions | admin_page.dart `_SubscriptionsCard`, functions/src/admin.ts | Real on backend | admin/MetricCards.tsx | admin.test.tsx, admin.emu.ts | Most parts need live's pipeline. |
| Website card: visitors, visitor-days, sessions, section views, platforms, most viewed sections, daily trend, period selector | admin_page.dart `_WebsiteCard` | Real on backend | admin/MetricCards.tsx | admin.test.tsx | The Lab writes no analytics yet (1j). |
| Complimentary plan per account (owner's addition, not in live yet): Free / Pro / Pro + Coach, no purchase, confirm, who granted it; Complimentary filter in All players | live branch claude/comp-plan (rules + functions, not merged) | Real on backend | admin/PlanControl.tsx, adminService.ts `CompDirectory`, firestoreAdmin.ts `setCompPlan`, billing/products.ts `compEntitlements`, backend/firestore.rules (marked block) | compPlan.test.ts, account/compPlan.test.tsx, admin.test.tsx, admin.emu.ts | Rules copy has the pending change in marked blocks. |
| All players tab: every player's stats added up, filters (period, format, Bo1/Bo3), refresh with read estimate | features/admin/all_players.dart, core/services/all_players_cache.dart | Real on backend | admin/AllPlayersTab.tsx, core/admin/allPlayers.ts | admin.test.ts, admin.test.tsx, admin.emu.ts | Kept for the visit (live: a day, on the device). |

### 1j. Presence, telemetry, error monitoring

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Live presence: one Realtime Database entry per signed-in tab, removed on disconnect/idle 5 min/hidden/sign-out; section, Arena tag, Wizards id, email | core/services/presence_service.dart, presence_signals*.dart, database.rules.json | Missing | - | none | |
| Presence heartbeat doc (`presence/{uid}` lastActiveAt/lastSeenAt) | core/services/telemetry.dart, firestore.rules | Missing | - | none | |
| Usage analytics: section views, clicks per section, named events (coach_ask, paywall_open, checkout, support_*), batched per day | telemetry.dart, firestore.rules `analyticsDays` | Missing | - | none | Lab sends nothing anywhere (its CLAUDE.md states this as a rule). |
| Crash reports: uncaught errors sanitized on device (emails, home paths, URL queries, tokens removed), ≤5 a session, sampled by `appSettings/errorMonitoring` | telemetry.dart, error_monitoring.dart, main.dart | Missing | - | none | PARITY: "Not in Lab". |
| Access-attempt counting (admin-only function called by a non-admin, restricted action while blocked) | index.ts `recordAccessAttempt` | Missing | - | none | |
| New-version notice | (live: version.json checked by adminRollup hosting check; Settings shows build sha) | Not applicable | shell/NewVersion.tsx | shell.test.tsx (`isStale`) | Lab-only in-app "new version ready, Reload". |

### 1k. Cloud Functions (every export in functions/src/index.ts)

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| `askCoach` (callable) | index.ts, coach.ts | Fake | coachService.ts | CoachPage.test.tsx | See 1f. Function stays deployable from the live repo; Lab has no client for it. |
| `getCoachQuota` (callable) | index.ts, coach.ts | Fake | coachQuota.ts | coachQuota.test.ts | |
| `supportChat` (callable) | index.ts, supportChat.ts | Fake | supportService.ts | SupportChat.test.tsx | |
| `revenuecatWebhook` (HTTP) + admin subscription/billing-customer records | index.ts, entitlements.ts, admin.ts | Missing | - | none | |
| `deleteAccount` (callable) | index.ts, account.ts | Fake | accountService.ts | account.test.tsx | Local only. |
| `setBlocked` (callable, sends the one player email) | index.ts, block.ts, email.ts | Fake | adminService.ts | admin.test.tsx | |
| `findPlayer` (callable) | index.ts, block.ts | Missing | - | none | |
| `listUsers` (callable) | index.ts, block.ts | Fake | adminService.ts `accounts()` | admin.test.tsx | |
| `adminRollup` (every 15 min; traffic hourly; hosting check; one-off player-summary backfill) | index.ts, admin.ts, adminFirestore.ts | Missing | - | none | |
| `adminOnSync` (trigger on `users/{uid}/syncs` create: game counters) | index.ts, admin.ts | Missing | - | none | Depends on the Lab writing the same sync docs. |
| `adminListMirror` (trigger: Admin list → RTDB `adminEmails`) | index.ts, adminMirror.ts | Missing | - | none | |
| `errorAlert` (trigger on `errorReports` create: Discord/email once per new fingerprint, ≤20 a day) | index.ts, errorAlerts.ts | Missing | - | none | |
| `recordProfileView`, `getProfileViews`, `shareMeta` | index.ts | (other area) | - | - | Sharing audit. |
| `ladderEnded`, `ladderCreated`, `ladderDeleted`, `ladderResultsSweep`, `postLadderResultsNow`, `readyToPlay` | index.ts | (other area) | - | - | Ladders audit. `postLadderResultsNow` is driven from the Admin page. |
| `ensureDraftRatings`, `refreshDraftRatings` | index.ts | (other area) | - | - | Overlay audit. |
| Emails: block notice to the player; new-error-type alert to the admin address (Gmail SMTP, secret `GMAIL_APP_PASSWORD`; skipped when unset) | email.ts, errorAlerts.ts | Missing | - | none | Sender address lives in `email.ts` `SUPPORT_EMAIL` / `AppConfig.supportEmail`. Auth emails (verify, reset) come from Firebase Auth itself. |
| Secrets expected: ANTHROPIC_API_KEY, GMAIL_APP_PASSWORD, REVENUECAT_WEBHOOK_AUTH, DISCORD_LADDERS_WEBHOOK, DISCORD_LFG_WEBHOOK (Secret Manager; "not-set" placeholders degrade gracefully) | index.ts header | Not applicable | - | - | Operations; nothing to port, but the swap must keep them. |

### 1l. Security rules (non-ladder)

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| `users/{uid}`: owner read/write minus protected fields; admin may only set supportUnread / forceSignOutAt; trial once; export spend; referredBy on first write | firestore.rules | Missing | - | none | Whole rules file stays in the live repo; a real Lab client must obey it (e.g. new product fields, Pro tier are unknown to it). |
| `coachUsage`, `coachThreads`: owner read, server-only write | firestore.rules | Missing | - | none | |
| Admin collections: Admins list, admins, "Free Users", blocked, adminStats, adminDaily/Counters, abuseEvents, subscriptionEvents, accessAttempts, crashIssues, appSettings/errorMonitoring, adminSettings/*, errorTypes | firestore.rules | Missing | - | none | |
| presence, analyticsDays, errorReports (validated, create-only where stated) | firestore.rules | Missing | - | none | |
| supportTickets (+messages), adminTicketNotes | firestore.rules | Missing | - | none | |
| referralCodes, referrals, referralArena | firestore.rules | Missing | - | none | |
| broadcast/current | firestore.rules | Real on backend | backend/firestoreAdmin.ts (Admin page writes, every player watches) | admin.emu.ts | Rules copy unchanged. |
| Realtime Database: `status/{uid}/{tab}` owner-write with validated shape, admins-only read; `admins`, `adminEmails` closed | database.rules.json | Partial | backend/database.rules.json (copy), firestoreAdmin.ts `watchOnline` | admin.emu.ts (owner write, admin read, player refused) | The Admin page reads it; the Lab doesn't write presence yet (1j). |

### 1m. The site around the app

| Live feature (specific) | Live source file | Lab status | Lab source file | Lab test evidence | Note |
|---|---|---|---|---|---|
| Landing page at `/` (hero, what it does, three steps, guides teaser, "Free to use") | app/web/home.html, app/tool/site/build_site.py | Partial | index.html, src/landing/*.css | landing.test.ts, previews.test.ts | Different content and design; Lab landing has a Lab-specific FAQ ("Is this the live app?") and a link to the Brain page that must go before launch. |
| Signed-in visitors skip the landing straight to `/app`; old `/#…` links forwarded | app/web/site.js | Missing | - | none | |
| `?ref=` invite code captured on the landing | app/web/site.js | Missing | - | none | |
| About page (who makes it, setup steps, plans, your data) | app/web/about.html | Missing | - | none | |
| Contact page | app/web/contact.html | Missing | - | none | |
| Support / FAQ page | app/web/support.html, store/support.md | Missing | - | none | |
| Privacy Policy (15 sections) | app/web/privacy.html, store/privacy-policy.md | Missing | - | none | PARITY: "stay with the live app until the switch". Text will need rewriting for the Lab's data model (local storage, new plans). |
| Terms of Use (17 sections) | app/web/terms.html, store/terms.md | Missing | - | none | |
| Privacy choices page (Do Not Sell/Share, GPC, EEA) | app/web/privacy-choices.html, ad-choices.js | Missing | - | none | |
| Guides: index + 7 articles (win rate, mulligans, screw and flood, draft picks, limited deck, Bo1 vs Bo3, matchups) | app/web/guides/*.html, app/tool/site/guides | Missing | - | none | PARITY silent. SEO content. |
| 404 page | app/web/404.html | Missing | routes.tsx (unknown app routes → dashboard) | shell.test.tsx (unknown ids fall back) | No static 404; hosting has no rewrite either. |
| SEO: per-page title, description, canonical, og:title/description/image, og-image.png | app/web/*.html | Partial | index.html | none | Lab landing has title, description, og:title/description, twitter:card but no og:image, no canonical; app.html title is "Arena Coach Lab · app". Hosting sends `X-Robots-Tag: noindex` (intended for the test site; must be dropped at launch). |
| PWA manifest, icons, apple-touch-icon, favicon.ico | app/web/manifest.json, icons/ | Missing | public/favicon.svg only | none | |
| ads.txt generated when a publisher id is set | app/tool/build_web.sh | Missing | - | none | |
| Hosting rewrites: `/app/**` SPA, `/p/**`, `/l/**`, `/og/**` to functions; cache headers | firebase.json | Partial | firebase.json (lab target), HashRouter | none | Lab uses hash routes (`app.html#/app/...`); existing `/app/...`, `/p/<id>` and `/l/<id>` links would break without redirects. |
| Fan Content disclaimer in app and site | app_config.dart, site pages | Real | AppShell.tsx footer, index.html | landing.test.ts | |
| Store listing text and RevenueCat store assets | store/ | Not applicable | - | - | Not part of the web app. |
| docs/REVENUECAT_SETUP.md procedure (Stripe modes, products in both environments, entitlements, offering, keys, flags, Free Users, webhook, ads, end-to-end check) | docs/REVENUECAT_SETUP.md | Missing | docs/PARITY.md (one line: "create the new products in RevenueCat and map the old ones") | - | No equivalent runbook for the Lab's new plans. |

### 2. Missing or partial in the Lab (most user-visible first)

- **No real accounts.** All sign-in is a localStorage stand-in; Google is simulated, Apple absent, no verification or reset emails, no cross-device login. Existing players cannot sign in to their account.
- **Login model differs.** Live requires a login and has no guest mode; the Lab is open signed-out and offers "Continue as guest".
- **No real purchases, restore or cancel.** No RevenueCat SDK, no checkout, no webhook, no customer portal, no auto-renew disclosure.
- **Plans differ from what is sold today.** Four new product ids that exist nowhere server-side; old products get extra entitlements; Ad-free is advertised in the ad slot but cannot be bought on the Plans page.
- ~~**Things that are free in live are paywalled in the Lab**~~ Resolved 2026-12-03: Analysis and replays are free in the Lab too (owner's decision; only the AI tools are paid).
- **Coach is canned.** No model call, no player stats or scope picker, no deck summary, no formatted answers, no off-topic handling, no "coming soon" state.
- **Coach safety is a 5-term regex.** No classifier, no category refusals, no self-harm reply, no output check, no 24-hour lockout, no flag records.
- **Coach quota is client-side.** Clearing storage or using another browser resets it.
- **Support tickets do not exist for players** (Submit an issue, Your issues, replies, unread dot). Email support, Report a bug and Discord are "Not in the Lab" stubs.
- **Support chat is canned**, 10 a day instead of 20, no knowledge base, no hand-off to email.
- **Blocking has no effect on a player**: no blocked page, no sign-out, no write restrictions, no email.
- **Auto sign-out after a day idle and admin "sign out on all devices"** are absent.
- **Settings missing:** System theme, Highlight clickable items, Display size, Reset navigation order, season start day, Discord username, avatar, Change password, Set a password, Admin access check, version/build label, legal links, licenses.
- **Delete account** lacks the "cancel your subscription first" warning and deletes nothing on a server; **Reset data** also wipes settings and ladders.
- **Invite friends** is a link and two zeros: no code capture, no claim, no reward.
- **Ads:** no AdSense path, no consent/opt-out, no Coach interstitial; AI Coach subscribers would still see the house ad.
- **Free Users (complimentary list)** not modelled; admins wrongly get everything free.
- **Admin page** is a made-up demo: no Online now pop-out/messaging, Registered list, Find a player, Games, Overlay usage, Health log/export, crash issue states, Error monitoring settings, Ladders on Discord, ticket threads/replies/notes, Subscriptions and engagement, Website detail, All players tab.
- **No presence, analytics, crash reporting or alerts**; none of the admin Cloud Functions have a Lab client.
- **Free-text sanitizing** covers only Coach/support input; no word masking or invisible-character stripping on names.
- **Site pages missing:** About, Contact, Support/FAQ, Privacy, Terms, Privacy choices, Guides (8 pages), 404, manifest/icons, og:image, canonical, signed-in redirect, `?ref` capture. Hash routing breaks existing `/app`, `/p/<id>`, `/l/<id>` links.
- **Launch switches** (NEW_PRICING, COACH_ON, BILLING_WEBHOOK, SUPPORT_CHAT, APPLE_SIGN_IN_WEB) have no Lab equivalents.

### 3. In the Lab but untested

- Google sign-in, Continue as guest button, Forgot password note (AccountPage UI).
- Delete-account UI flow (type DELETE); only the service is tested.
- Sign-out button in the UI.
- Settings › Reset data button and its two-step confirm.
- Settings › Plan card and the Lab tester checkbox in the UI (service is tested).
- InviteSection (link, copy, counts) entirely.
- Start free trial button, Restore purchases, Cancel buttons, Data export purchase on PlansPage (service-level only for trial/cancel).
- AdSlot hidden for ad-free users (entitlement asserted, hiding not asserted); Coach page AdSlot.
- Referral `adFreeUntil` granting ad_free; admin-gets-everything branch; `planLabel` variants other than tester/signed out.
- `coachAllowance` for Pro (10) and Pro + Coach (50) by `mtgac_procoach_*` ids; signed-out branch.
- Coach failure path ("That didn't go through…" + refund in the UI); out-of-questions link switching between trial and plans; day-period wording.
- Support chat: daily limit reached state, refusal path, sanitize cap of 500.
- Email support / Join the Discord stubs (NotInLab).
- Admin: Take it down, Remove/Restore, Delete permanently, Show removed, trouble-makers table rendering, crash table, traffic chart (rendered only); broadcast banner hidden when signed out.
- BroadcastBanner persistence across reloads (close state is in memory).
- Landing: og/description meta tags, FAQ answers about plan prices beyond the previews test (uncertain: previews.test.ts checks prices against `PRODUCTS`; I read only its first 60 lines).
- Account chip label variants (Guest, display name).

### 4. PARITY.md is wrong or silent about

Wrong or misleading:
- "Sign in: guest, email, Google, Apple": the live app has **no guest sign-in**; a login is required.
- "Support chat (10 a day, not stored)": live is **20 a day** (`SUPPORT_DAILY_LIMIT`).
- "Delete account and data: **Real** for local data": it is a fake (nothing server-side is deleted); misleading as a parity claim.
- "Quota … **Real rules**, local counts": the weekly numbers match, but the trial's weekly cap and server enforcement are absent, and two new tiers were added.
- "Admin page (users, online now, block, trouble makers, crashes, tickets, traffic, broadcast): Fake data": overstates coverage; most live admin tools have no Lab counterpart at all (see 1i).
- "Abuse safety check and lockout: Partial, word list refuses": the Lab's list is a 5-term regex, not the live word list, and there is no classifier.
- "Ads (AdMob/AdSense), hidden for Ad-free": live has no AdMob in the web app, and ads are also hidden for trial, AI Coach and Free Users.
- "RevenueCat catalogue … Fake checkout, new plans": does not say that legacy products gain entitlements, that Ad-free can no longer be bought, or that free analysis becomes paid.
- "3-day trial": does not say the live trial excludes the overlay.

Silent about (live features never mentioned):
- Email verification, Change password, Set a password (provider linking), Admin access check.
- Auto sign-out after 24 h idle; admin force sign-out.
- Blocked-account page and the rule/function restrictions on blocked users; the block email.
- "Free Users" complimentary access; admins pay like everyone.
- Launch flags (NEW_PRICING, COACH_ON, BILLING_WEBHOOK, SUPPORT_CHAT, APPLE_SIGN_IN_WEB, SHARING).
- Remove ads strip and sheet; Coach interstitial ad; privacy choices / GPC opt-out; ads.txt.
- Manage subscription portal; auto-renew disclosure; purchase-link fallback.
- Coach scope picker, player stats/signals context, example questions from own data, answer formatting, off-topic handling, "coming soon" state, progress indicator.
- Support tickets (Submit an issue, Your issues, threads, unread dot), Report a bug, prefilled diagnostics emails, send chat transcript, knowledge base.
- Settings: System theme, Highlight clickable, Display size, navigation order, season start day, Discord username, avatar, version label, licenses.
- Referral mechanics (code capture, claim once per Arena account, stacking cap).
- Free-text sanitizing and name rejection.
- Admin: All players tab, Registered list, Find a player, Organizer chip, Games and Overlay usage cards, Health log export, crash issue workflow, Error monitoring settings, Ladders on Discord, admin ticket notes, subscription and Coach cost stats, nav badge.
- Presence (Realtime Database) and usage analytics; access-attempt counting.
- Functions `findPlayer`, `listUsers`, `adminOnSync`, `adminListMirror`, `getCoachQuota`, `revenuecatWebhook` by name.
- Firestore and database rules as a whole.
- Site: About, Contact, Support, Privacy choices, Guides, 404, manifest/icons, OG image, canonical URLs, signed-in redirect, URL scheme change (hash routes vs `/app`, `/p`, `/l`).

### 5. Lab-only features (brief)

- Guest accounts and "guest keeps uid on sign-up".
- Pro and Pro + Coach plans, monthly/yearly toggle, ProLock/ProTag gates, free-tier limits in `tiers.ts`.
- Lab tester "everything included" switch (on by default).
- Coach: per-deck saved conversations in the browser, quota pips, back-link logic between deck page and Coach.
- In-app "new version ready, Reload" notice; Mobile tag popover.
- Demo/my-games switch in Settings; "Bring your history from the old app" importer; draft-start notification setting (other areas).
- Brain page and its landing link; Lab build footer line.
