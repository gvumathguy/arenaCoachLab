---
title: With `css: false` in Vitest, importing a stylesheet (even with `?raw`) gives an empty string; read CSS from disk in tests.
topic: testing
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** A test checked that no stylesheet still used an old color name, by importing every `.css` file with `?raw`. It passed for weeks while reading nothing: `css: false` (common, for speed) turns CSS imports into empty strings.
**Fix:** Read stylesheets with `fs.readFileSync` (add `/// <reference types="node" />` to that test file only), and add a guard assertion that the CSS read isn't empty.
**Why:** Vitest's `css` option controls CSS imports, `?raw` included; a check over empty text always passes.
**Seen in:** arenaCoachLab palette test.
