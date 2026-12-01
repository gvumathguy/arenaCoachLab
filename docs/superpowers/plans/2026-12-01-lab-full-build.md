# Lab Full Build Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend the Arena Coach Lab to every player-facing section of the real app on rich fake data, plus a Brain page with labeled time estimates.

**Architecture:** Same Lab architecture: `src/core/` holds models, deterministic fixtures and pure analysis functions (no React); `src/core/services/` exposes them through interfaces with fakes in `AppServices`; `src/features/<section>/` holds screens reading data only via `useServices()`. New sections are hash routes under `/app/...` inside a new sidebar/bottom-bar shell.

**Tech Stack:** Vite, React 19, TypeScript, motion, react-router 8, Vitest + Testing Library, Playwright (screenshots). No new runtime dependencies (charts are hand-written SVG).

**Spec:** `docs/superpowers/specs/2026-12-01-lab-full-build-design.md` (and the base `2026-12-01-arenacoach-lab-design.md`).

## Global Constraints

- No backend, no network calls at runtime; fake data only. Never write to mtgArenaCoach.
- Components read data only through `useServices()`; `src/core/**` has no React imports except `services/appServices.tsx`.
- Fixtures are deterministic. "Now" is the constant `NOW = '2026-12-01T00:00:00Z'` in `src/core/clock.ts`; nothing reads the real clock. Tests pass in any time zone.
- Existing 5 decks keep their ids, names, cards and match records (Ember Rush 10–6, Tidal Ward 6–8, Rootrot 6–6, Prism Court 2–8, Clockwork 6–2 before Sync); `SYNC_NEW_MATCHES` unchanged.
- Invented card, player, set and ladder names only. No Wizards art or mana symbol files. Fan Content notice stays.
- Every visible button works on fake data, or is an outward action that shows a "Not in the Lab" note. Admin is not built.
- Brain time figures are labeled "estimate" wherever shown and each carries a one-line basis. Totals are ranges.
- Storage access wrapped in try/catch. Export Download works locally; Copy works in the artifact viewer.
- Charts: dataviz skill rules; SVG sized from the element's real pixel size (ResizeObserver).
- Motion: emil rules (one entrance per container, no stagger on frequent UI, `MotionConfig reducedMotion="user"` already in the shell).
- Palette/type/tokens from `src/styles/tokens.css`; per-deck color via `--deck` / `--deck-g` only.
- Commits: "Area: user-visible change", with the session's attribution lines. Branch `feature/lab-full-build`.

## Review Focus

1. A filter combination with no games (e.g. Bo3 + Limited deck) → every Analysis tab shows an empty state, no NaN/Infinity, no crash.
2. Deep link to an unknown id (`/app/matches/x`, `/app/limited/x`, `/app/ladders/x/players/y`, `/app/brawl/x`) → redirects to that section's list.
3. Phone width 390: sidebar becomes a bottom bar with "More"; no horizontal page overflow on any section.
4. Settings → Reset data after editing (theme, ladder note, Sync) → app returns to fixture state without reload errors.
5. Brain page totals equal the sum of entry ranges, and the page never shows a figure without "estimate".

---

### Task 1: Rich fixtures, clock, and game detail

**Files:**
- Create: `src/core/clock.ts`, `src/core/rand.ts`, `src/core/fixtures/` (`decks.ts`, `games.ts`, `limited.ts`, `brawl.ts`, `ladders.ts`, `index.ts`), `src/core/fixtures/fixtures.test.ts`
- Modify: `src/core/models.ts`, `src/core/fixtures.ts` (becomes a re-export of `fixtures/index.ts`), `src/features/dashboard/Dashboard.test.tsx` (literals → derived from fixtures)

