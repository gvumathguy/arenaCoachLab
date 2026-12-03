# Where things stand (handoff, 2026-12-02)

Read this, `CLAUDE.md`, `docs/PARITY_AUDIT.md` (the full live-vs-Lab audit, 712 behaviours), `docs/PLAY_RULES.md` and `docs/SWAP_PLAN.md` first.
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

## Decisions from the owner (2026-12-02, second session)
- Mana screw on the format chart stays brass.
- Backend: build the real services (sign-in, Firestore in the live shape, RevenueCat, Coach) and
  test them against the Firebase **emulator only**. The setting that uses them stays off; no reads,
  writes or deploys against the live project. (SWAP_PLAN 3.1, 3.2)
- Phone stores: order is backend, then the swap, then store apps as their own project. Assume the
  app will be on both stores; unpublish nothing meanwhile. Which listings are live is unknown.
- Ads: reference research and 2-3 placement mockups only; build nothing until the owner picks.
- Deck tracker during games and card ideas: build now (the swap itself is not imminent).
- The real-game tests (checklist items 3-6) wait; the owner comes back to them.
- Opponent decks: always the MTGTop8 archetype name when the cards fit, and always the deck type
  as colors + style (aggro, control, midrange, tempo...) too.
- Measure whether agents and the brain pay off: `docs/PR_METRICS.md` now has a Tokens column
  (each agent's token count from its completion notice). Keep filling it in.

## Queue (from `docs/PARITY_AUDIT.md`; nothing here needs the owner)
Shipped 2026-12-02 (all live on arenacoach-lab and copied to `gvu-claude`): #69 sync gaps, #70 and
#75 opponent names and archetype lists, #71 and #74 ladders (player and organizer sides), #72 real
runs and commanders, #77 first run, #78 page filters, #81 deck tracker, #82 site pages, old links
and settings, #83 Sync in the top bar, #80 decklist wording.
In progress (builders in worktrees; reviewed, fixing findings): `claude/deck-page` (card ideas,
swaps, per-card rates, versions, deck Matchups; storage fixes), `claude/backend-emulator-1` (real
sign-in and Firestore behind `CONFIG.backend`, off; emulator only), `claude/overlay-parity` (draft
overlay), `claude/polish-1` (shell `.sheet` class collision, tutorial at 320px, sidebar height).
Shipping is scripted: test, build, smoke at 360/1280, PR, merge pinned to the head, deploy, subtree
pull (the steps under "Every merge"); keep a `lab-main` worktree on `origin/main` for deploys.

More decisions from the owner (2026-12-02, later):
- What is free and what is paid: parked. Functionality first; add no new plan locks.
- Sign-in is required at the swap, as live (no guest mode once the backend is on).
- No decklist legality lookup: Arena only lets a player play a legal deck.
- Where the Lab can do something better or cheaper than live, do it; never miss what live does.
- sssBrain is attached to this work: send lessons there and sync (done for the first four).
- One Sync control, in the top bar (done, #83).

Next after the in-progress work: move the games store from the single localStorage blob to
IndexedDB (a player with ~2,000 games is near the quota; the deck-page change adds a visible
"storage is full" failure and stores each deck list once, but the store itself must move).

Next, in this order:
1. Ladders organizer side: all 16 settings and Edit ladder (live defaults: Bo3), start/pause/lock,
   mods, remove, delete, decklists, results page with a Discord recap preview (no posting).
2. First-run tutorial (live's six steps, shown automatically) and the first-sync checklist; the
   Sync button in every section header.
3. Filters on the dashboard, deck and format pages (period, Bo1/Bo3, queue, deck, set), and the
   missing Analysis periods (this month, seasons, custom range).
4. Deck tracker during games; card ideas and the deck page gaps (suggested list with swaps, key
   cards, per-card win rate, mana curve, version history, deck Matchups).
5. The missing analysis cards (audit part 2, gap 5), next-steps rules, export as live's 7 tables
   with the CSV formula guard.
6. Settings gaps (System theme, display size, season day, Discord name, version label); site pages
   (about, contact, support, privacy, terms, privacy choices, guides, 404, manifest, og tags);
   routes so `/app`, `/p/<id>`, `/l/<id>` keep working.
7. Draft overlay: ratings for sets not bundled, fuller ranking, up to three builds, Choose your set.
8. Backend against the emulator (decision above): auth, repository in the live shape, Coach with
   server quota and safety, support tickets, blocking, admin tools, ladders and sharing for real.
9. Ads: mockups only. Swap plan: update section 6 item 7 with the phone-store decision.

## Open questions with the owner
- Moderators ruling on a dispute they are in: live allows it and the Lab matches; the coordinator recommends blocking it (organizer excepted when alone). Waiting for the owner.
- Card ideas: search Scryfall for legal cards that fit a slot, as live does (also restores the banned/rotated flag)? Today ideas come only from the player's own cards.
- **Paywall (parked by the owner):** the Lab locks Analysis tabs (Matchups, Mana & hands, Cards, Sideboard) and older
  replays behind Pro; the live app says every stat and analysis is free. Keep the Lab's paywall or
  make them free as live? Left as is until answered.
- New plan ids (`mtgac_pro_*`, `mtgac_procoach_*`) are unknown to the live purchase handling, and
  ad-free can't be bought on the Lab's Plans page: confirm the plan line-up.
- Other swap decisions: end of `docs/SWAP_PLAN.md`.
