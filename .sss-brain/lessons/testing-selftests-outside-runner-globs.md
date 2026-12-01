---
title: Don't name a plain Node script `*.test.*` in a project that runs Vitest or Jest; the runner picks it up and fails the suite.
topic: testing
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** The brain's `web-check.test.mjs` (a plain Node script using `assert`) was synced into the Lab. Vitest's default include matched it, found no suite, and `npm test` exited 1 although all 177 real tests passed, so the release gate failed on a green suite. The tester agent caught it on its first release pass.
**Fix:** Name script self-tests `*.selftest.mjs` and run them with `node`; in a project, restrict the runner instead if needed (`test.include: ['src/**/*.test.{ts,tsx}']` or `exclude: ['.claude/**']`).
**Why:** Vitest and Jest treat every file matching their include glob as a suite and fail when it registers no tests, wherever the file lives, including `.claude/skills/`.
**Seen in:** arenaCoachLab release pass, test-gate's web check self-test.