**Interfaces — Produces:**
- `models.ts`: `Format` adds `'Brawl'`; `type Bo = 'Bo1' | 'Bo3'`; `MatchResult` gains optional `matchId: string`, `bo: Bo`, `gameNo: 1|2|3`, `postBoard: boolean`, `minutes: number`, `keptCards: 7|6|5`, `landsInOpener: number`, `landsByTurn: number[]`, `opponentArchetype: string`, `drawn: string[]`, `timeline: { life: [number, number][]; board: [number, number][]; hand: [number, number][] }` (per turn, [you, them]), `sideboard: { in: string[]; out: string[] }`, `mulliganScrew: 'normal'|'screw'|'flood'|'both'`. Existing fields unchanged.
- `LimitedRun { id; setName; kind: 'Premier Draft'|'Quick Draft'|'Sealed'; startedAt; wins; losses; gems; deckId; picks: { pack: 1|2|3; pick: number; card: string; colors: ManaColor[] }[] }`
- `Commander { id; name; colors: ManaColor[]; deckId }`
- `Ladder { id; name; season: string; players: LadderPlayer[]; matches: LadderMatch[] }`, `LadderPlayer { id; name; rating; wins; losses; deckName; colors: ManaColor[]; you?: boolean }`, `LadderMatch { id; a: string; b: string; winner: string; playedAt; note?: string }`
- `RankInfo { format: Format; tier: 'Bronze'|'Silver'|'Gold'|'Platinum'|'Diamond'|'Mythic'; step: 1|2|3|4; mythicPercent?: number }`
- `fixtures/index.ts` exports `FIXTURE_DECKS` (5 existing + 7 new: 3 constructed, 2 Limited, 2 Brawl = 12), `FIXTURE_MATCHES` (existing 60 unchanged + ~340 new, sorted by `playedAt`), `SYNC_NEW_MATCHES`, `FIXTURE_RUNS` (6), `FIXTURE_COMMANDERS` (4), `FIXTURE_LADDERS` (2 × 10 players, 30 matches each), `FIXTURE_RANKS` (one per constructed format).
- `rand.ts`: `mulberry32(seed: number): () => number`, `hashSeed(id: string): number`.
- Existing match records stay; detail fields for the existing 60 come from `hashSeed(match.id)` so their `won`/`playedAt` never change. New games span 2026-09-01..2026-11-30 so monthly charts have 3 months.

- [ ] **Step 1:** Tests in `fixtures/fixtures.test.ts`: 12 decks; existing five records unchanged (`10–6`, `6–8`, `6–6`, `2–8`, `6–2` via `record(matchesFor(id))`); every game's `timeline.life` length equals `turns`; `keptCards` in {7,6,5}; Bo3 games share a `matchId` with 2–3 games and `gameNo` 1..n with `postBoard` true for n>1; runs have `wins<=7 && losses<=3`; every `deckId` reference resolves; all ids unique; constructed decks 60 cards, Limited 40, Brawl 100 (with commander). Keep the old `src/core/fixtures.test.ts` passing.
- [ ] **Step 2:** `npx vitest run src/core` → FAIL.
- [ ] **Step 3:** Implement. Move old generator into `fixtures/games.ts` untouched for the first 60; add `enrich(m, rand)` and new-deck generation.
- [ ] **Step 4:** Change Dashboard test literals to values computed from `FIXTURE_MATCHES` (`length`, `record`). `npm test` → all pass.
- [ ] **Step 5:** Commit "Core: rich fixtures with per-game detail, Limited, Brawl, ladders".

### Task 2: Analysis functions and filters

**Files:** Create `src/core/analysis/` (`filters.ts`, `summary.ts`, `matchups.ts`, `hands.ts`, `cards.ts`, `trends.ts`, `advice.ts`) and `src/core/analysis/analysis.test.ts`.

**Interfaces — Produces:**
- `interface GameFilter { bo: 'all'|Bo; period: 'all'|'90d'|'30d'|'7d'; deckId: string|'all'; format: Format|'all' }`, `DEFAULT_FILTER`, `applyFilter(games, filter, decks): MatchResult[]` (period relative to `NOW`).
- `summary(games): { games; matches; gameWinRate: number|null; matchWinRate: number|null; onPlay: number|null; onDraw: number|null; game1: number|null; postBoard: number|null; mulliganRate: number|null; avgTurns: number|null; avgMinutes: number|null; streak: { kind: 'W'|'L'; n: number }|null; last10: boolean[] }`
- `matchups(games): { archetype; games; winRate; matchWinRate; postBoard: number|null }[]` (sorted by games desc)
- `hands(games): { byLands: { lands; games; winRate }[]; byKept: { kept: 7|6|5; onPlay: boolean|null; games; winRate }[]; screwFlood: { kind; games; share; winRate }[] }`
- `cardStats(games, deck?): { card; drawn; winRateWhenDrawn }[]`, `troubleCard(...)`, `bestCard(...)` (min 5 draws, else null)
- `monthly(games): { month: string /* YYYY-MM */; games; winRate }[]`, `rolling(games, window = 20): { i; winRate }[]`
- `nextSteps(games, decks): { title; body; tone: 'fix'|'good'|'watch' }[]` (max 3, from the stats above), `deckHealth(deckGames): { good: string[]; watch: string[] }`
- All rates are 0..1 or `null` for no games; never NaN.

