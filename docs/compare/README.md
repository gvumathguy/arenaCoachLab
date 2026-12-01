# Lab vs live app

Live app screenshots are the mtgArenaCoach QA set (`docs/screens/qa/after`, commit `a2dfa83`, 2026-11-30), copied here read-only. Lab screenshots come from `npm run shots`.

**Read this first:** the Lab now covers every player-facing section of the live app on made-up data (14 decks, 405 games, 6 Limited runs, 4 Brawl commanders, 2 ladders). Compare look, type, color and motion; the numbers are fake and the live app's analysis is deeper in places.

What's different by design:
- Palette: muted near-black/blue-gray with espresso and crema accents instead of the purple-accented dark theme; WUBRG kept in standard shades and used only for deck identity. Chart colors are validated for color blindness in both themes.
- Type: Urbanist + DM Mono instead of the live app's Inter (with Cormorant Garamond for page titles).
- Motion (not visible in stills): page transitions that follow the flow's direction, the sidebar's sliding highlight, the three-step Sync with count-up numbers, deck tabs' sliding indicator in the deck's color, chart crosshairs and tooltips, chat messages that rise from where they're sent, the phone "More" sheet. All honor reduced motion (`lab/dashboard-1440-dark-reduced-motion.jpg`).
- Sections with no live screenshot (Coach, Constructed, Limited, Brawl, Ladders, Export) are shown Lab-only; the Brain page exists only in the Lab.

## Dashboard

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/dashboard-1440-dark.jpg) | ![Live app](real/dashboard-1440-dark.png) |
| 1024 dark | ![Lab](lab/dashboard-1024-dark.jpg) | ![Live app](real/dashboard-1024-dark.png) |
| 390 dark | ![Lab](lab/dashboard-390-dark.jpg) | ![Live app](real/dashboard-390-dark.png) |
| 1440 light | ![Lab](lab/dashboard-1440-light.jpg) | ![Live app](real/dashboard-1440-light.png) |
| 1024 light | ![Lab](lab/dashboard-1024-light.jpg) | ![Live app](real/dashboard-1024-light.png) |
| 390 light | ![Lab](lab/dashboard-390-light.jpg) | ![Live app](real/dashboard-390-light.png) |

## Decks

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/decks-1440-dark.jpg) | ![Live app](real/decks-1440-dark.png) |
| 1024 dark | ![Lab](lab/decks-1024-dark.jpg) | ![Live app](real/decks-1024-dark.png) |
| 390 dark | ![Lab](lab/decks-390-dark.jpg) | ![Live app](real/decks-390-dark.png) |
| 1440 light | ![Lab](lab/decks-1440-light.jpg) | ![Live app](real/decks-1440-light.png) |
| 1024 light | ![Lab](lab/decks-1024-light.jpg) | ![Live app](real/decks-1024-light.png) |
| 390 light | ![Lab](lab/decks-390-light.jpg) | ![Live app](real/decks-390-light.png) |

## Match view

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/matchview-1440-dark.jpg) | ![Live app](real/matchview-1440-dark.png) |
| 1024 dark | ![Lab](lab/matchview-1024-dark.jpg) | ![Live app](real/matchview-1024-dark.png) |
| 390 dark | ![Lab](lab/matchview-390-dark.jpg) | ![Live app](real/matchview-390-dark.png) |
| 1440 light | ![Lab](lab/matchview-1440-light.jpg) | ![Live app](real/matchview-1440-light.png) |
| 1024 light | ![Lab](lab/matchview-1024-light.jpg) | ![Live app](real/matchview-1024-light.png) |
| 390 light | ![Lab](lab/matchview-390-light.jpg) | ![Live app](real/matchview-390-light.png) |

## Analysis: overview

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/analysis-overview-1440-dark.jpg) | ![Live app](real/analysis-overview-1440-dark.png) |
| 1024 dark | ![Lab](lab/analysis-overview-1024-dark.jpg) | ![Live app](real/analysis-overview-1024-dark.png) |
| 390 dark | ![Lab](lab/analysis-overview-390-dark.jpg) | ![Live app](real/analysis-overview-390-dark.png) |
| 1440 light | ![Lab](lab/analysis-overview-1440-light.jpg) | ![Live app](real/analysis-overview-1440-light.png) |
| 1024 light | ![Lab](lab/analysis-overview-1024-light.jpg) | ![Live app](real/analysis-overview-1024-light.png) |
| 390 light | ![Lab](lab/analysis-overview-390-light.jpg) | ![Live app](real/analysis-overview-390-light.png) |

## Analysis: matchups

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/analysis-matchups-1440-dark.jpg) | ![Live app](real/analysis-matchups-1440-dark.png) |
| 1024 dark | ![Lab](lab/analysis-matchups-1024-dark.jpg) | ![Live app](real/analysis-matchups-1024-dark.png) |
| 390 dark | ![Lab](lab/analysis-matchups-390-dark.jpg) | ![Live app](real/analysis-matchups-390-dark.png) |

## Analysis: mana & hands

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/analysis-hands-1440-dark.jpg) | ![Live app](real/analysis-manahands-1440-dark.png) |
| 1024 dark | ![Lab](lab/analysis-hands-1024-dark.jpg) | ![Live app](real/analysis-manahands-1024-dark.png) |
| 390 dark | ![Lab](lab/analysis-hands-390-dark.jpg) | ![Live app](real/analysis-manahands-390-dark.png) |

