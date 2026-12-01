---
title: Load the data a screen needs before the screen reads it, never fire-and-forget from main.
topic: flutter
projects: [peoplesMarket]
updated: 2026-11-24
---
**Problem:** Categories loaded in main raced with the screens that read them, so screens sometimes showed empty data.
**Fix:** Load in a controller's init or a FutureBuilder, and show a loading state until it's ready.
**Why:** An un-awaited future in main finishes at an unpredictable time relative to first build.
**Seen in:** peoplesMarket categories.
