---
title: Copy query parameter maps before editing them.
topic: flutter
projects: [mtgArenaCoach]
updated: 2026-11-24
---
**Problem:** Every filter change crashed on web.
**Fix:** Copy with Map.of(...) before modifying the map from the browser query.
**Why:** The router's query parameter map is unmodifiable, so editing it in place throws.
**Seen in:** mtgArenaCoach filters.
