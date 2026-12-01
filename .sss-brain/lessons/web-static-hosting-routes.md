---
title: Static hosts with no SPA fallback need hash routes, relative asset paths, and storage that may throw.
topic: web
projects: [arenaCoachLab]
updated: 2026-12-01
---
**Problem:** A Vite + React app meant for static hosting (and Claude artifact links) broke on deep links, and its theme toggle crashed in a sandboxed frame.
**Fix:** Use `HashRouter` when the host can't rewrite unknown paths to `index.html`; set `base: './'` in `vite.config.ts`; for a static landing page plus an app, use Vite multi-page `build.rollupOptions.input` (`index.html`, `app.html`). Put copied third-party kits in `public/kit/`, not `public/assets/` (Vite writes its own `assets/`). Wrap every `localStorage` call in try/catch and fall back to a default.
**Why:** Without a rewrite rule the server 404s `/app/decks/x`; sandboxed iframes and private modes can deny storage.
**Seen in:** arenaCoachLab `vite.config.ts`, `src/hooks/useTheme.ts`.
