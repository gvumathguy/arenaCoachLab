# Arena Coach Lab

## What this is
A web version of Arena Coach (the live Flutter app in
`schroederssoftwaresolutionsllc/mtgArenaCoach`), started to compare design and
motion and to exercise sssBrain, and now being brought to feature parity so it
can replace the live app (which will be archived). Parity checklist:
`docs/PARITY.md`. Original design: `docs/superpowers/specs/2026-12-01-arenacoach-lab-design.md`.

## Stack
- Vite + React 19 + TypeScript, `motion` for animation, `react-router` for routes
- Fonts: Urbanist + DM Mono from Google Fonts (the artifact host allows it; no font files shipped)
- Vitest + Testing Library (jsdom); Playwright (preinstalled Chromium) for screenshots
- No backend yet: no Firebase, real purchases or ads. The player's Arena log is
  read and kept in the browser (localStorage/IndexedDB); accounts, plans, Coach,
  social and admin are fakes behind service interfaces (see `docs/PARITY.md`).
- Network: only Scryfall (card lookups for ids the bundled list lacks, art crops
  traced for deck pages, and card images in hover previews). Nothing about the player is ever sent.
  MTGTop8 is read only at build time (`npm run archetypes`); the app never contacts it.
- Draft card ratings: `npm run ratings` builds `public/data/ratings/{SET}.json`
  from 17Lands public datasets (CC BY 4.0). Use the public dataset files only,
  never their API, and keep the visible credit and link in the overlay.

## Commands
- Run: `npm run dev`
- Refresh draft ratings: `npm run ratings` (`-- --sets FRA,HOB` for specific sets)
- Refresh the flash list: `npm run flash` (Scryfall; re-run after a new set)
- Refresh archetype names: `npm run archetypes` (MTGTop8; re-run after a new set)
- Re-port the site pages' text from the live site: `npm run site -- /path/to/mtgArenaCoach`
- Test: `npm test`
- Backend tests on the Firebase emulators: `npm run test:emulator` (demo project only; see `docs/BACKEND.md`)
- Build: `npm run build`
- Screenshots: `npm run shots` (only when asked)
- Deploy the test site: `npm run deploy:lab` (tests, build, then Firebase Hosting site `arenacoach-lab` only)

## Project structure
- `src/core/`: models, fixtures, pure logic (no React imports), `log/` (Player.log
  and draft parsers ported from the live app), `cards/`, and `services/`
  (interfaces + real/fake implementations, wired in `appServices.tsx`:
  `createAppServices` for the app, `createFakeServices` for tests)
- `src/core/services/backend/`: the real Auth and Firestore services, off behind `CONFIG.backend`
  (emulator only for now; `backend/` holds the emulator config and a copy of the live rules; `docs/BACKEND.md`)
- `public/data/`: the live app's bundled card list (`cards.json`, `mana_costs.json`)
- `src/features/<feature>/`: screens (landing, dashboard, decks, coach, shell)
- `src/components/`, `src/styles/`: shared UI and design tokens
- Site pages (`about.html`, `contact.html`, `support.html`, `privacy.html`, `terms.html`,
  `privacy-choices.html`, `404.html`, `guides/`): the live site's text, ported by
  `scripts/import-site.mts` and never reworded here (legal text). Their shared head, header and
  footer come from `scripts/sitePages.ts` at build; styles in `src/landing/site.css`. No ad,
  analytics or purchase scripts on them. Every build but `SITE_TARGET=production npm run build`
  puts a "Test site" line above them (the text describes the live service).
- Old live-app addresses (`/app/**`, `/p/<id>`, `/l/<id>`): `firebase.json` rewrites them to
  `link.html` (written at build), which runs `src/core/site/legacyLinks.ts`.
- `docs/BRAIN_LOG.md`: where sssBrain applied, helped, conflicted, or was missing
- `docs/compare/`: Lab vs live app screenshots

## Conventions
The SSS team standards load at session start from `.sss-brain/standards.md`
(hook in `.claude/settings.json`). They are written for Flutter; this project
follows their intent translated to React (see `docs/BRAIN_LOG.md`). Rules here
take precedence where they differ.

Project-specific rules:
- Components never read fixtures directly; they go through `useServices()`.
- Never alter the live app. In `schroederssoftwaresolutionsllc/mtgArenaCoach`, work only on the branch
  `gvu-claude` (user's decision, 2026-12-02), adding the Lab under `web/` with its history; leave the
  live app's files as they are (`app/`, `functions/`, Firestore and database rules, `firebase.json`,
  CI workflows, store listings, e2e). Never push to `main` there, and open a pull request into `main`
  only when the user asks (that's the swap).
- Never write to any SSS Firebase project. One exception (user's permission, 2026-12-01): deploying
  the Lab to the Hosting site `arenacoach-lab` (https://arenacoach-lab.web.app) in `mtg-arena-coach`.
  Never touch that project's other sites, Firestore, functions or rules.
- WUBRG colors are standard, recognizable shades; the rest of the palette is
  muted blues, blacks and grays, with petrol (teal) and brass (gold) accents.
- No Wizards card art or official mana symbol files in the repo. Card images
  appear only in hover previews, loaded from Scryfall at runtime as the live app
  does. Deck pages show minimal line art of the deck's standout cards, traced at
  runtime from Scryfall's art crops (contour lines; only a small brightness grid
  is cached in localStorage). The art itself is never shown or stored in the
  repo (user's decision, 2026-12-01). Keep the Fan Content notice.
- Demo data stays available (a switch on the dashboard and in Settings) and is
  what tests run on; the player's own data never mixes with it.

## Notes for Claude
- Until 2026-12-09, record every pull request in `docs/PR_METRICS.md` (user's request,
  2026-12-02): run `date -u` when a request arrives, and fill in the row as the PR moves
  (review and tester findings, rounds, live time). When the user reports a problem in
  something already live, add it to that PR's "After live" column.
- Don't regenerate the `docs/compare/` screenshots as part of a change; the
  user compares the Lab and the live app side by side in a browser.
- Brain edits made here (`.sss-brain/` lessons, standards, templates, brain
  skills) reach sssBrain through the brain-sync skill, since this repo is in
  sssBrain's `projects.txt`. The forward workflow stays off (deleted on purpose).
  Changes to an existing standard or skill go to sssBrain as a pull request,
  which Claude opens and merges itself once its checks pass (user's standing
  instruction, 2026-12-01). The GitHub workflow skips this repo
  (`sessions-only` in projects.txt), so run the brain-sync skill after brain changes.
