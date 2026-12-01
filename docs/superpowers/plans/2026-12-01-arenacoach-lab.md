# Arena Coach Lab Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A fake, smaller Arena Coach (landing page → dashboard → deck tabs → coach chat) built as a web app to compare its design and motion with the live Flutter app and to exercise and improve sssBrain.

**Architecture:** Vite + React SPA. `src/core/` holds models, fixtures, pure logic and service interfaces with fake implementations, wired in one `AppServices` object provided by React context (the brain's app-architecture model in TypeScript). `src/features/<feature>/` holds screens. Routing with view transitions animated by Motion.

**Tech Stack:** Node 22, Vite, React 19, TypeScript (strict), `motion` (motion/react), `react-router` v7, Vitest + Testing Library + jsdom, Playwright (preinstalled Chromium) for screenshots.

**Spec:** `docs/superpowers/specs/2026-12-01-arenacoach-lab-design.md`

## Global Constraints

- Nothing is written to `schroederssoftwaresolutionsllc/mtgArenaCoach`; no Firebase, no network calls at runtime, no secrets.
- Palette base: muted blues, blacks, grays, espresso. WUBRG use standard, easily identifiable shades: W `#F4ECD0`, U `#4B9FE0`, B `#8A7B8E`, R `#B3261E`, G `#3FA862` (the real app's `mana_theme.dart` values), colorless `#B9B4AA`, gold (multicolor) `#D9B46A`.
- No Wizards card art or official mana symbol files; mana pips are our own SVG circles with letters. Footer carries the Fan Content notice verbatim from the real README.
- Every visible button does something; nothing outside the flow is shown.
- Works at 390, 1024, 1440 px widths, light and dark; honors `prefers-reduced-motion`.
- Caret dependency versions; each dependency beyond the stack above needs a line in `docs/BRAIN_LOG.md` or the README saying why.
- Commits: "Area: user-visible change", ending with the session's attribution lines. Work on `main` locally; the remote is pushed only in Task 10.
- Brain changes go to a `feature/…` branch on sssBrain with a PR; `projects.txt` and sssBrain `main` are not changed.

## Review Focus

1. Pressing Sync twice quickly → second press is ignored while syncing; numbers update exactly once.
2. Deep link / refresh on `/app/decks/:id` with an unknown id → redirects to the dashboard, no crash.
3. Reduced motion on → sync and route transitions complete instantly, final state identical.
4. Empty coach message or whitespace → send button disabled, nothing appended.
5. Long deck names at 390 px → tabs scroll horizontally, no overflow of the page.

---

### Task 1: Scaffold the project and install the brain

**Files:**
- Create: Vite React-TS scaffold in `/home/user/arenacoach-lab` (keep existing `docs/`), `vitest.config.ts`, `src/test/setup.ts`, `src/App.test.tsx`
- Create from sssBrain templates: `CLAUDE.md`, `.gitignore` (merge template), `.github/pull_request_template.md`
- Create: `docs/BRAIN_LOG.md`, `README.md`
- Brain: run `/home/user/sssbrain/scripts/sync-brain.sh /home/user/arenacoach-lab main`

- [ ] **Step 1:** Scaffold with `npm create vite@latest . -- --template react-ts` (into a temp dir and move in if the folder isn't empty), add `motion react-router`, dev deps `vitest @testing-library/react @testing-library/jest-dom @testing-library/user-event jsdom`.
- [ ] **Step 2:** Write `src/App.test.tsx`: `it('renders the landing headline')` → `render(<App/>)`, expect `getByRole('heading', { level: 1 })` to exist.
- [ ] **Step 3:** Run `npx vitest run` → passes against the scaffold's App after giving it an `<h1>`.
- [ ] **Step 4:** Run sync-brain.sh. Delete `.github/workflows/sss-brain-forward.yml` it installs (brain changes go by PR here) and log why.
- [ ] **Step 5:** Fill `CLAUDE.md` from the template (stack, commands `npm run dev|test|build|shots`, "fake data only, never touches mtgArenaCoach"). README: folder table + quick start.
- [ ] **Step 6:** `docs/BRAIN_LOG.md` with a table `| When | Brain part | What happened | Verdict (helped / conflicted / missing / n/a) | Proposed change |`. Add first entries from setup (new-project skill and standards assume Flutter; sync script behavior).
- [ ] **Step 7:** `npm run build` passes; commit "Setup: Vite React app with sss-brain".

### Task 2: Models, fixtures, and pure logic

**Files:**
- Create: `src/core/models.ts`, `src/core/fixtures.ts`, `src/core/mana.ts`, `src/core/stats.ts`
- Test: `src/core/mana.test.ts`, `src/core/stats.test.ts`, `src/core/fixtures.test.ts`

**Interfaces — Produces:**
- `type ManaColor = 'W'|'U'|'B'|'R'|'G'`
- `interface CardEntry { name: string; count: number; colors: ManaColor[]; type: 'creature'|'spell'|'land'|'other' }`
- `interface MatchResult { id: string; deckId: string; playedAt: string /* ISO UTC */; won: boolean; opponentColors: ManaColor[]; onPlay: boolean; turns: number }`
- `interface Deck { id: string; name: string; format: 'Standard'|'Historic'|'Explorer'|'Limited'; colors: ManaColor[]; cards: CardEntry[] }`
- `mana.ts`: `MANA: Record<ManaColor, { fill: string; ink: string; name: string }>` (values from Global Constraints), `deckAccent(colors: ManaColor[]): { solid: string; gradient: string }` (none → colorless, one → its fill, 2+ → linear-gradient through each fill; gold used only for the label "Multicolor")
- `stats.ts`: `winRate(matches: MatchResult[]): number | null` (0..1, null when empty), `record(matches): { wins: number; losses: number }`, `recent(matches, n): MatchResult[]` (newest first), `deckSummary(deck, matches): { record; winRate; lastPlayed: string | null }`
- `fixtures.ts`: `FIXTURE_DECKS: Deck[]` (5 decks: mono-R aggro, UW control, BG midrange, WUBRG-ish 4-color, colorless/artifact Limited deck), `FIXTURE_MATCHES: MatchResult[]` (~60), `SYNC_NEW_MATCHES: MatchResult[]` (6 matches added by a fake sync). Card names generic/invented, not real card names.

- [ ] **Step 1:** Tests: `winRate([])===null`; 3W/1L → `0.75`; `recent` returns newest first and caps at n; `deckAccent([])` uses colorless fill; `deckAccent(['U'])` → solid `#4B9FE0`; `deckAccent(['W','U'])` gradient contains both fills; fixtures: every match's `deckId` exists, every deck has ≥ 1 match, ids unique.
- [ ] **Step 2:** Run `npx vitest run src/core` → FAIL (modules missing).
- [ ] **Step 3:** Implement the four files.
- [ ] **Step 4:** Run → PASS. Commit "Core: deck models, fixtures, and stats".

### Task 3: Fake services and the AppServices container

**Files:**
- Create: `src/core/services/deckRepository.ts`, `syncService.ts`, `coachService.ts`, `appServices.tsx`
- Test: `src/core/services/*.test.ts`

**Interfaces — Produces:**
- `interface DeckRepository { listDecks(): Deck[]; getDeck(id: string): Deck | undefined; matchesFor(deckId: string): MatchResult[]; allMatches(): MatchResult[]; addMatches(m: MatchResult[]): void; subscribe(fn: () => void): () => void }` + `InMemoryDeckRepository(decks, matches)`
- `type SyncPhase = 'idle'|'reading'|'parsing'|'merging'|'saved'`; `interface SyncService { phase: SyncPhase; lastSyncedAt: string | null; sync(): Promise<{ added: number }>; subscribe(fn): () => void }` + `FakeSyncService(repo, newMatches, { stepMs = 700 })`. `sync()` while not idle/saved returns the in-flight promise (Review Focus 1). Second successful sync adds 0 (matches already merged, deduped by id).
- `interface CoachService { ask(question: string, deckId: string | null): Promise<string> }` + `FakeCoachService({ delayMs = 900 })`: picks a canned answer by keyword (`mulligan`, `sideboard`, `matchup`, `land`/`mana`, fallback), filling in deck name and win rate when a deck is given.
- `interface AppServices { decks: DeckRepository; sync: SyncService; coach: CoachService }`, `createFakeServices(opts?: { stepMs?: number; delayMs?: number }): AppServices`, `<ServicesProvider services>`, `useServices(): AppServices`, `useRepoVersion()` (re-render on repo change via `useSyncExternalStore`).

- [ ] **Step 1:** Tests with `stepMs: 0`, `delayMs: 0`: sync goes through phases in order (record via subscribe) and ends `saved`; adds 6 matches; calling `sync()` twice concurrently adds 6 total and returns the same promise; second sync adds 0; coach answer to "mulligan" mentions "mulligan"; with deckId includes the deck name; `getDeck('nope')` undefined.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit "Core: fake deck, sync, and coach services".

### Task 4: Design system, references, and app shell

**Files:**
- Create: `src/styles/tokens.css`, `src/styles/base.css`, `src/components/` (`Button.tsx`, `ManaPips.tsx`, `PageTransition.tsx`), `src/routes.tsx`, `src/features/shell/AppShell.tsx`, `src/hooks/useReducedMotion.ts` (wrap Motion's)
- Create: `docs/design/REFERENCES.md`
- Test: `src/routes.test.tsx`

**Interfaces — Produces:** routes `/` (Landing), `/app` (Dashboard), `/app/decks/:deckId` (Deck), `/app/coach?deck=:id` (Coach); unknown deck id → `<Navigate to="/app">`. `Button` props `{ variant: 'primary'|'ghost'; onClick; children; disabled? }` with press scale feedback. `ManaPips({ colors, size })`. CSS custom properties `--bg`, `--surface`, `--surface-2`, `--ink`, `--ink-muted`, `--accent` (muted blue), `--espresso`, `--line`, `--mana-w|u|b|r|g|c`, for both `[data-theme=dark]` (default) and `light`.

- [ ] **Step 1:** Recon: Taste Engine `extract_website` on https://curious.co/ (poll, then read type/spacing/layout/components). Browse awwwards.com and dribbble.com with Playwright for dashboard/app references (screenshots to scratchpad only). Write `docs/design/REFERENCES.md`: what was taken (patterns, not assets) and the final token values.
- [ ] **Step 2:** Read the emil skills `animate`, `choreograph`, `apple-design` before writing motion; log which applied in BRAIN_LOG only if brain-related (otherwise in REFERENCES.md).
- [ ] **Step 3:** Tests: `/app/decks/nope` renders the dashboard heading; `/app/coach?deck=<id>` shows that deck's name; theme toggle sets `data-theme` on `<html>`.
- [ ] **Step 4:** Run → FAIL. **Step 5:** Implement tokens, shell (top bar: logo → `/`, theme toggle, Fan Content footer), router with `AnimatePresence` route transitions (instant under reduced motion). **Step 6:** Run → PASS. Commit "Design: tokens, shell, and routed transitions".

### Task 5: Landing page

**Files:** Create `src/features/landing/Landing.tsx`, `landing.css`; Test `src/features/landing/Landing.test.tsx`

- [ ] **Step 1:** Follow taste-skill's process (brief → copy first → its gate armed with `--start http://localhost:5173/ --kind software --category "MTG Arena companion app" --primary "Open the app"`). Sections: hero with real product UI (a live-rendered mini dashboard, not a screenshot), three short feature sections (Sync, Deck tabs, Coach), closing CTA. Copy through humanizer before committing.
- [ ] **Step 2:** Test: clicking "Open the app" navigates to `/app` (dashboard heading visible). Run → FAIL, implement, run → PASS.
- [ ] **Step 3:** taste-skill gate passes (or waivers recorded with reasons). Commit "Landing: Arena Coach landing page".

### Task 6: Dashboard with Sync

**Files:** Create `src/features/dashboard/Dashboard.tsx`, `SyncButton.tsx`, `DeckGrid.tsx`, `StatTiles.tsx`, `dashboard.css`; Test `Dashboard.test.tsx`

- [ ] **Step 1:** Tests (services with 0ms): shows overall record from fixtures; clicking Sync shows phase labels and ends with "Synced · 6 new games"; overall games count rises by 6; Sync button `aria-busy` and disabled while running; clicking a deck card navigates to `/app/decks/:id`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement: Sync sequence animation (button morph → step indicator → numbers count up), deck cards with mana accent edge and pips, staggered entrance once per visit. **Step 4:** PASS. Commit "Dashboard: animated sync and deck grid".

### Task 7: Deck tabs

**Files:** Create `src/features/decks/DeckPage.tsx`, `DeckTabs.tsx`, `DeckList.tsx`, `RecentMatches.tsx`, `decks.css`; Test `DeckPage.test.tsx`

- [ ] **Step 1:** Tests: renders tab per deck with selected tab `aria-selected`; clicking another tab changes URL and heading; arrow keys move between tabs; shows record and win rate as `NN%`; "Ask the coach about this deck" navigates to `/app/coach?deck=<id>`; at 390px tab list has `overflow-x: auto` (class check).
- [ ] **Step 2:** FAIL. **Step 3:** Implement: shared-layout tab indicator in the deck's accent, content crossfade on switch, decklist grouped by type. **Step 4:** PASS. Commit "Decks: color-themed deck tabs".

### Task 8: Ask the Coach

**Files:** Create `src/features/coach/CoachPage.tsx`, `Message.tsx`, `coach.css`; Test `CoachPage.test.tsx`

- [ ] **Step 1:** Tests: with `?deck=` header shows deck name and a back link to that deck; whitespace-only input keeps Send disabled; sending appends the user message then a typing indicator then the reply; 3 suggested questions are buttons that send themselves.
- [ ] **Step 2:** FAIL. **Step 3:** Implement: messages enter with spring, typing indicator, auto-scroll, back to deck. **Step 4:** PASS. Commit "Coach: canned deck-aware chat".

### Task 9: Screenshots, comparison, and polish pass

**Files:** Create `scripts/shots.mjs` (`npm run shots`), `docs/compare/README.md`, `docs/compare/lab/*.png`, `docs/compare/real/*.png`

- [ ] **Step 1:** `shots.mjs`: build + `vite preview`, Playwright at 390/1024/1440 × dark/light for `/`, `/app`, `/app/decks/<first>`, `/app/coach?deck=<first>`, plus one with reduced motion; deviceScaleFactor 2.
- [ ] **Step 2:** Copy matching real-app screenshots from `/home/user/mtgarenacoach/docs/screens/qa/after` into `docs/compare/real/` (read-only copy). `docs/compare/README.md` pairs them in a table per screen/width.
- [ ] **Step 3:** Review the shots myself; fix overflow/contrast issues (Review Focus 5); run emil `review-animations`-style pass via the `improve-animations` checklist on the motion code. Full `npm test` and `npm run build` pass. Commit "Docs: Lab vs live app comparison screenshots".

### Task 10: Review, publish, push

- [ ] **Step 1:** Run the brain's code-review skill on the Lab; fix findings; log how it fit a non-Flutter project.
- [ ] **Step 2:** Publish `dist/` as a private artifact (`publish_files`, read `guide` topic pages first).
- [ ] **Step 3:** Push to private `gvumathguy/arenaCoachLab` (create it if the tools allow; otherwise ask the user to create an empty private repo, then `add_repo` and push).

### Task 11: sssBrain improvements PR

**Files (sssBrain, branch `feature/web-projects-and-lab-findings`):** chosen from BRAIN_LOG verdicts — expected: a new lesson or skill section for React/web projects (architecture translation, testing, motion), `new-project` skill handling non-Flutter stacks, sync-brain note about personal/test repos and the forward workflow; `standards.md` only if a rule truly applies to every session and stays < 9,500 chars.

- [ ] **Step 1:** Use the brain-update and sss-lessons skills to make the changes; run `python3 scripts/build-lesson-index.py` if lessons change and `claude plugin validate .` if available.
- [ ] **Step 2:** Push the branch, open a PR using the brain's PR template, link the Lab and BRAIN_LOG. Do not merge; do not run brain-sync (offer it for after merge).
