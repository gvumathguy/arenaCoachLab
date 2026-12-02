---
title: Calls on a remembered File System Access folder can stay pending forever; time them out and give the stuck state its own way back
topic: web
projects: [arenaCoachLab, mtgArenaCoach]
updated: 2026-12-02
---
**Problem:** `queryPermission` or `getFileHandle` on a folder handle restored from IndexedDB sometimes never answers in Chrome, so Sync hung on "Reading". The first fix timed the call out but then stayed "stuck" after Chrome answered again, and a late answer could overwrite newer state.
**Fix:** Wrap every call on a stored handle in a timeout (4 s for permission, 10 s for files) and report `stuck` with fixes (pick again, upload instead). Clear `stuck` on any later answer, not only on success. Bump a generation counter when a call is given up or the source changes, and ignore answers from an older generation. Never call `requestPermission` without a click.
**Why:** A timeout abandons a promise; it does not cancel it. State set on timeout needs a clearing path that does not depend on the abandoned call.
**Seen in:** mtgArenaCoach `app/web/arena_fs.js`; arenaCoachLab PR #69 `src/core/services/logSource.ts`.
