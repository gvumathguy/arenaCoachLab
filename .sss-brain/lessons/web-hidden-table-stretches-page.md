---
title: Wrap a screen-reader-only table in a hidden div; the visually-hidden class alone doesn't shrink a table.
topic: web
projects: [arenaCoachLab]
updated: 2026-12-01
---
**Problem:** A chart's data table, hidden with a visually-hidden class for screen readers, stretched the dashboard to about 12,000px tall and gave phones a long blank scroll.
**Fix:** Put the visually-hidden class on a wrapping `<div>` and keep the `<table>` inside it; add a test that the table sits inside the hidden wrapper.
**Why:** Tables size themselves to their content and ignore the 1px width and height the class sets, so the table still takes up its full height.
**Seen in:** arenaCoachLab charts (`src/components/charts/`).