- [ ] **Step 1:** Tests: `summary([])` all `null`/0 and `last10: []`; hand-built 4-game sample gives exact `gameWinRate`, `onPlay`, `game1`, `postBoard`; `matchWinRate` counts a Bo3 2–1 as one win; `applyFilter` with `period:'7d'` keeps only games after `NOW - 7d`; Bo3+Limited deck filter yields `[]` and every function accepts it (Review Focus 1); `bestCard` null under 5 draws; `monthly` over fixtures returns 2026-09..2026-11; `nextSteps(fixtures)` length 1..3 with non-empty strings.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit "Core: analysis functions and game filters".

### Task 3: Services for new data, settings, and brain entries

**Files:** Create `src/core/services/ladderService.ts`, `settingsStore.ts`, `src/core/brain/entries.ts`, `src/core/brain/brainLog.ts`, `scripts/brain-log.mts`; Modify `deckRepository.ts`, `appServices.tsx`; Test `src/core/services/services2.test.ts`, `src/core/brain/brain.test.ts`.

**Interfaces — Produces:**
- `DeckRepository` adds `getMatch(matchId): MatchResult[]` (games of one match), `listRuns(): LimitedRun[]`, `getRun(id)`, `listCommanders(): Commander[]`, `getCommander(id)`, `ranks(): RankInfo[]`, `reset(): void` (back to fixtures, notifies).
- `LadderService { list(): Ladder[]; get(id); player(ladderId, playerId): LadderPlayer|undefined; setNote(ladderId, matchId, note: string): void; reset(): void; subscribe(fn) }` + `InMemoryLadderService`.
- `SettingsStore { get(): Settings; set(patch: Partial<Settings>): void; reset(): void; subscribe(fn) }`, `Settings { theme: 'dark'|'light'; syncFolder: string; showTutorial: boolean }`; `LocalSettingsStore` persists under `acl-settings` with try/catch. `useTheme` switches to read/write `settings.theme` (keeps its test passing).
- `AppServices` adds `ladders`, `settings`, `brain: { entries(): BrainEntry[] }`; hooks `useSettings()`, `useLadders()`.
- `BrainEntry { n: number; when: string; part: string; kind: 'standards'|'skill'|'lesson'|'template'|'script'|'workflow'; what: string; verdict: 'helped'|'conflicted'|'missing'|'n/a'; change: string; minutes: { low: number; high: number }; basis: string }`. `minutes` = saved for helped, lost for conflicted/missing (n/a = 0).
- `brainLog.ts`: `totals(entries): { saved: {low;high}; lost: {low;high}; net: {low;high}; byVerdict: Record<Verdict, number>; byKind: Record<Kind, number> }`, `renderMarkdown(entries): string`.
- `entries.ts` holds the 14 existing log entries (wording from `docs/BRAIN_LOG.md`) with estimates and bases; later tasks append entries.
- `scripts/brain-log.mts` writes `docs/BRAIN_LOG.md` from `renderMarkdown` (`npm run brain-log`, Node type stripping).

- [ ] **Step 1:** Tests: `reset()` restores fixture counts after `addMatches`; `setNote` then `get` shows the note, `reset` clears it; settings persist across store instances, survive a throwing `localStorage` (mock), `reset` restores defaults; `totals` equals manual sums for a 3-entry sample, net = saved − lost per bound (`net.low = saved.low - lost.high`, `net.high = saved.high - lost.low`); every entry has `basis.length >= 20` and `low <= high`; `renderMarkdown(entries)` equals the contents of `docs/BRAIN_LOG.md` (imported `?raw`), so doc and data can't drift (Review Focus 5).
- [ ] **Step 2:** FAIL. **Step 3:** Implement; run `npm run brain-log` to regenerate the doc. **Step 4:** PASS. Commit "Core: ladders, settings, and brain entries services".

