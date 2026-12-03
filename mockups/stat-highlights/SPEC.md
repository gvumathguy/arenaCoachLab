# Stat highlights and character for the bare pages: build spec

Board: `mockups/stat-highlights/index.html` (render: `board.png`). Demo numbers are the Lab's
demo data on 2026-12-03. This spec covers the recommended option, **A · Tint and chip**, and the
character changes for the three barest pages (Sign in, Coach, Export).

## 1. Recommended option: A · Tint and chip

A flagged tile gets three things together, never one alone:
1. a whisper of colour in its surface and edge (brass for standout, `--warn` red for needs work),
2. a small labelled chip: spark icon + **Standout**, or down-trend icon + **Needs work**,
3. the headline number in the same colour.

Why A: it reads the same on a deck card, a 120px KPI tile and a 390 phone; the word is always
there (colour is never the only signal); brass keeps its one job (highlights) and negatives use
`--warn`, as `.sss-brain/preferences.md` says. B (edge glow) is flagged by the impeccable design
check as a glowing-shadow accent and leaves weak tiles almost invisible; C (underline) is the
quietest and disappears on dense pages. No coloured bar down a side in any option.

### Tokens (add to `src/styles/tokens.css`)
Put the colour aliases in **both** theme blocks. A custom property that points at another one
(`var(--brass)`) resolves where it is declared, so an alias declared only in `:root` keeps the
dark brass in light mode (the mockup's first render failed contrast at 1.9:1 for exactly this).

```css
:root, [data-theme='dark'] {
  --hl-good: var(--brass);   /* standout: brass, its highlight job */
  --hl-bad: var(--warn);     /* needs work: the negatives red, never --loss */
  --hl-tint: 7%;             /* surface wash */
  --hl-chip: 14%;            /* chip background */
  --hl-edge: 42%;            /* border mix */
}
[data-theme='light'] {
  --hl-good: var(--brass);
  --hl-bad: var(--warn);
  --hl-tint: 6%;
  --hl-chip: 11%;
  --hl-edge: 48%;
}
```

### CSS (new `src/styles/highlight.css`, imported after `cards.css` and `glow.css`)
Works on every tile class listed in section 3; the classes go on the tile root.

```css
.is-standout { background: color-mix(in srgb, var(--hl-good) var(--hl-tint), var(--surface));
  border-color: color-mix(in srgb, var(--hl-good) var(--hl-edge), var(--card-edge)); }
.is-weak { background: color-mix(in srgb, var(--hl-bad) var(--hl-tint), var(--surface));
  border-color: color-mix(in srgb, var(--hl-bad) var(--hl-edge), var(--card-edge)); }
.is-standout .hl-num { color: var(--hl-good); }
.is-weak .hl-num { color: var(--hl-bad); }

.hl-chip { display: inline-flex; align-items: center; gap: 4px; width: max-content;
  padding: 3px 9px 3px 7px; border-radius: var(--radius-pill);
  font: 600 12px/1.3 var(--font-text); letter-spacing: 0.01em; }
.is-standout .hl-chip { color: var(--hl-good); background: color-mix(in srgb, var(--hl-good) var(--hl-chip), var(--surface)); }
.is-weak .hl-chip { color: var(--hl-bad); background: color-mix(in srgb, var(--hl-bad) var(--hl-chip), var(--surface)); }
.hl-ico { width: 12px; height: 12px; flex: none; stroke: currentColor; fill: none;
  stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
.hl-early { font-size: 12px; color: var(--ink-muted); }

@media (prefers-reduced-motion: no-preference) {
  .hl-chip { animation: hl-chip-in 320ms var(--ease-out) both 200ms; }
  @keyframes hl-chip-in { from { opacity: 0; transform: translateY(3px) scale(0.96); } }
}
```
The pointer glow (`glow.css`) still runs on flagged tiles; leave it as is.

Measured contrast (the board's check script, every chip and number on its tinted surface):
dark chip ≥ 5.2:1, dark number ≥ 5.7:1, light chip ≥ 5.0:1, light number ≥ 5.4:1. Light brass
must never sit on `--bg-raise` (4.4:1); chips only ever sit on a tile.

### Component: `src/components/Highlight.tsx`
```tsx
export type Flag = 'standout' | 'weak' | null
export function HighlightChip({ flag, why }: { flag: Flag; why: string }) // renders the chip, or nothing
export const flagClass = (f: Flag) => (f === 'standout' ? 'is-standout' : f === 'weak' ? 'is-weak' : '')
```
- Icons (24 grid, drawn like `Icon.tsx`): standout spark `M12 3.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z`;
  needs work down-trend `M3 7l6.5 6.5 4-4L21 17M21 11v6h-6`. `aria-hidden` on the svg.
- The chip's text is the accessible signal; add `title={why}` and a visually hidden sentence,
  e.g. "Standout: 67% over 45 matches, above even even allowing for luck".
- Placement: under the name/meta line (deck cards, format strip items), under the sub line (KPI
  tiles, `a-kpi`, `deck-stat`). Never in the top-right corner (that is the open arrow's place).

### Numbers stop being coloured by default
Today `DeckGrid` colours every rate green above 50% and red below (`tone()` in `DeckGrid.tsx`,
`.deck-card__rate.is-up/.is-down`). That colours 10 of 10 cards and drowns any highlight, and
it turns Prism Court red at 2–8. Remove `tone()`: rates are `--ink`, and only flagged tiles
colour their number (`.hl-num`). The win/loss bar under the number stays.

## 2. When a stat counts as standout or weak

One test for every rate, so the rule is easy to explain and to test:

- **Wilson interval at 80%** (`z = 1.2816`) on wins out of the sample.
- **Standout**: rate ≥ 55% **and** the interval's low end > 50%.
- **Needs work**: rate ≤ 45% **and** the interval's high end < 50%.
- **Below the minimum sample**: no flag, no coloured number; the tile says
  `Early · {n} of {min}` in `.hl-early` where it has room (deck cards' footer).

The 55/45 gap keeps a 52% over 400 games from being called standout; the interval keeps a
100% over 5 draws from it. Put the logic in `src/core/analysis/highlight.ts` (pure, no React):

```ts
export const Z80 = 1.2816
export function wilson(k: number, n: number, z = Z80): [number, number]
export function flagRate(k: number, n: number, min: number): Flag  // the rule above
export function pickFlags<T>(items: T[], score: (t: T) => Flag, strength: (t: T) => number): Map<T, Flag>
```
`strength` = distance of the bound from 50% (low end − 0.5 for standout, 0.5 − high end for weak).

| Stat (where) | Sample counted | Minimum | Flag |
|---|---|---|---|
| Deck win rate (dashboard deck grid, deck page Win rate tile, All decks) | matches | 20 matches | the rule |
| Format win rate (dashboard format strip, Constructed/Limited/Brawl profile "Results") | matches | 20 matches | the rule |
| Matchup win rate (Analysis Matchups, deck Matchups tab, Next steps) | games vs that archetype | 8 games (same as `advice.ts`) | the rule |
| Card "win % when drawn" (Analysis Cards table, deck Most played, Best/Trouble card tiles) | games drawn | 20 games drawn | the rule |
| Best card / Trouble card tiles (Analysis Cards) | games drawn | 20 games drawn | pick only among cards past the minimum; the tile is then standout / needs work only if the card passes the rule |
| On the play vs on the draw, Game 1 vs after sideboard (Analysis Summary, dashboard Your games "Sideboard") | games on each side | 15 games a side | needs work on the lower side only when the two 80% intervals don't overlap and the gap ≥ 10 points |
| Mulligan rate (Analysis Summary, Mana & hands) | games | 30 games | needs work at ≥ 25% (assumption: most decks mulligan 10–20%); never standout |
| Overall match win rate (dashboard hero tile, Analysis "Match win rate") | matches | 50 matches | the rule (with demo data: 51% over 331, no flag) |
| Streak, Last 10, Average game, Matches, Games, Cards seen, rank, ladder points, overlay set confidence | n/a | n/a | **never flagged** (too few games, or not good/bad) |

Today's Best/Trouble card picks only need 5 draws (`MIN_DRAWS` in `core/analysis/cards.ts`), so
the demo shows "Night Insight 100% when drawn" and "Thorn Herald 0%". With a 20-draw minimum they
become Opal Feast (71% over 45, standout) and Frost Rally (37% over 38, needs work). Keep
`MIN_DRAWS = 5` for the table rows; add `MIN_DRAWS_PICK = 20` for the two tiles, and their empty
text says `needs 20 games drawn`.

### Budget: flags stay rare
- **Per group of tiles** (one deck grid, one format strip, one KPI row, one table): at most
  **one standout and one needs work**, the strongest by `strength`. Others that pass stay neutral.
- **Tables** (matchups, cards): the flag is the chip in the row (no row tint), same one-and-one cap
  per table; the existing meter bars stay.
- With demo data the dashboard shows 4 flags across ~25 tiles: Gilded Bastion and Limited
  standout, Thornwake Ramp and Pioneer needs work. Standard (63% over 73) also passes but loses to
  Limited in its group: that's intended.

Demo outcomes (checked with the formula): Gilded Bastion 30–15 low end 57.2% → standout;
Skyforge Draft 14–7 low end 52.7% (passes, loses to Gilded); Thornwake Ramp 18–27 high end 49.6% →
needs work; Prism Court 2–8 is 10 matches → Early; Clockwork Draft 6–2 → Early; Orzhov Control
2–6 over 8 games high end 47.6% → needs work; Mono Green Aggro 7–1 low end 66.0% → standout.

### Tests (Vitest)
- `highlight.test.ts`: `wilson(30,45)` low ≈ 0.572; `flagRate(30,45,20)` = standout;
  `flagRate(18,45,20)` = weak; `flagRate(5,5,20)` = null (minimum);
  `flagRate(210,400,20)` = null (52.5%, under the 55% gap); `pickFlags` caps at one of each.
- `StatTiles`/`DeckGrid` tests: Gilded Bastion has "Standout" text, Prism Court has
  "Early · 10 of 20", no deck rate has `is-up`/`is-down` any more.
- Cards tab: Best card is Opal Feast with demo data.

## 3. Which tiles get it

| Screen | Component / class | Gets |
|---|---|---|
| Dashboard | `DeckGrid` `.deck-card` | chip under meta, `Early` footer |
| Dashboard | `FormatStrip` `.fstrip__item` | chip under the colour band |
| Dashboard | `YourGames` (Matchups, Sideboard tiles) | chip under the sub line |
| Dashboard | `StatTiles`, `KpiGrid` | only Match win rate, by the overall rule; "Best deck" stays as is (it is already a pick) |
| Deck page | `.deck-stat` Win rate tile; Matchups tab rows; Most played rows | chip; rows get the chip after the rate |
| Constructed / Limited / Brawl | `FormatProfile` `.fprof__results`, deck rows | chip next to the big rate |
| Analysis Overview | `.a-kpi` (Game/Match win rate), Summary pairs | chip |
| Analysis Matchups / Cards | table rows; Best/Trouble card `.a-kpi` | chip |
| Next steps / Deck health | already words ("Fix", "Keep", "Watch out for") | no chip; their thresholds should move to `flagRate` so both agree |

Phone (≤ 640): same chip, same size (12px, one line; "Needs work" is the longest label). Deck
cards in two columns hide "Open deck" in the footer (the card itself is the link and keeps its
arrow) so the `Early` line fits.

## 4. Character for the barest pages

Bare ranking from screenshots of every section at 1280 and 390, both themes:
1 Sign in (39 words, form floating, subtitle "Account"), 2 Coach (56 words, empty box),
3 Export (no header art, raw CSV), 4 Settings (eleven identical boxes), 5 Ladders list (art but
half empty), 6 Tutorial (fine). Dashboard, Analysis, Ladders and Overlay already carry header art.

All art goes in `src/components/HeaderArt.tsx` beside `PlotArt`, `RungsArt`, `PackArt`: SVG,
`currentColor` (the section colour via `.phead__art`), 1.4–1.6 stroke, round caps, decorative
(`aria-hidden`, already done by `PageHeader`). Hidden under 640px by the existing rule, so each
page also gets a non-art change that carries the character on phones.

### Sign in (`AccountPage.tsx`, `SignInScreen.tsx`, `signin.css`)
- Header: title "Sign in"; replace the sub "Account" with a lede: "Keep your games, ladders and
  profile with you on any browser." Keep `tint="brass"`.
- Art: `SyncArt` (300×170): a laptop, a phone and a tablet outline with small bar marks inside,
  joined by dotted paths with one dot. Path data in the board (`SYNC_ART`).
- Layout ≥ 900px: two columns, the form (today's card, unchanged) and a `panel-card` "What an
  account adds": three rows with a 36px icon square (`--surface-2`) and two lines each:
  "Your games on any browser / Sync on your PC, read your stats on your phone",
  "Ladders with friends / Join a league and see each player's record",
  "A profile you can share / One link; nothing else is public".
  Under it a `--bg-raise` box: "Already in this browser, and kept when you sign in" with games,
  decks and last match in DM Mono (from `useServices()`; hide the box when there are no games,
  and use the player's data, never the demo's, unless demo is on, labelled as today).
- Phone: one column, form first.

### Coach (`CoachPage.tsx`, `coach.css`)
- Art: `CoachArt` (260×200): the Coach icon path (`PATHS.coach` in `Icon.tsx`) drawn four times
  at scales 1.18, 1.10, 1.03, 0.96 around one centre with opacity 0.16 → 0.85 and stroke scaled
  to stay ~1.3px: traced contours, the deck pages' line-art hand. No new drawing needed.
- At-a-glance strip under the title (replaces the lone "Ask about a deck" button row):
  "Looking at" then pills: `● All your games` (petrol dot, static), `405 games`, `14 decks`,
  `last match Nov 27`, and the dashed `Ask about a deck` pill (the existing picker). When a deck
  is picked the first pill becomes the deck name with a remove ×. Quota line stays below.
- Empty state: replace the centred sentence with three starter groups in a 1.3fr/1fr/1fr grid:
  **From your games** (up to two, built from `advice.ts` matchups: the weakest, labelled
  `Needs work · 25% over 8 games` in `--warn`, and the strongest, `88% over 8 games`, only when
  they pass the section-2 rule), **Mulligans and mana**, **Sideboarding** (two fixed starters each).
  Group headers 15px/600 with an 18px line icon. Composer unchanged. With no games, "From your
  games" is left out.
- Phone: groups stack; strip pills wrap.

### Export (`ExportPage.tsx`, `pageHeader.css`)
- Art: `LedgerArt` (320×170): seven rows of rounded 3px dashes (cells), fading in from the left
  (mask), running into a file outline with a down arrow. Path logic in the board (`LEDGER_ART`).
- Header: drop the sub "Export · CSV and JSON" (the title says it); add the date range to the
  manifest: `Sep 1 – Nov 27` (first and last game in the export).
- Download button shows the size: `Download · 48 KB` (size of the generated blob, rounded).
- Preview: a real `<table>` of the first rows (date, deck, format, result, play, opponent,
  turns; the rest named in a row of column chips with "+7 more"), zebra rows at
  `color-mix(in srgb, var(--ink) 3%, transparent)`, result as the word in `--win`/`--loss`.
  Note under it: "Win and loss are words in the file; the tint is only in this preview."
  JSON keeps today's monospace block. Phone: date, deck, result columns only.

### Next, not mocked (one line each)
- **Settings**: rather than more art, an at-a-glance strip under the jump links
  ("Dark · Auto size · Season starts the 1st · Log: not connected · Lab tester") so the page says
  its state before the eleven boxes.
- **Ladders list**: fill the empty half with a "Your season" strip (best rank, matches this
  season, next match) and a dashed "Create or join a ladder" card in the grid.

## Motion
- Chip settle: 320ms, `--ease-out`, 200ms after the tile's own entrance, opacity + 3px rise +
  0.96 scale. Only on first render of the page, not on filter changes (filters re-render the
  chip without animation: key the animation off a `data-entered` attribute set once).
- Header art: no motion. Coach contours: none (a still drawing; no pulse, house rule).
- Reduced motion: no chip animation (the media query), everything else unchanged.

## Files it touches
`src/styles/tokens.css`, new `src/styles/highlight.css` (import in `src/index.css` after
`glow.css`), new `src/components/Highlight.tsx`, new `src/core/analysis/highlight.ts` (+ test),
`src/core/analysis/cards.ts` (`MIN_DRAWS_PICK`), `src/features/dashboard/{DeckGrid,FormatStrip,YourGames,KpiGrid}.tsx`,
`dashboard.css` (remove `.deck-card__rate.is-up/.is-down`), `src/features/decks/DeckPage.tsx` and its
Matchups/Most played parts, `src/features/formatProfile/FormatProfile.tsx`,
`src/features/analysis/{parts.tsx,tabs/Overview.tsx,tabs/Matchups.tsx,tabs/Cards.tsx}`,
`src/components/HeaderArt.tsx` (`SyncArt`, `CoachArt`, `LedgerArt`),
`src/features/account/{AccountPage,SignInScreen}.tsx` + `signin.css`,
`src/features/coach/CoachPage.tsx` + `coach.css`, `src/features/export/ExportPage.tsx`.
Tests run on demo data, as the project requires.
