# Arena Coach Lab — design

Date: 2026-12-01
Status: approved 2026-12-01

## Intent

Arena Coach (`schroederssoftwaresolutionsllc/mtgArenaCoach`) is a live Flutter app.
The Lab is a small, fake version of it built for two reasons:

1. **Show off the new design and animation skills** (taste-skill, the emil
   animation skills) on screens people already know, so the Lab can be put
   side by side with the running app and compared.
2. **Use sssBrain on a real project and improve it.** Build the Lab the way the
   brain says an SSS project should be built, write down every place the brain
   helped, got in the way, or said nothing, and turn the real gaps into
   brain changes.

Success: someone opens the real app and the Lab next to each other, and the
Lab clearly looks and feels better on the same screens. sssBrain comes out with
a reviewed pull request of improvements, plus a written log of where it came
into play.

## Goals

- A **landing page** for Arena Coach at the front, built with taste-skill
  (marketing pages are what it's for), whose main button opens the app.
- A **clickable page flow** through the app, with a small number of buttons,
  so the transitions and animations have something to show:

  ```
  Landing ──Open app──▶ Dashboard ──Sync──▶ (animated sync, numbers update)
                           │
                      tap a deck
                           ▼
                       Deck tab ◀──tab/swipe──▶ other decks
                           │
                 "Ask the coach about this deck"
                           ▼
                     Coach chat ──back──▶ Deck tab
  ```

  Every button in the Lab does something. Anything outside the flow is left
  out, not shown as a dead button.
- Three app screens matching the real app's core flow:
  - **Dashboard** with the big **Sync** button. Sync is fake: it plays
    through "reading log → parsing → merging → saved" and then updates the
    numbers.
  - **Deck tabs**: one tab per deck, colored by its mana colors (W/U/B/R/G,
    multicolor gradients, colorless), showing record, win rate, recent
    matches, and the decklist.
  - **Ask the Coach**: a chat with canned, deck-aware answers. It never calls
    a real AI.
- Realistic fake data: a handful of decks across formats, with match histories
  shaped like the real app's models (`Deck`, `MatchResult`, `CardEntry`).
- Motion that helps the screens: the sync sequence, switching tabs, numbers
  updating, chat replies appearing, press feedback. Respects reduced-motion.
- Works at the widths the real app is QA'd at (390, 1024 and 1440 px), in
  light and dark.
- A private shareable link to the built Lab.
- `docs/BRAIN_LOG.md` in the Lab: a running log of each time a brain standard,
  skill, lesson or template applied, helped, conflicted, or was missing.
- A pull request on sssBrain with the improvements the log supports.

## Non-goals

- Real `Player.log` reading, Firebase, sign-in, sync to a server, billing,
  RevenueCat, ads.
- The rest of the real app: admin, ladders, overlay, analysis, sharing,
  export, settings, tutorial, limited, brawl.
- Desktop or mobile builds, and a Flutter port (maybe later, not now).

## Anti-goals (failure even if it works)

- Anything touching the real app: its repo, its Firebase project, its users,
  its app ID. The Lab shares no code, keys, or backend with it.
- Brain changes reaching sssBrain `main` or other SSS projects without review.
- A Lab that looks like a generic AI template. Then the comparison means nothing.
- Using Wizards of the Coast card art or official mana symbol files. Mana
  colors are drawn by us. The Fan Content notice stays in the footer, as in
  the real app.

## Constraints

- The Lab repo is private, under the `gvumathguy` GitHub account (the user
  has rights there). Name: `arenaCoachLab`.
- No secrets anywhere. Nothing needs one, since there is no backend.
- sssBrain is live and syncs to six projects. Brain changes go on a branch
  with a PR, and `projects.txt` is not changed.
- `standards.md` must stay under 9,500 characters (sssBrain CLAUDE.md).

## Approaches

| | Approach | Trade-off | Verdict |
|---|---|---|---|
| A | One static HTML/CSS/JS page, published as a link | Fastest, but no real project structure, so the brain barely comes into play | Rejected: misses half the point |
| B | Small React + TypeScript project (Vite, Motion) in its own repo, set up with sssBrain | Uses the design and animation skills as written, gives every brain skill a real workout, and exposes the brain's Flutter-only gaps | **Picked by the user** |
| C | Flutter web mini app | Closest to the real stack, but the design skills don't apply directly | Deferred: the user will think about Flutter later |

## Decided by the user

- Approach B, as a web app, with Flutter left for later.
- Add the landing page and the clickable flow above. Keep the number of
  buttons small.
- **Palette: muted blues, blacks, grays, and espresso.** This replaces the
  real app's bright look.
- **Inspiration sites:** https://curious.co/, https://www.awwwards.com/,
  https://dribbble.com/ (to start).
- Scope: Dashboard + Sync, deck tabs, Ask the Coach. Fake data only.
- sssBrain: use this session to improve it and to see where it comes into play.
- The Lab repo can live under `gvumathguy`.

## My calls (correct any of these)

- **Stack:** Vite + React + TypeScript, Motion (`motion/react`) for animation,
  plain CSS with custom properties for the theme (no UI kit, so the look is
  ours). Vitest + Testing Library for unit and component tests, Playwright for
  screenshots at 390/1024/1440 in light and dark.
- **Structure mirrors the brain's app-architecture model, translated to
  TypeScript:** `src/core/` (models, pure logic, services) and
  `src/features/<feature>/` (screens). Each backend-style service
  (`DeckRepository`, `SyncService`, `CoachService`) is an interface with a fake
  implementation, wired in one `AppServices` container passed through React
  context. Components never touch data directly. This tests how well the
  brain's architecture rules carry over to another stack.
- **How the brain gets in:** copy it into the Lab with sssBrain's own
  `scripts/sync-brain.sh` (which tests that script too), and use the team
  templates (`CLAUDE.md`, `gitignore`, PR template). The Lab is not added to
  `projects.txt`: it's a personal test repo and shouldn't receive automatic
  syncs.
- **Where brain fixes go:** web or React guidance goes in a skill or lesson,
  not `standards.md`, so other projects' session context doesn't grow. Changes
  to existing skills only where the log shows a real problem.
- **Coach answers:** chosen by keyword and the selected deck from a canned
  set, with a short "thinking" delay, so the chat feels real at no cost.
- **Using the inspiration sites:** run Taste Engine's website extraction on
  curious.co to get its type, spacing, layout and component patterns.
  awwwards.com and dribbble.com are galleries of other people's work, so
  they're used for direction (browsed and screenshotted for reference, kept
  out of the repo), not copied. Per taste-skill, no reference site's code,
  copy, images or signature effect is copied.
- **Mana colors (decided by the user):** W/U/B/R/G use standard,
  easily recognizable shades (white/cream, blue, black, red, green, as in the
  real app's `mana_theme.dart`), not muted versions. They sit on the muted
  espresso/charcoal/blue-gray base and are what make each deck instantly
  identifiable.
- **Comparison:** `docs/compare/` holds Lab screenshots next to the real app's
  existing QA screenshots (`docs/screens/qa/after` in mtgArenaCoach) at
  matching widths. The real app's screenshots are only copied into the Lab
  repo. Nothing is written to mtgArenaCoach.
- **Hosting:** the built `dist/` is published as a private artifact link.

## Left to the builder

- The exact color values and type choices, within the palette above,
  taste-skill's rules, and what the Taste Engine extraction suggests.
- The fixture contents (deck names, lists, match histories).
- Which specific motions, following the emil skills' "should this animate at
  all" test.
- Test coverage beyond: fake services, the sync state machine, win-rate and
  color logic, coach answer picking, and layout at the three widths.
