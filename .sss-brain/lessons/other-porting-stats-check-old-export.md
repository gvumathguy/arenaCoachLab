---
title: When porting an app's stats, check the new numbers against the old app's own data export, and when a shared stat helper changes unit, update every caller and the label beside it.
topic: other
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** The web rewrite of Arena Coach looked right on demo data but disagreed with the live app on real history. Deck records counted games where the old app counted matches (44–31 vs 32–22). Formats followed the deck, not the event, so a deck played in two queues put every game under one format. Games the old app saved without a deck were dropped. After `record()` switched to matches, five screens still showed match numbers next to "games" labels or game counts.
**Fix:** Run the old app's export (CSV/JSON) through the new import code in a scratch test. Compare totals, per-entity records and per-category counts to the old app's own summary files before testing by hand. When a helper's unit changes, grep every caller (`record(`, `winRate(`) and its nearby label. Make the counts beside it the same unit, and keep the other unit under a clear name (`gameWinRate`).
**Why:** Demo fixtures are shaped like the new code's assumptions (all Bo1, one format per deck), so unit and grouping mistakes only show up on real data. A helper's callers keep their old labels when its meaning changes.
**Seen in:** arenaCoachLab PR #45 (`src/core/stats.ts`, `src/core/import/oldAppExport.ts`).
