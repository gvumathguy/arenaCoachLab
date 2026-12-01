---
title: Measure every new text color in both themes, on each surface it actually sits on; a dark-only eyeball check misses failures.
topic: web
projects: [arenaCoachLab]
updated: 2026-12-02
---
**Problem:** A dashboard restyle looked right in dark mode, but the tester's release pass measured the light theme: dark text on a brass badge was 3.1:1, a green label on the inner card surface was 4.2:1, and new notes in the "faint" ink were about 3.6:1 in both themes.
**Fix:** For each text color, compute contrast against every background it's used on (page, card, inner card), in dark and light; small text needs 4.5:1. Give text on a colored fill its own per-theme token (`--on-brass`), keep the faint ink for decoration, and pin the pairs in a test.
**Why:** The same token can pass on one surface or theme and fail on another; nested surfaces lower the ratio.
**Seen in:** arenaCoachLab dashboard (Theme A), caught by the tester agent.
