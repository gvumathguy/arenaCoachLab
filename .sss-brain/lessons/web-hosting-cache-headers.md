---
title: Set hosting cache headers so web users get new builds.
topic: web
projects: [mtgArenaCoach]
updated: 2026-11-24
---
**Problem:** Web users kept running old builds after deploys.
**Fix:** In firebase.json, serve index.html and the service worker with no-cache, and cache hashed assets long-term.
**Why:** Browsers and the service worker cached the entry files, so the new build was never fetched.
**Seen in:** mtgArenaCoach web hosting.
