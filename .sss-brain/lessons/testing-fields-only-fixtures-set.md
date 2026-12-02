---
title: A model field that only fixtures fill hides every fallback; test screens on data shaped like the real importer's output
topic: testing
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** Opponent deck names passed every test and shipped, but a real player saw dashes and colors only. Demo data always set `opponentArchetype`; games synced from the real log never did, and several screens read the field directly.
**Fix:** For every optional model field, keep at least one component test on data produced by the real parser or importer (no demo labels). Read the field through one label helper, never raw in a screen, so the fallback is written once.
**Why:** Fixtures are written to look good, so they fill fields the real pipeline leaves empty. Tests on fixtures then prove the happy path only.
**Seen in:** arenaCoachLab PR #62 (shipped) and PR #70 (fix): `src/core/analysis/formatProfile.ts` `opponentLabel`, `src/features/analysis/opponentTypes.test.tsx`.
