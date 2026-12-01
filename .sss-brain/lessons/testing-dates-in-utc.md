---
title: Fix test dates in UTC so tests pass in any time zone and across daylight-saving changes.
topic: testing
projects: [mtgArenaCoach]
updated: 2026-11-24
---
**Problem:** Tests failed on machines in other time zones and around daylight-saving changes.
**Fix:** Build test dates with DateTime.utc, inject a clock, and keep server-side resets in UTC.
**Why:** Local-time dates shift by hours depending on where and when the test runs.
**Seen in:** mtgArenaCoach test suite.
