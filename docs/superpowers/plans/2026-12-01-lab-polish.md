# Lab polish (logo, grouped sidebar, deck picker, untapped-style cards) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Put the real Arena Coach mark in the Lab, group the sidebar the way the real app does, make the deck picker work for many decks in many formats, and give cards and sections untapped.gg's clearer separation.

**Architecture:** One inline-SVG `Logo` component, also copied into the static landing page and the favicon. Groups become data in `nav.ts`, which both navs and a per-section accent read. The deck picker is pure helpers in `deckPicker.ts`, plus three components: format chips, a scrolling tab strip, and an "All decks" dialog that doubles as the phone switcher. Card styling moves into one shared stylesheet driven by tokens.

**Tech Stack:** React 19, TypeScript, motion/react, react-router (HashRouter), Vitest + Testing Library, Playwright for screenshots.

**Spec:** `docs/superpowers/specs/2026-12-01-lab-polish-design.md`

## Global Constraints

- Palette stays muted blues, blacks, grays and espresso; WUBRG shades come from `src/core/mana.ts`.
- No Wizards mana symbols; the logo's five-color strip is plain rounded bars.
- Nothing new pulses or breathes; list open/close ≤ 200ms; respect reduced motion (MotionConfig is already `reducedMotion="user"`).
- Components get data through `useServices()` only; no fixture imports in features.
- Existing tests keep passing, except the nav tests that Task 2 changes on purpose.
- `npx tsc -b`, `npm test`, `npm run build` and the taste-skill gate (`dist/index.html`) pass at the end.
- No page scrolls sideways at 320px or 390px width.

## Review Focus

1. A deep link to a deck in another format than the `fmt` param (`#/app/decks/prism-court?fmt=Standard`): the chip follows the deck (Historic), and the deck stays selected. Test in Task 5.
2. An unknown `fmt` (`?fmt=Pauper`) is treated as All. Test in Task 4 (`effectiveFormat`).
3. A search that matches nothing shows "No decks match “xyz”" rather than an empty dialog. Test in Task 6.
4. Closing the dialog with Escape returns focus to the button that opened it. Test in Task 6.
5. At 320px the chip row and the deck switcher fit without page overflow. Checked in Task 7.

---

### Task 1: Logo

**Files:**
- Create: `src/components/Logo.tsx`
- Modify: `src/features/shell/AppShell.tsx:18-22`, `src/features/shell/shell.css:11-15`, `public/favicon.svg`, `index.html:54` and `index.html:326`
- Test: `src/features/shell/shell.test.tsx`, `src/landing/landing.test.ts`

**Interfaces:**
- Produces: `Logo({ size = 28, title }: { size?: number; title?: string }): JSX.Element`. It's an `<svg viewBox="0 0 512 512">`, with `role="img"` and `<title>` when a title is given and `aria-hidden` otherwise.

Geometry from `mtgArenaCoach/app/assets/branding/logo.svg`; Lab colors:
- badge: fill `var(--logo-badge, #161a20)`, stroke `#c9a47c` (crema)
- bars: `#7b98b6`
- arrow line and head: `#E8C27A`
- five-color strip: W `#F4ECD0`, U `#4B9FE0`, B `#8A7B8E`, R `#B3261E`, G `#3FA862`
- outer background rect: none (transparent), so the mark sits on the Lab background

- [ ] **Step 1: Failing tests**
  - `shell.test.tsx` → `it('shows the Arena Coach mark in the top bar')`: `within(screen.getByRole('link', { name: /arena coach home/i })).getByTestId('logo')` exists and is an `svg`.
  - `landing.test.ts` → `it('uses the Arena Coach mark, not the kit placeholder')`: the HTML has two `<svg class="logo"`, and none of `data-mark="stack"`.
- [ ] **Step 2: Run** `npx vitest run src/features/shell src/landing`. Expected: both FAIL.
- [ ] **Step 3: Implement**
  - Write `Logo` with `data-testid="logo"`.
  - Use it in `AppShell` in place of `.brand__mark`, then delete `.brand__mark` from `shell.css`.
  - Paste the same SVG (with `class="logo"`, `aria-hidden="true"`, 26px) into both landing `nav__logo` links, replacing the `.mark` span.
  - Rewrite `public/favicon.svg` as the same mark on a `#0d0f12` rounded square.
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `Lab: real Arena Coach mark in the app, landing and favicon`

