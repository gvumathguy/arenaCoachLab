# PR metrics (2026-12-02 to 2026-12-09)

A week of numbers to see what the SSS process (lessons, code review, tester
agent) catches and what it costs. One row per pull request, filled in by the
session that opens it (see CLAUDE.md). Times are UTC.

- **Asked:** when the request arrived (`date -u` when it arrives; earlier rows are estimates, marked ~).
- **Live:** when the deploy finished (or merged, for changes that don't deploy).
- **Minutes:** Asked to Live.
- **Review / Tester:** problems the code-review skill and the tester's passes found before merge (count, then a few words each). "0" when they ran and found nothing.
- **After live:** problems the user found after it went live, added when they report one, with the PR that fixed it.
- **Rounds:** tester passes run (a failed pass plus the rerun is 2).
- **Tokens:** from 2026-12-02 08:00, each agent's token count from its completion notice (k = thousand), to see whether the agents and the brain cost less per change over time. The coordinator's own tokens are not visible to it and are not counted.

| PR | What | Asked | Live | Minutes | Review | Tester | After live | Rounds | Tokens |
|---|---|---|---|---|---|---|---|---|---|
| [#54](https://github.com/gvumathguy/arenaCoachLab/pull/54) + [#55](https://github.com/gvumathguy/arenaCoachLab/pull/55) | Coach without a deck; clearer light theme; ladder notes dropped; Coach icon; opening hand in the play by play | ~01:55 | 03:33 | ~98 | 1: "Kept 7" shown when the log had no hand | Pass 1 FAIL: light-theme text over the mosaic and tinted surfaces under 4.5:1 (sub line, legend, Connect link, deck names, Coach plan line ~3:1); --bg-raise matched --bg. Pass 2 PASS. Also found by the coordinator: vitest ran agents' worktrees (208 files) | | 2 |

| [#56](https://github.com/gvumathguy/arenaCoachLab/pull/56) | Game types for item 3 (match results, draws, Brawl commander, kept cards, Bo, sideboard swaps); Coach back link | ~02:58 (investigator started) / 03:14 (back link) | 03:55 | ~57 / 41 | Investigator: 10 bugs as failing tests before the user's games. Reviewer: APPROVE + 4 Medium (filled-in play/draw, winningTeamId 0 in room results, draws in Last 10/streaks, derived outcome stored as Arena's) + 7 Low | Pass 1 FAIL: light draw chip 4.44:1 on the deck wash. Pass 2 PASS | | 2 |
| [#58](https://github.com/gvumathguy/arenaCoachLab/pull/58) | Tutorial opens Settings › Arena log; Analysis/Brain filters remembered for the session; Games rows open the match on that game; red `--warn` for warnings; landing previews redrawn from the app | 03:19 (filters) to 04:09 (red) | 04:46 | 87 (filters) / 37 (red) | Tutorial/filters reviewer: APPROVE + Mediums fixed in the branch. Combined reviewer: APPROVE, 0 High/Medium, 4 Low (mana screw still brass, reconnect button brass in warn box, row text not selectable, duplicate gameNo picks first) | Release pass PASS (547 tests, web-check 54, contrast warn ≥4.64, landing ≥5.34). Landing taste gate PASS in the build | | 1 |
| [#59](https://github.com/gvumathguy/arenaCoachLab/pull/59) | Analysis: All formats sticks; Reset filters | 04:49 | 04:55 | 6 | Coordinator self-review (agents at cap): 0 | Coordinator release checks (suite, build, web-check 54, Chromium flow): PASS | | 1 |
| [#60](https://github.com/gvumathguy/arenaCoachLab/pull/60) | Ladders core from the live app (rules, service, saving, permissions, auto-confirm); deck page Analysis button | 04:20 / 05:10 | 05:17 | 57 / 7 | APPROVE + 4 Medium (startSeason guard, reload auto-confirm, deep load validation, account delete keeps ladders) + 4 Low | Pass 1 PASS (dark Loss badge 4.48:1, pre-existing; join request has no UI). Pass 2 PASS after fixes | | 2 |
| [#61](https://github.com/gvumathguy/arenaCoachLab/pull/61) | Draft overlay pop-up (Document PiP, two lists, late rule, sideboard hint) | 03:57 | 05:19 | 82 | CHANGES: 1 High (user's sideboard rule missing from copy) + 3 Medium (pack size mid-draft, async open vs unmount, shared ref count) + 6 Low | PASS (contrast note on "Live" label sampling) | | 1 |
| [#62](https://github.com/gvumathguy/arenaCoachLab/pull/62) | Opponent decks named by MTGTop8 archetype, generic type underneath | 04:37 | 05:25 | 48 | APPROVE + 2 Medium (credit only on Matchups; cached index pages never refresh) + 4 Low | Coordinator browser check (tester skipped for speed): PASS | 1 (2026-12-02, owner): real Pioneer games still show opponent decks as colors only; fix in `claude/archetype-names` | 1 |
| [#63](https://github.com/gvumathguy/arenaCoachLab/pull/63) | Play by play: only what happened on each turn | 05:04 / 05:32 | 05:37 | 33 / 5 | Coordinator self-review: 0 | Suite + typecheck (small change, no agents) | | 0 |
| [#64](https://github.com/gvumathguy/arenaCoachLab/pull/64) | Brain sync: ship as it passes, small changes skip agents, clean up | 05:32 | ~05:45 (merged) | ~13 | sssBrain checks | n/a | | 0 |
| [#65](https://github.com/gvumathguy/arenaCoachLab/pull/65) | Swap plan document | 05:54 | ~06:05 (merged) | ~11 | n/a (document) | n/a | | 0 |
| [#66](https://github.com/gvumathguy/arenaCoachLab/pull/66) | Ladders step 3: page in parts, join requests, Create ladder | 05:54 | 06:04 | 10 | Coordinator self-review: 0 | Coordinator browser check (360/1280, both themes): PASS | | 1 |
| [#68](https://github.com/gvumathguy/arenaCoachLab/pull/68) | Full live-vs-Lab feature audit (712 behaviours); owner's decisions and the queue; Tokens column | ~06:20 (paused 06:28 to 08:02, usage limit) | 08:20 (merged) | ~26 working | n/a (document) | n/a | | 0 | 4 audit agents: 395k + 400k + 409k + 410k = 1,614k after the pause (their first minutes before it are not counted) |
| [#69](https://github.com/gvumathguy/arenaCoachLab/pull/69) | Sync on open; stuck and empty folders; standing sync warnings; tests for the folder reader | 08:06 | 08:29 | 23 | CHANGES: 3 Medium (stuck never clears, click joins a quiet run, failed wiped by an unchanged read) + 2 Low; design check: side-bar border | Coordinator release checks (suite 783, build, 360/1280 smoke): PASS | | 1 | builder 206k + 228k (fix round); reviewer 73k |
| [#70](https://github.com/gvumathguy/arenaCoachLab/pull/70) | Opponent decks: name or colors-and-style type on every game, everywhere; looser matching; export columns and formula guard | 08:06 (reported ~06:30, before the usage pause) | 08:40 | 34 | APPROVE + 5 Medium (CSV formula guard, 2-staple tie names a deck, namesake short name, card list load and flicker, style bias) + 3 Low | Coordinator release checks (suite 817, build, smoke): PASS; first run failed on the data rebuild landing mid-test | | 1 | builder 191k + 223k (fix round); reviewer 81k |
| [#71](https://github.com/gvumathguy/arenaCoachLab/pull/71) | Ladders player side: join/leave, Bo3 score (always 2-0 bug), confirm and dispute, results from the Arena log | 08:12 | 13:04 (usage pause 08:41 to 13:02) | ~31 working | CHANGES: 2 High (result lost on a paused ladder; wrong opponent on a shared Arena name) + 4 Medium + 5 Low | Coordinator release checks (suite 888, build, smoke): PASS; builder ran 360/1280 both themes | | 1 | builder 299k + 325k (fix round); reviewer 85k |
| [#72](https://github.com/gvumathguy/arenaCoachLab/pull/72) | Real Limited runs and Brawl commanders; Timeless and Other; Brawl variants; streak by matches | 08:15 | 13:08 (same pause) | ~32 working | APPROVE + 4 Medium (Analysis filter lacks the new formats, migrate skips decks, commander per deck not per game, dead run link) + 6 Low | Coordinator release checks (suite 963, build, smoke): PASS | | 1 | builder 288k + 322k (fix round); reviewer 104k |
Notes: from #69 the tester agent was replaced by the coordinator's scripted release checks (suite, build, 360/1280 smoke with console errors) to save tokens; reviewers ran on every change. Token counts are as each agent's completion notice gave them.
Notes: #54 merged a stale head on GitHub; #55 carried the missing commits (the deploy was already built from the full branch).

## Totals (filled in at the end of the week)

- PRs:
- Problems caught before merge (review / tester):
- Problems found after live:
- Median minutes from asked to live:
- Tester passes per PR:
