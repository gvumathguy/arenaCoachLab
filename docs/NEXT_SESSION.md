# Where things stand (handoff, 2026-12-02)

Read this, `CLAUDE.md`, `docs/PARITY.md`, `docs/PLAY_RULES.md` and `docs/SWAP_PLAN.md` first.
Work delegation-first (`.claude/skills/sss-team/SKILL.md`): ship each change as soon as it
passes, small changes skip the agents, clean up branches and copies after every merge.

## Every merge, in order
1. PR from `claude/<session branch>` into `main` here, merged pinned to the head sha after
   confirming it equals local HEAD; check each commit reached `main`.
2. `npm run deploy:lab` from `main` (Firebase login: the MCP firebase_login link-and-code flow).
3. Copy to `schroederssoftwaresolutionsllc/mtgArenaCoach` branch `gvu-claude`:
   `git subtree pull --prefix=web https://github.com/gvumathguy/arenaCoachLab.git main`, check
   nothing outside `web/` changed, push. Never touch that repo's `main` or the live app's files.
4. Row in `docs/PR_METRICS.md` (until 2026-12-09).
5. `.taste-skill/gate.json` gets rewritten by tools: revert it, never commit it.
6. Branch deletion on GitHub is blocked from cloud sessions; the Lab repo now deletes merged
   branches itself. Delete local worktrees and scratch clones yourself.

## Queue
- **Ladders** (task in progress): steps 1–2 shipped (#60: rules, service, saving, permissions).
  Step 3 (page split into `src/features/ladders/parts/`, join-request approve/decline, Create
  ladder) — see the latest ladder PR. Step 4: 3–4 builders in parallel on full settings and
  phases; results, disputes, edit/delete, raise to mods; organizer tools (mods, pause, lock,
  late penalty, weekly limit, removal); results page with winners and a Discord recap preview.
  Discord posting and any backend wait for the user's go-ahead.
- **Ads** (next big project after ladders and Discord): best places for banner ads.
- **Swap**: decisions listed at the end of `docs/SWAP_PLAN.md` are open with the user.
- **Testing checklist** the user is working down: 1 numbers ✔, 2 real sessions ✔, 3 every game
  type (fixes shipped; some cases need real log lines), 4 a real draft (also confirms the draft
  pop-up stays on top over Arena), 5 everyday use, 6 a Mac.
- Not started, needs the user's explicit go-ahead (writes to the live Firebase project): the
  backend (sign-in, Firestore, RevenueCat, Coach, social, admin).

## Open questions with the user
- Mana screw on the format chart stays brass (recommended) or goes red?
- Which phone store listings are live (swap plan)?
