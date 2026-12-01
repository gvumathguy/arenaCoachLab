// Every point where sssBrain came into play while building the Lab, with an
// ESTIMATE of minutes saved (helped) or lost (conflicted, missing). Nothing timed
// the work: each figure is a judgment, and `basis` says what it rests on.
// docs/BRAIN_LOG.md is generated from this file (npm run brain-log). No imports,
// so Node can run the generator straight from the TypeScript source.

export type Verdict = 'helped' | 'conflicted' | 'missing' | 'n/a'
export type BrainKind = 'standards' | 'skill' | 'lesson' | 'template' | 'script' | 'workflow'

export interface BrainEntry {
  n: number
  when: string
  part: string
  kind: BrainKind
  what: string
  verdict: Verdict
  /** What the brain should change, or '—'. */
  change: string
  /** Estimated minutes: saved when helped, lost when conflicted or missing, 0 for n/a. */
  minutes: { low: number; high: number }
  basis: string
}

export const BRAIN_COMMIT = 'b79b6d6'

export const BRAIN_ENTRIES: BrainEntry[] = [
  {
    n: 1, when: 'Setup', part: '`standards.md` intro', kind: 'standards', verdict: 'missing',
    what: "Says SSS builds Flutter apps; nothing on web-only or React projects, so most sections (Flutter, Firebase, ads, store builds) don't apply and there's no guidance for what does.",
    change: 'Add a short "Other stacks" pointer in standards to a web skill or lesson.',
    minutes: { low: 10, high: 20 },
    basis: 'Time spent sorting which of the ~9,000 characters of standards applied to a web app before writing any code.',
  },
  {
    n: 2, when: 'Setup', part: '`new-project` skill', kind: 'skill', verdict: 'conflicted',
    what: 'Entirely Flutter (bundle IDs, iOS/Android baseline, flutterfire). Step 3 (team files) and step 10 (one real test, git on main, decision record) carried over fine.',
    change: 'Make the skill branch on stack; keep steps 3, 8, 10 stack-neutral.',
    minutes: { low: 10, high: 25 },
    basis: 'Reading all ten steps to separate the three that applied from the seven that were mobile-only.',
  },
  {
    n: 3, when: 'Setup', part: '`scripts/sync-brain.sh`', kind: 'script', verdict: 'helped',
    what: 'Worked first try on a non-SSS-org repo; clear output.',
    change: '—',
    minutes: { low: 15, high: 30 },
    basis: 'Copying standards, 9 skills, lessons, templates and the session hook by hand, and getting the hook JSON right.',
  },
  {
    n: 4, when: 'Setup', part: '`sync-brain.sh` forward workflow', kind: 'workflow', verdict: 'missing',
    what: 'Installs `sss-brain-forward.yml` unconditionally. For a personal/test repo that should never push to sssBrain automatically, it had to be deleted by hand.',
    change: 'Add a `--no-forward` flag, or document removing it for test repos.',
    minutes: { low: 5, high: 10 },
    basis: 'Reading the workflow to see what it would push, then removing it and noting why.',
  },
  {
    n: 5, when: 'Setup', part: '`templates/CLAUDE.md`', kind: 'template', verdict: 'conflicted',
    what: 'Flutter-only placeholders, and its Conventions text says the brain loads "through the sss-brain plugin enabled in `.claude/settings.json`", but sync-brain removes the plugin entries and uses a hook instead.',
    change: 'Fix the Conventions line to match the hook; make Stack/Commands stack-neutral.',
    minutes: { low: 10, high: 15 },
    basis: 'Rewriting most placeholders and checking settings.json to find the loading claim was wrong.',
  },
  {
    n: 6, when: 'Setup', part: '`templates/gitignore`', kind: 'template', verdict: 'helped',
    what: 'Secrets block was useful as-is; the rest is Flutter/Android/iOS noise for a web app.',
    change: 'Split secrets from platform sections so web projects can take only the first.',
    minutes: { low: 5, high: 10 },
    basis: 'Writing a keystore/.env/service-account ignore list from memory and checking it covers the team’s secret files.',
  },
  {
    n: 7, when: 'Setup', part: '`templates/PULL_REQUEST.md`', kind: 'template', verdict: 'helped',
    what: 'Stack-neutral; used unchanged.',
    change: '—',
    minutes: { low: 5, high: 10 },
    basis: 'Drafting a PR template with what-changed, why and how-tested sections.',
  },
  {
    n: 8, when: 'Services', part: '`app-architecture` "Adding a service"', kind: 'skill', verdict: 'helped',
    what: 'Abstract + fake + one container + "widgets never call the backend" translated cleanly to TS interfaces + React context. "Streams for live data, futures for actions" mapped to `subscribe` + promises with `useSyncExternalStore`.',
    change: 'Note the React translation in a web section of the skill.',
    minutes: { low: 30, high: 60 },
    basis: 'Designing a testable data layer from scratch; every later screen test reuses the fake-services shape it gave.',
  },
  {
    n: 9, when: 'Services', part: '`app-architecture` layout', kind: 'skill', verdict: 'helped',
    what: '`core/` + `features/` and "pure logic has no Flutter imports" carried over as "no React imports in `core/`" (only `appServices.tsx` touches React).',
    change: 'Same.',
    minutes: { low: 15, high: 30 },
    basis: 'Choosing and documenting a folder structure, and the restructuring a later split usually forces.',
  },
  {
    n: 10, when: 'Landing', part: 'whole brain', kind: 'standards', verdict: 'missing',
    what: "Nothing in the brain covers marketing or landing pages, web copy, or design quality; taste-skill carried all of it (its own gate, copy lint, layout checks). No conflict, but SSS apps do ship web pages (`sssWebsite` is in projects.txt).",
    change: 'A short lesson pointing web/landing work at taste-skill + its gate, and noting the "kit in public/kit, not public/assets" Vite collision.',
    minutes: { low: 0, high: 15 },
    basis: 'taste-skill filled the gap, so little was lost; the high end is finding the Vite assets-folder collision unaided.',
  },
  {
    n: 11, when: 'Landing', part: '`standards.md` "Tests"', kind: 'standards', verdict: 'helped',
    what: '"Report tests as passing only after running them" and "every bug fix gets a test that fails without it" pushed a markup test for a static page (links, h1, Fan Content notice), proven by breaking a link first.',
    change: '—',
    minutes: { low: 10, high: 30 },
    basis: 'A broken "Open the app" link caught by the test instead of by a teammate clicking the shared page.',
  },
  {
    n: 12, when: 'Review', part: '`code-review` skill', kind: 'skill', verdict: 'helped',
    what: 'Generic steps (purpose, architecture, security, error handling, duplication, tests) applied. About 80% of the SSS-specific checks are Flutter/Firebase/ads/store and didn\'t apply. The Flutter item "never notify listeners during teardown / setState after dispose" translated to React and pointed at the real bug found: a ref written during render (StrictMode double render reversed back-navigation slides).',
    change: 'Add a short "web/React" block of checks: no ref/state writes during render, effect cleanup, `useSyncExternalStore` for service data, reduced motion, CSS custom properties not overriding global tokens (a real bug here: per-deck color overrode `--accent`).',
    minutes: { low: 30, high: 60 },
    basis: 'Tracking down "back slides the wrong way sometimes" from a report, which only shows in dev double renders.',
  },
  {
    n: 13, when: 'Review', part: '`standards.md` "Every bug fix gets a test that fails without it"', kind: 'standards', verdict: 'helped',
    what: 'Followed for the direction bug (StrictMode `renderHook` test RED first) and the 48/45-card fixture bug (deck-size test RED first).',
    change: '—',
    minutes: { low: 30, high: 90 },
    basis: 'Two regressions that would otherwise come back silently when fixtures or routing change again.',
  },
  {
    n: 14, when: 'PR', part: '`brain-update` skill', kind: 'skill', verdict: 'conflicted',
    what: 'Says brain changes push straight to `main` with "no review step". The user wanted brain changes reviewed first, so they went to a branch and a pull request.',
    change: 'Raised as a question in the PR: offer a PR path for larger brain changes.',
    minutes: { low: 5, high: 15 },
    basis: 'Weighing the skill against the user’s ask and explaining the choice in the PR.',
  },
  {
    n: 15, when: 'Full build: data', part: '`standards.md` "Tests … pass in any time zone"', kind: 'standards', verdict: 'helped',
    what: 'Led to a fixed `NOW` for every date filter and fixture, so period filters (7/30/90 days) give the same games on any machine and on any day.',
    change: '—',
    minutes: { low: 15, high: 45 },
    basis: 'Date-filter tests that pass today and fail next week or in another time zone, and the debugging that follows.',
  },
  {
    n: 16, when: 'Full build: services', part: '`app-architecture` "a fake for every service"', kind: 'skill', verdict: 'helped',
    what: 'Every new data source (ladders, settings, runs, commanders) went in as an interface with an in-memory fake, so Settings → Reset became four `reset()` calls and every screen test runs on fakes with no setup.',
    change: '—',
    minutes: { low: 20, high: 45 },
    basis: 'Building per-screen mocks for 13 sections, and a reset that touches every store, without one shared pattern.',
  },
  {
    n: 17, when: 'Full build: review', part: '`standards.md` "Every bug fix gets a test that fails without it"', kind: 'standards', verdict: 'helped',
    what: 'Pushed regression tests for the bugs this build found: the hidden chart table that stretched the dashboard to 12,000px, and Sync stamping the real clock. Each test was run against the old code first and failed.',
    change: '—',
    minutes: { low: 20, high: 60 },
    basis: 'A 12,000px page or a clock-dependent value coming back unnoticed after the next chart or service change.',
  },
  {
    n: 18, when: 'Full build: review', part: '`code-review` skill (project copy)', kind: 'skill', verdict: 'missing',
    what: "The Lab's copy of the brain predates sssBrain#3, so its review checklist still has no React items; the render-purity, effect-cleanup and storage checks had to be run from memory again.",
    change: 'Done 2026-12-01: sssBrain#3 merged and the Lab’s copy refreshed to db45f1b, which has the Web/React checks.',
    minutes: { low: 5, high: 10 },
    basis: 'Re-deriving and running the five React checks by hand across the new screens.',
  },
  {
    n: 19, when: 'Full build: screens', part: '`standards.md` "Dates … UTC on the server; shown to a user in their local time"', kind: 'standards', verdict: 'helped',
    what: 'Filters and month buckets stay in UTC against the fixed clock; each game’s date (recent games, match header, games list, runs, ladder log) shows in the player’s own locale and time zone. Review caught the games list still printing UTC and fixed it.',
    change: '—',
    minutes: { low: 5, high: 15 },
    basis: 'Month buckets or "last 7 days" shifting by a day for players far from UTC, found only by someone in another time zone.',
  },
  {
    n: 20, when: 'Brain sync', part: '`brain-sync` skill + `projects.txt`', kind: 'workflow', verdict: 'missing',
    what: 'The Lab was left out of `projects.txt`, so brain-sync never refreshed its copy and the lessons it learned had no way back to sssBrain. Two new lessons (hidden tables, pipes hiding failures) sat in the Lab only.',
    change: 'Done 2026-12-01: [sssBrain#4](https://github.com/schroederssoftwaresolutionsllc/sssBrain/pull/4) added the Lab to `projects.txt` and the two lessons; synced to every project at f8ec9db.',
    minutes: { low: 10, high: 20 },
    basis: 'Reading the sync scripts to find how lessons return, diffing the Lab’s copy against sssBrain, and copying the lessons over by hand.',
  },
  {
    n: 21, when: 'Polish: deck picker', part: 'whole brain (web)', kind: 'lesson', verdict: 'missing',
    what: 'Nothing warned that Vite bundles every component’s CSS into one global sheet. The new picker reused `fmt-chip`, a class the Constructed page already had, and each page took the other’s styles; screenshots caught it.',
    change: 'New lesson `web-css-class-names-collide.md` (prefix classes per feature, grep before adding), sent back through brain-sync.',
    minutes: { low: 10, high: 20 },
    basis: 'Tracing why chips wrapped on phones to a rule in another feature’s stylesheet, then renaming and re-checking both pages.',
  },
  {
    n: 22, when: 'Polish: deck picker', part: '`code-review` skill, Web/React checks', kind: 'skill', verdict: 'helped',
    what: 'The Web/React block (new since sssBrain#3) was checked while building the scrolling strip: every listener and observer it adds is removed on cleanup, and arrow scrolling drops smooth motion under reduced motion.',
    change: '—',
    minutes: { low: 10, high: 25 },
    basis: 'A leaked wheel listener or ResizeObserver showing up later as a slow page after many deck switches.',
  },
  {
    n: 23, when: 'Polish: checks', part: '`standards.md` "Every bug fix gets a test that fails without it"', kind: 'standards', verdict: 'helped',
    what: 'The phone overflow check found the Brain page 442px wide: a markdown link in entry 20 was printed raw. A test that fails on raw link syntax came first; the page now renders it as a link.',
    change: '—',
    minutes: { low: 10, high: 30 },
    basis: 'The next markdown link in an entry breaking phones again, found by a teammate on the shared page.',
  },
  {
    n: 24, when: 'Polish: every step', part: 'Lab lesson `tooling-pipes-hide-failures.md`', kind: 'lesson', verdict: 'helped',
    what: 'The lesson this Lab sent to sssBrain (#4) was followed in every build-and-commit command here: `set -o pipefail` first, so a failing test or build stops the commit.',
    change: '—',
    minutes: { low: 5, high: 15 },
    basis: 'Another broken commit pushed behind a piped `tail`, as happened once before the lesson existed.',
  },
  {
    n: 25, when: 'Palette and cards', part: 'Lab lesson `web-css-class-names-collide.md`', kind: 'lesson', verdict: 'helped',
    what: 'Followed the day after it was written: grepped for card classes and hover rules before adding `card-link`, which turned up hover lifts spread over three stylesheets, one of them on an info card that links nowhere. All moved into one rule.',
    change: '—',
    minutes: { low: 5, high: 15 },
    basis: 'Stacked hover effects (two lifts at once) or an info card that still looks clickable, found later in review.',
  },
  {
    n: 26, when: 'Agent team: sync', part: '`sync-brain.yml` workflow + `projects.txt`', kind: 'workflow', verdict: 'missing',
    what: 'With Actions on, the org token couldn’t push to the Lab (a personal repo), so every brain push sent a "Sync brain to projects" failure email although six projects synced fine.',
    change: 'Done: sssBrain#6 marks the Lab `sessions-only`; the workflow skips it and brain-sync covers it.',
    minutes: { low: 15, high: 30 },
    basis: 'Reading run logs to find the 403 and the cause, plus the noise of failure emails on every push.',
  },
  {
    n: 27, when: 'Agent team: first tester run', part: '`tester` agent + `test-gate` skill', kind: 'skill', verdict: 'helped',
    what: 'Its first release pass found what the main session missed: after installing the agents, `npm test` exited 1 (a self-test picked up by Vitest) while reporting 177 passed. Fixed in the brain before it reached any project.',
    change: '—',
    minutes: { low: 30, high: 90 },
    basis: 'Every SSS project that runs Vitest failing its test command after the next brain-sync, found one CI run at a time.',
  },
  {
    n: 28, when: 'Agent team: web check', part: '`standards.md` "Every bug fix gets a test that fails without it"', kind: 'standards', verdict: 'helped',
    what: 'Writing the web check’s self-test first caught two bugs before it shipped: a malformed URL crashed its server, and a route was read as a routes file when a file of that name sat in the current folder.',
    change: '—',
    minutes: { low: 20, high: 40 },
    basis: 'A release check that hangs or reports nonsense in some projects, debugged from a teammate’s report.',
  },
  {
    n: 29, when: 'Agent team: first runs', part: '`sss-team` skill', kind: 'skill', verdict: 'missing',
    what: 'A session only sees agents that existed when it started, so the freshly synced tester and UX agents couldn’t be called by name. Ran them as general-purpose with their agent files.',
    change: 'Done: sss-team now says how to run an agent synced mid-session.',
    minutes: { low: 5, high: 10 },
    basis: 'One failed call and working out the stand-in.',
  },
  {
    n: 30, when: 'Agent team: first UX run', part: '`ux` agent + `ux-research` skill', kind: 'skill', verdict: 'helped',
    what: 'Turned a five-line brief into two dashboard themes in about five minutes, from untapped, curious and linear, with contrast checked and a reasoned pick. It also flagged that petrol sits between the blue and green mana colors.',
    change: '—',
    minutes: { low: 45, high: 90 },
    basis: 'Finding and vetting references, pulling out their systems and building two comparable mockups by hand.',
  },
  {
    n: 31, when: 'Theme A: tester pass', part: '`tester` agent + `test-gate` skill', kind: 'skill', verdict: 'helped',
    what: 'Failed the Theme A release pass on four things the main session missed: light-theme badge text at 3.1:1, a green label at 4.2:1 on the inner card surface, faint-ink notes at 3.6:1, and a `.tile` restyle leaking onto the Brain page. All fixed and pinned by tests before publishing.',
    change: 'Done: lesson `web-contrast-both-themes-both-surfaces.md` and a test-gate row.',
    minutes: { low: 30, high: 60 },
    basis: 'A shared page with unreadable light-theme text and a drifting Brain page, found by a teammate and fixed after the fact.',
  },
  {
    n: 32, when: 'Theme A: fixes', part: 'Vitest config (`css: false`)', kind: 'lesson', verdict: 'missing',
    what: 'Writing the contrast tests showed the palette check had never read a stylesheet: with `css: false`, `?raw` CSS imports are empty, so "no espresso left" passed while checking nothing. Now reads CSS from disk with a guard.',
    change: 'Done: lesson `testing-vitest-css-raw-empty.md`.',
    minutes: { low: 10, high: 20 },
    basis: 'Tracing why a CSS regex saw no tokens at all, then re-proving the old check really passes.',
  },
  {
    n: 33, when: 'Flutter without the SDK', part: '`test-gate` scripts + `flutter-ci.yml` template', kind: 'skill', verdict: 'helped',
    what: 'Flutter checks moved to CI on pull requests (five apps gained a workflow) and an on-demand install (about 45 s, only when a session needs it), so no session start pays for Flutter.',
    change: '—',
    minutes: { low: 30, high: 90 },
    basis: 'A setup script installing about 1 GB of Flutter at every session start for everyone, or Flutter changes merged with no checks at all.',
  },
  {
    n: 34, when: 'Parity build: real Sync', part: 'lesson `web-react-service-container.md` + standards (services with fakes)', kind: 'lesson', verdict: 'helped',
    what: 'Every screen read data through `useServices()`, so the real Player.log Sync, card data and a switchable demo/player repository went in behind the existing interfaces with almost no screen changes; the fakes stayed for tests.',
    change: '—',
    minutes: { low: 60, high: 180 },
    basis: 'Threading real data through screens that read fixtures directly, and rewriting their tests.',
  },
  {
    n: 35, when: 'Parity build: overlay', part: 'lesson `web-css-class-names-collide.md`', kind: 'lesson', verdict: 'helped',
    what: 'Grepping before reusing `.overlay-picks` found an old rule in settings.css that would have restyled the new live overlay; removed before it shipped. Third sighting, added to the lesson.',
    change: 'Done: lesson updated.',
    minutes: { low: 10, high: 20 },
    basis: 'A broken overlay layout found in screenshots, then traced to another feature’s stylesheet.',
  },
  {
    n: 36, when: 'Parity build: card hover', part: 'whole brain (web testing)', kind: 'lesson', verdict: 'missing',
    what: 'Nothing warned that Motion exit animations may never finish in jsdom: an Escape test waited for the popover to leave the DOM and timed out, though it closed in the browser.',
    change: 'Done: new lesson `testing-motion-exit-jsdom.md` (assert the closed state; check removal in Playwright).',
    minutes: { low: 10, high: 20 },
    basis: 'Debugging a passing-in-browser, failing-in-test close, and finding why other dialogs passed.',
  },
  {
    n: 37, when: 'Parity build: merging', part: 'standards.md "Claude merges its own pull requests"', kind: 'standards', verdict: 'missing',
    what: 'A self-merge through the API acted on a stale pull-request head: two pushed commits were left out of main and out of the published build, found only when the next change was missing code.',
    change: 'Done: lesson `tooling-merge-pr-with-head-sha.md` (merge with `sha` pinned; check each commit reached main).',
    minutes: { low: 10, high: 30 },
    basis: 'Noticing the missing code, tracing it to the PR head, and re-landing the commits in a new pull request.',
  },
]

export const BRAIN_FOOTER = 'Entries 34–37 come from the live-app parity build. Entries 26–33 come from the SSS agent team (sssBrain decision 0003). **Result:** [schroederssoftwaresolutionsllc/sssBrain#3](https://github.com/schroederssoftwaresolutionsllc/sssBrain/pull/3) covers entries 1, 2, 4, 5, 6, 8, 9, 10 and 12 (merged and synced 2026-12-01; the Lab’s copy is now on f8ec9db).'
