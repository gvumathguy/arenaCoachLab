---
title: When a shared union gains a value, grep for hand-written lists of it and for filters that read it from a parent object
topic: web
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** Adding `Timeless` and `Other` to `Format` compiled cleanly, but the Analysis filter could not pick them and still filtered by the deck's format, not the game's. Saved data also kept the old value: games were re-filed and their decks were not.
**Fix:** After growing a union, grep for string-literal lists (`['Standard', 'Historic', ...]`), option arrays and query-string parsers, and for code that takes the value from a parent record. Keep one exported list. When saved records carry the old value, migrate every record type that holds it, idempotently, with a test on saved data.
**Why:** The compiler checks `Record<Union, ...>` and exhaustive switches; it cannot see a plain array of some of the values or stale saved data.
**Seen in:** arenaCoachLab PR #72 `src/core/analysis/filters.ts`, `src/core/services/deckRepository.ts` `migrate`.
