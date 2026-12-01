# Arena Coach Lab

## What this is
A small, fake version of Arena Coach (the live Flutter app in
`schroederssoftwaresolutionsllc/mtgArenaCoach`) built as a web app to compare
design and motion against the real app, and to exercise and improve sssBrain.
Design: `docs/superpowers/specs/2026-12-01-arenacoach-lab-design.md`.

## Stack
- Vite + React 19 + TypeScript, `motion` for animation, `react-router` for routes
- Fonts: Urbanist + DM Mono from Google Fonts (the artifact host allows it; no font files shipped)
- Vitest + Testing Library (jsdom); Playwright (preinstalled Chromium) for screenshots
- No backend: no Firebase, purchases, ads, or network calls. Fake data only.

## Commands
- Run: `npm run dev`
- Test: `npm test`
- Build: `npm run build`
- Screenshots: `npm run shots` (only when asked)

## Project structure
- `src/core/`: models, fixtures, pure logic (no React imports), and
  `services/` (interfaces + fakes, wired in `appServices.tsx`)
- `src/features/<feature>/`: screens (landing, dashboard, decks, coach, shell)
- `src/components/`, `src/styles/`: shared UI and design tokens
- `docs/BRAIN_LOG.md`: where sssBrain applied, helped, conflicted, or was missing
- `docs/compare/`: Lab vs live app screenshots

## Conventions
The SSS team standards load at session start from `.sss-brain/standards.md`
(hook in `.claude/settings.json`). They are written for Flutter; this project
follows their intent translated to React (see `docs/BRAIN_LOG.md`). Rules here
take precedence where they differ.

Project-specific rules:
- Components never read fixtures directly; they go through `useServices()`.
- Never write to mtgArenaCoach or any SSS Firebase project.
- WUBRG colors are standard, recognizable shades; the rest of the palette is
  muted blues, blacks and grays, with petrol (teal) and brass (gold) accents.
- No Wizards card art or official mana symbol files. Keep the Fan Content notice.

## Notes for Claude
- Don't regenerate the `docs/compare/` screenshots as part of a change; the
  user compares the Lab and the live app side by side in a browser.
- Brain edits made here (`.sss-brain/` lessons, standards, templates, brain
  skills) reach sssBrain through the brain-sync skill, since this repo is in
  sssBrain's `projects.txt`. The forward workflow stays off (deleted on purpose).
  Changes to an existing standard or skill go to sssBrain as a pull request,
  which Claude opens and merges itself once its checks pass (user's standing
  instruction, 2026-12-01). The GitHub workflow skips this repo
  (`sessions-only` in projects.txt), so run the brain-sync skill after brain changes.
