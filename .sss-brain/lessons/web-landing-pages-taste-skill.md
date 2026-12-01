---
title: Build marketing and landing pages with taste-skill and run its gate; copy only the kit files the page uses.
topic: web
projects: [arenaCoachLab]
updated: 2026-12-01
---
**Problem:** The brain has no guidance for landing pages, web copy, or design quality, so pages fall back to generic templates.
**Fix:** Use the taste-skill plugin: deal the hero and parts with its scripts, pass the client's colors with `start.mjs brand`, write copy first, then build and run `gate.mjs` (3 rounds) until `GATE: PASS` or `OPEN`, recording waivers with reasons. In a Vite project, build the landing as a static page with the kit in `public/kit/`, then delete unused kit parts (other UI fragments, demos, catalogs) before shipping. Self-host fonts if the host blocks Google Fonts.
**Why:** The gate catches what reviews miss (heading nouns, contrast, repeated actions, phone overflow); the full kit is about 38 MB and mostly demos.
**Seen in:** arenaCoachLab `index.html`, `docs/design/landing-plan.md`.
