# Arena Coach Lab: full build + brain stats — design

Date: 2026-12-01
Status: draft, awaiting approval
Builds on: `2026-12-01-arenacoach-lab-design.md` (palette, type, motion rules, no backend, Fan Content notice all still apply)

## Intent

The live app works. The team wants a **working Lab counterpart**: the same
product, in the new design and motion, across the real app's features, on fake
data, never live. It is what you'd click through to judge whether the redesign
holds up beyond three screens.

Second, the team wants to see **what sssBrain did**: what it helped with,
conflicted with, or was missing, and roughly how much time that saved or cost,
as **clearly labeled estimates** with the reasoning beside each one.

Success: a teammate can open the Lab, go through every player-facing section
of the real app, find the same kinds of information in each, never hit a dead
button, and open a Brain page that explains the brain's value in a way they'd
believe.

## Goals

**Sections** (mirroring the real app's navigation, `app/lib/features/home/sections*.dart`):

| Section | What it shows (from the real app) |
|---|---|
| Dashboard | Overview tiles (win rate, record, deck changes), stat grid (total, best deck, streak, last 10, game length, mulligans, screw/flood, play/draw, most faced), Next steps, Deck health (doing well / watch out), Your games tiles that open Analysis tabs; the existing animated Sync |
| Decks | The existing color-themed tabs, plus sub-tabs: Overview, Suggestions, Sideboard plans, Deck list; Recent matches open the Match view |
| Match view | Summary (result, Bo3 games, what decided it, what to do better), Life / Board / Hand charts per game, key moments, turn by turn |
| Analysis | Filters (Bo1/Bo3/all, period, deck, format) and six tabs: Overview (at a glance, summary, monthly and rolling win rate), Matchups (decks faced, matchup table, did sideboarding help, sideboard plans), Mana & hands (opening hands, mulligans, land counts, screw/flood, curve), Cards (per-card win rate when drawn, trouble card, best card), Games (game list, length, turns), Sideboard (guide by matchup) |
| Coach | The existing chat, plus the plan/quota line the real app shows (fake: "Lab build: unlimited") |
| Constructed | Format views (Standard, Historic, Explorer…) with rank and per-format stats |
| Limited | Runs (draft/sealed events with record and prizes), a run page (picks, deck profile, games) |
| Brawl | Commanders with color identity, per-commander record, a commander deck page |
| Ladders | Ladder list, standings, player profile, match log and notes |
| Export | Pick what to export, preview the CSV/JSON, Copy; Download works locally (the artifact viewer blocks downloads) |
| Overlay | "Coming soon" with what it will do (the real app also has it as coming soon) |
| Settings | Theme, sync folder (fake), plan section (plans and prices shown, no purchase), invite, support, reset data (clears the Lab's own changes) |
| Tutorial | First-run setup steps (turn on Detailed Logs, find Player.log, first Sync) |
| **Brain** | New: see below |

**Navigation:** a left sidebar on desktop and a bottom bar with "More" on
phones, as in the real app, with the new design's motion (sidebar indicator,
page transitions that follow the flow).

**Brain page:**
- Counts by verdict (helped / conflicted / missing / n/a) and by brain part
  (standards, skills, lessons, templates, scripts).
- A list of every brain log entry: when, which part, what happened, verdict.
- **Estimated time**: each entry has a low–high minutes estimate (time saved
  for "helped", time lost for "conflicted" and "missing") and a one-line basis
  ("caught the 48-card fixture bug before it reached the screenshots; finding
  it from a user report would take ~30–60 min").
- Totals as ranges (saved, lost, net), with a plain notice above them:
  *Estimates, not measurements. Nothing timed the work; each figure is a
  judgment explained beside it.*
- Entries keep coming: the build logs new brain hits in `docs/BRAIN_LOG.md`,
  and the page reads the same data.
- Linked from the landing page and the app's sidebar.

## Non-goals

- Admin section, real purchases, real Discord/email, real file reading, any
  backend or network call.
- Porting the real app's analysis engine. Lab statistics are written fresh in
  TypeScript for what each screen shows.
- Every edge case and empty state of the real app; each screen gets its main
  content on rich fake data, plus a sensible empty state where data can be
  filtered to nothing.

## Anti-goals

- **Time-saved numbers presented as measured.** Every figure carries
  "estimate" and its basis.
- Dead buttons. A button either works on fake data or isn't shown; outward
  actions (pay, email, Discord) show what would happen and say "not in the Lab".
- Touching mtgArenaCoach or its Firebase. Wizards card art or mana symbols.
- Breaking what exists: the current 50 tests keep passing.

## Constraints

- Same stack and architecture as the Lab (React, TypeScript, Motion,
  `core/` + `features/`, services with fakes, `useServices()`).
- Hash routes; the build must still publish as a private artifact (no
  downloads, no remote images, storage may throw).
- Charts follow the dataviz skill (form, color formula, real pixel size).
- Motion follows the emil skills (one entrance per container, no stagger on
  frequent UI, reduced motion honored).

## Approaches

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | Extend the React Lab in batches: richer fixtures, per-screen stats in TS | Numbers look right but aren't computed the real app's way; each batch is usable and tested | **Picked by the user** |
| B | Port the real app's analysis engine (~15k lines Dart) to TS | Exact logic, but mostly translation, and the real demo log (2 decks, 10 cards) is too thin to show it | Rejected |
| C | Screens without the logic behind them | Fastest, but buttons go nowhere | Rejected: not "working" |

## Decided by the user

- Approach A. Cover the real app's features in the Lab's design.
- Brain stats for the team, as labeled estimates.
- Admin left out (my proposal, not objected to).

## My calls (correct any of these)

- **Data:** one richer fixture set, made once and deterministic: ~12 decks
  across Standard/Historic/Explorer/Limited/Brawl, ~400 games with per-game
  detail (Bo1/Bo3, game 1 vs post-board, on play/draw, mulligans, lands in
  opener, land drops, turns, length, life/board/hand by turn, cards drawn,
  opponent archetype, sideboard swaps), 6 Limited runs with picks, 4 Brawl
  commanders, 2 ladders with 10 players. Invented card and player names only.
  Existing decks keep their names and records so current tests and the landing
  page stay true (their game histories may grow).
- **Batches** (each ends usable, tested, screenshotted):
  1. Data foundation + filters + navigation shell (sidebar, bottom bar, Brain page)
  2. Dashboard full + Analysis (six tabs)
  3. Decks sub-tabs + Match view
  4. Constructed, Limited, Brawl
  5. Ladders, Export, Overlay, Settings, Tutorial, Coach extras
  6. Landing update, comparison screenshots, review, publish
  The Brain page goes in batch 1 so its data grows with the build.
- **Time estimates** stored with each brain log entry in a typed data file
  (`src/core/brain/entries.ts`) that `docs/BRAIN_LOG.md` is generated from, so
  page and doc never disagree.
- **Settings/reset:** user changes (theme, deck notes, ladder notes) are kept
  in memory and in localStorage when available; Reset clears them.

## Left to the builder

- Exact layouts and charts per screen, within the design system and dataviz rules.
- Fixture contents beyond the shape above.
- The basis wording for each estimate (one line, specific, honest).
