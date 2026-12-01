# Lab vs live app

Live app screenshots are the mtgArenaCoach QA set (`docs/screens/qa/after`, commit `a2dfa83`, 2026-11-30), copied here read-only. Lab screenshots come from `npm run shots`.

**Read this first:** the live app does far more (overview tiles, next steps, deck health, suggestions, sideboard plans, analysis). The Lab has five fake decks and three screens. Compare the look, the type, the color, and the motion, not the feature count.

What's different by design:
- Palette: muted near-black/blue-gray with espresso and crema accents instead of the purple-accented dark theme; WUBRG kept in standard shades and used only for deck identity.
- Type: Urbanist + DM Mono (taste-skill's dealt pairing) instead of the live app's Inter (with Cormorant Garamond for page titles); large display numbers with tabular figures.
- Motion (not visible in stills): page transitions that follow the flow's direction, a three-step Sync sequence with count-up numbers, a sliding deck-tab indicator in the deck's color, a drawing win-rate ring, chat messages that rise from where they're sent. All honor reduced motion (`lab/dashboard-1440-dark-reduced-motion.png`).

## Dashboard

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/dashboard-1440-dark.png) | ![Live app](real/dashboard-1440-dark.png) |
| 1024 dark | ![Lab](lab/dashboard-1024-dark.png) | ![Live app](real/dashboard-1024-dark.png) |
| 390 dark | ![Lab](lab/dashboard-390-dark.png) | ![Live app](real/dashboard-390-dark.png) |
| 1440 light | ![Lab](lab/dashboard-1440-light.png) | ![Live app](real/dashboard-1440-light.png) |
| 1024 light | ![Lab](lab/dashboard-1024-light.png) | ![Live app](real/dashboard-1024-light.png) |
| 390 light | ![Lab](lab/dashboard-390-light.png) | ![Live app](real/dashboard-390-light.png) |

## Decks

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/decks-1440-dark.png) | ![Live app](real/decks-1440-dark.png) |
| 1024 dark | ![Lab](lab/decks-1024-dark.png) | ![Live app](real/decks-1024-dark.png) |
| 390 dark | ![Lab](lab/decks-390-dark.png) | ![Live app](real/decks-390-dark.png) |
| 1440 light | ![Lab](lab/decks-1440-light.png) | ![Live app](real/decks-1440-light.png) |
| 1024 light | ![Lab](lab/decks-1024-light.png) | ![Live app](real/decks-1024-light.png) |
| 390 light | ![Lab](lab/decks-390-light.png) | ![Live app](real/decks-390-light.png) |

## Coach

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/coach-1440-dark.png) | _no QA screenshot (behind the paywall)_ |
| 1024 dark | ![Lab](lab/coach-1024-dark.png) | _no QA screenshot (behind the paywall)_ |
| 390 dark | ![Lab](lab/coach-390-dark.png) | _no QA screenshot (behind the paywall)_ |
| 1440 light | ![Lab](lab/coach-1440-light.png) | _no QA screenshot (behind the paywall)_ |
| 1024 light | ![Lab](lab/coach-1024-light.png) | _no QA screenshot (behind the paywall)_ |
| 390 light | ![Lab](lab/coach-390-light.png) | _no QA screenshot (behind the paywall)_ |

## Landing (vs the live public page)

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/landing-1440-dark.png) | ![Live app](real/public-1440-dark.png) |
| 1024 dark | ![Lab](lab/landing-1024-dark.png) | ![Live app](real/public-1024-dark.png) |
| 390 dark | ![Lab](lab/landing-390-dark.png) | ![Live app](real/public-390-dark.png) |
