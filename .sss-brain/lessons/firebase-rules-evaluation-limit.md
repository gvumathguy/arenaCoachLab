---
title: Keep Firestore rules within the per-request evaluation limit, and test them with real-size documents.
topic: firebase
projects: [mtgArenaCoach]
updated: 2026-11-24
---
**Problem:** Writes to large documents were denied because rules hit the per-request evaluation limit.
**Fix:** Restructure rules with fewer steps per request and add a rules test using a realistic, full-size document.
**Why:** Firestore caps how much work rules can do per request; small test fixtures never reach the cap.
**Seen in:** mtgArenaCoach Firestore rules.
