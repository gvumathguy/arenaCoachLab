---
title: An automatic step that deletes and then re-creates a user's record must gate both halves with the same check, or be one service call
topic: web
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** A ladder's "correct my report from the log" step deleted the player's result and re-added the corrected one. The re-add was refused on a paused ladder, the delete was not, so the result vanished silently. A shared in-flight promise had a similar shape: a click during a quiet background sync got the quiet run's result and appeared to do nothing.
**Fix:** Make the correction one service action, or check the re-create's conditions before deleting and restore on failure. For shared in-flight work, let the user's click wait for the quiet run and then start its own. Test the refused case (paused, locked, ended), not only the happy one.
**Why:** Two steps with different guards have a state where only the first runs. Reviews find it; tests on the happy path do not.
**Seen in:** arenaCoachLab PR #71 `src/features/ladders/parts/ResultsInbox.tsx`; PR #69 `src/core/services/logSyncService.ts`.