### Task 2: Grouped navigation

**Files:**
- Modify: `src/features/shell/nav.ts`, `Sidebar.tsx`, `BottomBar.tsx`, `shell.css`, `src/styles/tokens.css`
- Test: `src/features/shell/shell.test.tsx`

**Interfaces:**
- Produces:
  - `type NavGroupId = 'games' | 'formats' | 'ai' | 'account' | 'lab'`
  - `NAV_GROUPS: { id: NavGroupId; label: string }[]`, in this order: games "Your games", formats "Formats", ai "AI tools", account "Account", lab "Lab"
  - `NavItem.group: NavGroupId`
  - `groupOf(sectionId: string): NavGroupId`, which returns `'games'` for unknown ids
- `NAV` order: dashboard, decks, ladders, analysis | constructed, brawl, limited | coach, overlay, export | settings, tutorial | brain. The `phone` values are unchanged: the bar shows dashboard, decks, analysis, coach.
- Tokens, set as `--grp-<id>` in both themes:

  | Group | Dark | Light |
  |---|---|---|
  | games | `#a3bdd6` | `#46698c` |
  | formats | `#c9a47c` | `#8a6440` |
  | ai | `#ebe7e1` | `#3d4652` |
  | account | `#9aa1aa` | `#5d6670` |
  | lab | `#b08a72` | `#6e4e3d` |

  Each must reach ≥ 3:1 against `--bg` in its theme. Check with a short node contrast calculation and record the ratios in the commit message.

- [ ] **Step 1: Failing tests** (replace the old flat-list assertions):
  - `it('groups the sidebar like the real app')`: the sidebar has headings `['Your games','Formats','AI tools','Account','Lab']` in order. `within(list labelled 'Your games').getAllByRole('link')` names are Dashboard, Decks, Ladders, Analysis. There are 13 links in total.
  - `it('groups the More sheet the same way')`: on a phone, open More. Its headings are `['Your games','Formats','AI tools','Account','Lab']`, and it holds 9 links. "Your games" holds only Ladders, because the bar already has the other three.
- [ ] **Step 2: Run** `npx vitest run src/features/shell`. Expected: FAIL.
- [ ] **Step 3: Implement.**
  - Each group renders as `<div className="side-group" style={{'--grp': `var(--grp-${id})`}}>` containing `<h2 id="grp-<id>" className="side-group__h">` and `<ul aria-labelledby="grp-<id>">`.
  - Icons take `color: var(--grp)`, and the heading is small uppercase `--ink-faint`.
  - Keep the single sliding `side-indicator`.
  - Sheet: same grouping, skipping groups with no "more" items.
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `Lab: sidebar and More sheet grouped like the real app`

### Task 3: Untapped-style cards and section accent

**Files:**
- Create: `src/styles/cards.css`, imported once in `src/main.tsx` (or wherever `base.css` is imported)
- Modify: `src/styles/tokens.css`, `src/features/shell/AppShell.tsx`, and every `*.css` that defines `.panel-card`/`.tile` base rules (`decks.css:47-48`, `dashboard.css:35,86`; move their shared base rules into `cards.css`, keep feature-specific tweaks)
- Test: `src/features/shell/shell.test.tsx`

**Interfaces:**
- Consumes: `groupOf` (Task 2).
- Produces: `.shell__main` carries `data-group={groupOf(section)}` and `style={{'--section': `var(--grp-${group})`}}`.

Token changes:

| Token | Dark | Light |
|---|---|---|
| `--surface` | `#1a1816` | `#fbf9f6` |
| `--surface-2` | `#24201d` | `#ece6de` |
| `--line` | `rgb(255 255 255 / 0.10)` | — |
| `--card-edge` | `rgb(255 255 255 / 0.14)` | `rgb(40 30 20 / 0.14)` |

`--bg` stays as it is.

`cards.css`:
- `.panel-card` and `.tile`: `background: var(--surface)`, `border: 1px solid var(--card-edge)`, `border-radius: var(--radius-l)`, `box-shadow: var(--shadow)`.
- `.panel-card__h`: label, then a 1px rule filling the rest of the line (flex with `::after`), and a 3px × 14px bar before it in `var(--section)`.

