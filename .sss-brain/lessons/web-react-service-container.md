---
title: In React apps, keep the services container and fakes, and never write refs or state during render.
topic: web
projects: [arenaCoachLab]
updated: 2026-12-01
---
**Problem:** The Flutter architecture rules had no web equivalent, and two React bugs slipped in: a ref written during render (StrictMode's double render reversed back-navigation animations) and a per-item CSS color that overrode the global `--accent` token (a chat bubble turned red with dark text).
**Fix:** Same shape as app-architecture: `src/core/` (models, pure logic, no React imports), `src/core/services/` (an interface + a fake per service, built in one `createServices()`), `src/features/<feature>/`. Provide services with React context; read live data with `useSyncExternalStore(service.subscribe, getSnapshot)`. Write refs only in effects. Give per-item colors their own variable (`--deck`), never reuse a global token name.
**Why:** React may render twice before committing, so render must be pure; CSS custom properties cascade into every child, buttons included.
**Seen in:** arenaCoachLab `src/hooks/useFlowDirection.ts`, `src/features/coach/coach.css`.