### Task 4: Navigation shell and routes

**Files:** Create `src/features/shell/Sidebar.tsx`, `BottomBar.tsx`, `nav.ts`, `NotInLab.tsx`; Modify `AppShell.tsx`, `routes.tsx`, `shell.css`; Test `src/features/shell/shell.test.tsx`.

**Interfaces — Produces:**
- `NAV: { id; label; path; icon: string; phone: 'bar'|'more' }[]` in order: Dashboard, Decks, Analysis, Coach (bar); Constructed, Limited, Brawl, Ladders, Export, Overlay, Settings, Tutorial, Brain (more).
- Routes: `/app`, `/app/decks/:deckId/:tab?` (tab ∈ overview|suggestions|sideboard|list), `/app/matches/:matchId`, `/app/analysis/:tab?` (overview|matchups|hands|cards|games|sideboard), `/app/coach`, `/app/constructed/:format?`, `/app/limited`, `/app/limited/:runId`, `/app/brawl`, `/app/brawl/:commanderId`, `/app/ladders`, `/app/ladders/:ladderId`, `/app/ladders/:ladderId/players/:playerId`, `/app/export`, `/app/overlay`, `/app/settings`, `/app/tutorial`, `/app/brain`. Unknown ids redirect to the list (Review Focus 2). `depthOf` extended: list pages 1, detail 2, match/run/player 3.
- `NotInLab({ action: string })`: inline note "In the live app this would {action}. Not in the Lab."
- Placeholder screens with an h1 per section (filled by later tasks).

- [ ] **Step 1:** Tests: sidebar has all 13 links and marks the current one `aria-current="page"`; at 390px (`window.innerWidth` + `matchMedia` mock) the bottom bar shows 4 + "More" and More opens a sheet with the other 9; each route renders its h1; unknown ids for matches/runs/players/commanders redirect to the list heading; existing route tests pass.
- [ ] **Step 2:** FAIL. **Step 3:** Implement: sidebar indicator uses a shared `layoutId`; sheet uses AnimatePresence. **Step 4:** PASS. Commit "Shell: sidebar, phone bar, and routes for every section".

### Task 5: Brain page

**Files:** Create `src/features/brain/BrainPage.tsx`, `brain.css`; Test `BrainPage.test.tsx`.

- [ ] **Step 1:** Tests: notice text "Estimates, not measurements" visible; saved/lost/net shown as "X–Y min" matching `totals()`; verdict counts match; each entry row shows its basis and the word "estimate"; filtering by verdict (chips) narrows the list.
- [ ] **Step 2:** FAIL. **Step 3:** Implement: header totals (three tiles, ranges), a verdict-by-kind bar (dataviz), entry list with expandable basis. **Step 4:** PASS. Commit "Brain: estimated time saved and lost per brain entry".

### Task 6: Dashboard, full

**Files:** Modify `src/features/dashboard/*`; Create `NextSteps.tsx`, `DeckHealth.tsx`, `YourGames.tsx`, `src/components/charts/` (`useSize.ts`, `Bars.tsx`, `Lines.tsx`, `Spark.tsx`); Test extend `Dashboard.test.tsx`, `src/components/charts/charts.test.tsx`.

- [ ] **Step 1:** Read the dataviz skill. Tests: overview shows win rate/record from `summary(all)`; stat grid has the 10 tiles named in the spec; Next steps renders `nextSteps()` items; each Your games tile links to its Analysis tab (`/app/analysis/matchups` etc.); charts render with zero data without NaN in `d`/`x` attributes.
- [ ] **Step 2:** FAIL. **Step 3:** Implement (keep Sync and deck grid). **Step 4:** PASS. Commit "Dashboard: overview, next steps, deck health, and game tiles".

### Task 7: Analysis section

**Files:** Create `src/features/analysis/` (`AnalysisPage.tsx`, `FilterBar.tsx`, `tabs/Overview.tsx`, `Matchups.tsx`, `Hands.tsx`, `Cards.tsx`, `Games.tsx`, `Sideboard.tsx`, `analysis.css`, `useFilter.ts` (filter in `?bo=&period=&deck=&format=` search params)); Test `AnalysisPage.test.tsx`.