- [ ] **Step 1: Failing test** `it('tints the page by its sidebar group')`: on `/app/decks/ember-rush`, `main` has `data-group="games"`; on `/app/brawl`, `data-group="formats"`; on `/app/brain`, `data-group="lab"`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement** the token, CSS and AppShell changes above.
- [ ] **Step 4: Check the chart colors.** Re-run the dataviz validator for `--series-1`/`--series-2` against the new `--surface` in both themes. Adjust the series values only if a check fails, and say so in the commit.
- [ ] **Step 5: Run** `npx vitest run`, and take dashboard and analysis screenshots at 1280px (dark and light) to look at. Expected: tests pass and cards read as clearly separate panels.
- [ ] **Step 6: Commit** `Lab: untapped-style cards and per-group section accent`

### Task 4: Deck picker helpers

**Files:**
- Create: `src/features/decks/deckPicker.ts`, `src/features/decks/deckPicker.test.ts`

**Interfaces:**
- Produces:
  - `type FormatFilter = Format | 'All'`
  - `PICKER_FORMATS: Format[] = ['Standard', 'Historic', 'Explorer', 'Limited']`
  - `formatCounts(decks: Deck[]): { format: Format; count: number }[]`: only formats with decks, in `PICKER_FORMATS` order
  - `effectiveFormat(param: string | null, deck: Deck): FormatFilter`: `'All'` when the param is null, `'All'`, or not in `PICKER_FORMATS`; `deck.format` when the param is a format other than the deck's; otherwise the param
  - `inFormat(decks: Deck[], f: FormatFilter): Deck[]`
  - `searchGrouped(decks: Deck[], query: string): { format: Format; decks: Deck[] }[]`: case-insensitive substring on name, trimmed; empty groups dropped; `PICKER_FORMATS` order

- [ ] **Step 1: Failing tests** (decks built inline: two Standard, one Historic, one Limited):
  - `formatCounts` → `[{Standard,2},{Historic,1},{Limited,1}]`
  - `effectiveFormat(null, std)` → `'All'`; `('Pauper', std)` → `'All'`; `('Historic', std)` → `'Standard'`; `('Standard', std)` → `'Standard'`
  - `inFormat(decks,'All')` has length 4; `inFormat(decks,'Historic')` has length 1
  - `searchGrouped(decks,'  EMB ')` → one group, Standard, holding Ember only; `searchGrouped(decks,'zzz')` → `[]`
- [ ] **Step 2: Run** `npx vitest run src/features/decks/deckPicker.test.ts`. Expected: FAIL (module missing).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Commit** `Decks: picker helpers for formats and search`

### Task 5: Format chips and scrolling deck strip

**Files:**
- Create: `src/features/decks/FormatChips.tsx`
- Modify: `src/features/decks/DeckTabs.tsx`, `DeckPage.tsx:38`, `decks.css:10-25`
- Test: `src/features/decks/DeckPage.test.tsx`

**Interfaces:**
- Consumes: Task 4 helpers.
- Produces:
  - `FormatChips({ counts, value, onChange }: { counts: {format: Format; count: number}[]; value: FormatFilter; onChange: (f: FormatFilter) => void })`: a `role="group" aria-label="Formats"` of buttons with `aria-pressed`. "All" comes first and shows the total.
  - `DeckTabs` gains strip behavior; its props are unchanged.
- DeckPage reads `fmt` from `useSearchParams()`, computes `effectiveFormat`, and shows `inFormat(nonBrawl, f)` in `DeckTabs`.
  - Choosing a chip sets `?fmt=` (replace) and, when the current deck isn't in it, navigates to that format's first deck, keeping the sub-view suffix.
  - Deck links elsewhere in the app don't need to change.
- Strip:
  - Wrap the tablist in `.deck-strip` with two `<button aria-label="Scroll decks left|right">` arrows, rendered only when that side has hidden tabs (computed from `scrollLeft`, `scrollWidth`, `clientWidth` on scroll and on resize via `ResizeObserver`).
  - Edge fade via `.has-left` / `.has-right` classes.
  - A vertical mouse wheel scrolls sideways when the strip overflows.
  - With a mouse, pointer-drag scrolls; a drag over 5px suppresses the click.
  - On selection change, call `scrollIntoView({ inline: 'nearest', block: 'nearest' })` on the selected tab.
  - Arrow buttons scroll by 80% of `clientWidth` with `behavior: 'smooth'` (`'auto'` under reduced motion).