## Analysis: cards

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/analysis-cards-1440-dark.jpg) | ![Live app](real/analysis-cards-1440-dark.png) |
| 1024 dark | ![Lab](lab/analysis-cards-1024-dark.jpg) | ![Live app](real/analysis-cards-1024-dark.png) |
| 390 dark | ![Lab](lab/analysis-cards-390-dark.jpg) | ![Live app](real/analysis-cards-390-dark.png) |

## Analysis: games

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/analysis-games-1440-dark.jpg) | ![Live app](real/analysis-games-1440-dark.png) |
| 1024 dark | ![Lab](lab/analysis-games-1024-dark.jpg) | ![Live app](real/analysis-games-1024-dark.png) |
| 390 dark | ![Lab](lab/analysis-games-390-dark.jpg) | ![Live app](real/analysis-games-390-dark.png) |

## Analysis: sideboard

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/analysis-sideboard-1440-dark.jpg) | ![Live app](real/analysis-sideboard-1440-dark.png) |
| 1024 dark | ![Lab](lab/analysis-sideboard-1024-dark.jpg) | ![Live app](real/analysis-sideboard-1024-dark.png) |
| 390 dark | ![Lab](lab/analysis-sideboard-390-dark.jpg) | ![Live app](real/analysis-sideboard-390-dark.png) |

## Settings

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/settings-1440-dark.jpg) | ![Live app](real/settings-1440-dark.png) |
| 1024 dark | ![Lab](lab/settings-1024-dark.jpg) | ![Live app](real/settings-1024-dark.png) |
| 390 dark | ![Lab](lab/settings-390-dark.jpg) | ![Live app](real/settings-390-dark.png) |
| 1440 light | ![Lab](lab/settings-1440-light.jpg) | ![Live app](real/settings-1440-light.png) |
| 1024 light | ![Lab](lab/settings-1024-light.jpg) | ![Live app](real/settings-1024-light.png) |
| 390 light | ![Lab](lab/settings-390-light.jpg) | ![Live app](real/settings-390-light.png) |

## Tutorial

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/tutorial-1440-dark.jpg) | ![Live app](real/tutorial-1440-dark.png) |
| 1024 dark | ![Lab](lab/tutorial-1024-dark.jpg) | ![Live app](real/tutorial-1024-dark.png) |
| 390 dark | ![Lab](lab/tutorial-390-dark.jpg) | ![Live app](real/tutorial-390-dark.png) |

## Coach

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/coach-1440-dark.jpg) | _no live screenshot_ |
| 1024 dark | ![Lab](lab/coach-1024-dark.jpg) | _no live screenshot_ |
| 390 dark | ![Lab](lab/coach-390-dark.jpg) | _no live screenshot_ |
| 1440 light | ![Lab](lab/coach-1440-light.jpg) | _no live screenshot_ |
| 1024 light | ![Lab](lab/coach-1024-light.jpg) | _no live screenshot_ |
| 390 light | ![Lab](lab/coach-390-light.jpg) | _no live screenshot_ |

## Constructed

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/constructed-1440-dark.jpg) | _no live screenshot_ |
| 1024 dark | ![Lab](lab/constructed-1024-dark.jpg) | _no live screenshot_ |
| 390 dark | ![Lab](lab/constructed-390-dark.jpg) | _no live screenshot_ |

## Limited run

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/limited-1440-dark.jpg) | _no live screenshot_ |
| 1024 dark | ![Lab](lab/limited-1024-dark.jpg) | _no live screenshot_ |
| 390 dark | ![Lab](lab/limited-390-dark.jpg) | _no live screenshot_ |

## Brawl

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/brawl-1440-dark.jpg) | _no live screenshot_ |
| 1024 dark | ![Lab](lab/brawl-1024-dark.jpg) | _no live screenshot_ |
| 390 dark | ![Lab](lab/brawl-390-dark.jpg) | _no live screenshot_ |

## Ladders

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/ladders-1440-dark.jpg) | _no live screenshot_ |
| 1024 dark | ![Lab](lab/ladders-1024-dark.jpg) | _no live screenshot_ |
| 390 dark | ![Lab](lab/ladders-390-dark.jpg) | _no live screenshot_ |

## Export

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/export-1440-dark.jpg) | _no live screenshot_ |
| 1024 dark | ![Lab](lab/export-1024-dark.jpg) | _no live screenshot_ |
| 390 dark | ![Lab](lab/export-390-dark.jpg) | _no live screenshot_ |

## Brain (Lab only)

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/brain-1440-dark.jpg) | _no live screenshot_ |
| 1024 dark | ![Lab](lab/brain-1024-dark.jpg) | _no live screenshot_ |
| 390 dark | ![Lab](lab/brain-390-dark.jpg) | _no live screenshot_ |
| 1440 light | ![Lab](lab/brain-1440-light.jpg) | _no live screenshot_ |
| 1024 light | ![Lab](lab/brain-1024-light.jpg) | _no live screenshot_ |
| 390 light | ![Lab](lab/brain-390-light.jpg) | _no live screenshot_ |

## Landing (vs the live public page)

| Width / theme | Lab | Live app |
|---|---|---|
| 1440 dark | ![Lab](lab/landing-1440-dark.jpg) | ![Live app](real/public-1440-dark.png) |
| 1024 dark | ![Lab](lab/landing-1024-dark.jpg) | ![Live app](real/public-1024-dark.png) |
| 390 dark | ![Lab](lab/landing-390-dark.jpg) | ![Live app](real/public-390-dark.png) |