- [ ] **Step 1:** Tests: six tabs switch via URL; filter changes update the header games count; Bo3 + Clockwork filter shows an empty state on every tab (Review Focus 1); Games tab rows link to `/app/matches/:matchId`; tables have header cells.
- [ ] **Step 2:** FAIL. **Step 3:** Implement with Task 2 functions. **Step 4:** PASS. Commit "Analysis: filters and six tabs".

### Task 8: Decks sub-tabs and Match view

**Files:** Modify `src/features/decks/DeckPage.tsx`; Create `DeckOverview.tsx`, `Suggestions.tsx`, `SideboardPlans.tsx`, `src/features/match/MatchPage.tsx`, `match.css`; Test `DeckPage.test.tsx` (extend), `MatchPage.test.tsx`.

- [ ] **Step 1:** Tests: sub-tab URLs `/app/decks/ember-rush/suggestions` etc. render; existing deck tests pass; recent game rows link to the match; match page shows result line ("Won 2–1 vs …" or "Lost …"), one game switcher per game, three charts (life/board/hand) and a turn-by-turn list with `turns` rows; unknown match redirects.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit "Decks: suggestions, sideboard plans, and the match view".

### Task 9: Constructed, Limited, Brawl

**Files:** Create `src/features/constructed/ConstructedPage.tsx`, `src/features/limited/LimitedPage.tsx`, `RunPage.tsx`, `src/features/brawl/BrawlPage.tsx`, `CommanderPage.tsx`, css; Tests per page.

- [ ] **Step 1:** Tests: Constructed format chips switch (`/app/constructed/Historic`) and show that format's rank and decks; Limited lists 6 runs with record and gems, run page shows picks grouped by pack and the deck profile; Brawl lists 4 commanders with pips and records, commander page shows its deck and games.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit "Formats: Constructed, Limited runs, and Brawl commanders".

### Task 10: Ladders, Export, Overlay, Settings, Tutorial, Coach extras

**Files:** Create `src/features/ladders/*`, `src/features/export/ExportPage.tsx` + `src/core/export.ts` (`toCsv(games): string`, `toJson(games): string`), `src/features/overlay/OverlayPage.tsx`, `src/features/settings/SettingsPage.tsx`, `src/features/tutorial/TutorialPage.tsx`; Modify `CoachPage.tsx` (plan line); Tests per page + `src/core/export.test.ts`.

- [ ] **Step 1:** Tests: standings sorted by rating; player profile shows record and match log; adding a note persists in the service; `toCsv` header row `date,deck,format,bo,game,result,opponent,turns,minutes` and one row per game, values with commas quoted; Export Copy calls `navigator.clipboard.writeText` (mocked) with the preview text; Settings theme switch changes `data-theme`; Reset after a ladder note + Sync restores fixture counts and clears the note (Review Focus 4); outward buttons show `NotInLab`; Tutorial has 3 steps and "Start Sync" goes to the dashboard; Coach shows "Lab build: unlimited questions".
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. Commit "Ladders, Export, Settings, Tutorial, Overlay".

### Task 11: Landing, comparison, polish

**Files:** Modify `index.html` (decks count, hero window rows, a Brain section link in the nav/footer), `src/landing/landing.test.ts`, `scripts/shots.mjs` (all sections), `docs/compare/README.md` (+ real `analysis-*`, `matchview`, `settings`, `tutorial` pairs).

- [ ] **Step 1:** Landing test: a link to `app.html#/app/brain` exists; links still resolve. Run taste gate (`gate.mjs dist/index.html --root dist`), fix to PASS/OPEN within 3 rounds.
- [ ] **Step 2:** `npm run shots`; review every screenshot at 390/1024/1440 for overflow (Review Focus 3); fix.
- [ ] **Step 3:** Commit "Landing and comparison updated for the full Lab".

### Task 12: Review, brain log, publish

- [ ] **Step 1:** Brain code-review skill pass; fix findings test-first; append brain entries learned during this build to `entries.ts`; `npm run brain-log`.
- [ ] **Step 2:** Full test, typecheck, build. Push. Read any new third-party file before publishing; republish the artifact (`publish_files` with slug `f5a5df31-6038-4d79-88df-db22eafd61f5`, `list_files` first, mode replace for changed asset names).