- [ ] **Step 1: Failing tests:**
  - `it('shows format chips with counts')`: the group "Formats" has buttons "All 9", "Standard …", etc. (counts from fixtures via `formatCounts`); "All" is pressed.
  - `it('picking a format shows only its decks and opens its first deck')`: click "Historic …"; every tab's deck is Historic; the first is selected; the URL has `fmt=Historic`.
  - `it('a deep link keeps its deck even when fmt names another format')`: render `/app/decks/prism-court?fmt=Standard`; Prism Court is selected and "Historic …" is pressed.
  - `it('hides the scroll arrows when every deck fits')`: no "Scroll decks left/right" buttons in jsdom, where the widths are 0.
  - The existing tab-count test still expects every non-Brawl deck under "All".
- [ ] **Step 2: Run** `npx vitest run src/features/decks`. Expected: the new tests FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `Decks: format chips and a deck strip you can scroll`

### Task 6: All decks dialog and phone switcher

**Files:**
- Create: `src/features/decks/AllDecks.tsx`
- Modify: `DeckPage.tsx`, `decks.css`
- Test: `src/features/decks/DeckPage.test.tsx`

**Interfaces:**
- Consumes: `searchGrouped` (Task 4), `useMediaQuery(PHONE_QUERY)`.
- Produces: `AllDecks({ decks, currentId, onPick, trigger }: { decks: Deck[]; currentId: string; onPick: (d: Deck) => void; trigger: 'button' | 'switcher' })`.
  - The `'button'` trigger reads "All decks". The `'switcher'` trigger shows the current deck's dot, name, format and record.
  - Clicking it opens `role="dialog" aria-label="All decks"` with a search box (`aria-label="Search decks"`, focused on open) and the groups as `<h3>` headings plus buttons.
  - The current deck has `aria-current="true"`.
  - Escape or a scrim click closes the dialog and focuses the trigger.
  - Picking a deck calls `onPick` and closes it.
  - Empty results show `No decks match “{query}”`.
  - Motion: scrim fade and panel `opacity` + `scale 0.98→1`, 180ms ease-out; exit 120ms.
- DeckPage: on desktop, chips + "All decks" button above the strip. On phone, chips, then the switcher in place of `DeckTabs`. `onPick` navigates to the deck and sets `fmt` to its format.

- [ ] **Step 1: Failing tests:**
  - `it('All decks finds a deck by name')`: open; type "tidal"; one deck button, "Tidal Ward Control"; click it; that deck is shown and `fmt=Explorer`.
  - `it('All decks says when nothing matches')`: type "zzz"; text `No decks match “zzz”`.
  - `it('Escape closes All decks and returns focus')`: open, press Escape; the dialog is gone and the "All decks" button has focus.
  - `it('phones get a deck switcher instead of tabs')`: with the phone media query mocked true, there's no `tablist`, and a button whose name includes "Ember Rush" opens the dialog.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass.
- [ ] **Step 5: Commit** `Decks: searchable All decks list and phone switcher`

### Task 7: Check, record, publish

**Files:**
- Modify: `src/core/brain/entries.ts` (new entries), `docs/BRAIN_LOG.md` (generated), `docs/compare/` (regenerated shots)

- [ ] **Step 1: Overflow check.** Run a Playwright script on the built app over every route at 320px and 390px, plus the deck page with All decks open. Assert `document.documentElement.scrollWidth <= innerWidth`. Expected: no failures.
- [ ] **Step 2:** Run `npx tsc -b`, `npm test`, `npm run build`, and the taste-skill gate on `dist/index.html --root dist`. Expected: all pass, gate PASS.
- [ ] **Step 3:** Add a brain entry wherever the brain helped or was missing in Tasks 1–6, with estimate and basis. Run `npm run brain-log`; tests stay green.
- [ ] **Step 4:** Run `npm run shots`; look at the decks, dashboard and sidebar shots.
- [ ] **Step 5:** Commit and push. Then republish the artifact `f5a5df31-6038-4d79-88df-db22eafd61f5`:
  - call `list_files` first
  - use mode replace, with `shared_live: "public"`
  - kit files are unchanged
