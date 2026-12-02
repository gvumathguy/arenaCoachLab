# Build spec: the draft pop-up (option A, with C's tracker on top)

Status: ready to build (UX agent, 2026-12-02). Picked by the user: **A · Top pick large**, with C's
"Your colours · Your picks ›" tracker line moved to the top. The mockups are the look:
`a.html` (layout, hero, rows), `c.html` (the tracker box), `popup.css` (values), `shots/a-*.png`
and `shots/c-*-360.png`. Where this spec and the mockup differ, this spec wins; each difference is
marked **(changed from the mockup)**.

The user's overlay rule (NOTEBOOK, run 4) governs every state:
1. Pack 1 pick 1 (no counted colours yet): one list, "Best cards", on card quality alone.
2. From then on: two separate lists, "Best overall" and "Best in your colours".
3. Your colours come from the picks that count: set-aside and late low-value picks don't count.
4. Setting aside happens in the pop-up (Your picks view).
5. Your colours are written in letters with counts, never colour alone.

Scope: the pop-up, its opener, the pure draft logic it needs, and two small changes to existing
code (`suggestBuild` colours, `LiveDraft` shared and schedulable). No backend, no new dependency.

---

## 1. How it opens

### 1.1 Where the button is
- **Overlay page** (`src/features/overlay/OverlayPage.tsx`): a row directly under the `PageHeader`,
  above the free-plan `ProLock`:
  - Closed: `[Pop out]` button (`chip chip--sm connect__primary`) + muted line "A small window that
    stays on top of Arena while you draft."
  - Open: muted line "The overlay is open in its own window." + `[Close pop-up]` (`chip chip--sm`).
  - Unsupported (see 1.6): no button; muted line "Pop-out needs Chrome or Edge on a computer. Here,
    keep this page beside Arena."
- **Draft-start banner** (`src/features/draftPrompt/DraftPrompt.tsx`): when supported, a
  `[Pop out]` button first in `.draft-prompt__actions` (primary style), and "Open overlay" drops to
  plain `chip chip--sm`. Its click opens the pop-up (same handler) **and** calls
  `draftWatch.dismiss()`. It does not navigate. Free users get it too (pick 1 of each pack is free).
- The page and the banner never both show (the banner hides on `/app/overlay`, as today).

### 1.2 Who owns the window: `PopoutProvider`
New `src/features/overlay/popout/PopoutProvider.tsx`, mounted in `AppShell` inside `MotionConfig`,
wrapping the routes and `DraftPrompt`. It survives route changes, so the pop-up stays open while
the player browses the Lab. It provides, via `usePopout()`:

```ts
interface Popout {
  supported: boolean            // see 1.6
  open: boolean
  error?: string                // last open failure, shown under the button
  openWindow(): Promise<void>   // must be called synchronously from a click handler
  close(): void
}
```

The provider also owns the **one shared `LiveDraft`** (today `LiveOverlay` creates its own with
`useMemo`). Expose it as `useLiveDraft()`; it is started while the Overlay page is mounted **or**
the pop-up is open (a ref count: `acquire()` / `release()`; `start()` on 0→1, `stop()` on 1→0).
The page and the pop-up then read the same state, so a set-aside made in the pop-up shows on the page.

### 1.3 `openWindow()` step by step
1. Guard: `if (!supported || open) return`. The call must run inside the click handler before any
   `await` other than `requestWindow` itself (user activation; a call without it rejects with
   `NotAllowedError`).
2. Size: read `localStorage['acl-popout-size']` (`{w,h}`, written on close, 1.4); default
   `{ w: 360, h: 560 }`; clamp `w` to 300–480 and `h` to 420–720.
3. `const pip = await window.documentPictureInPicture.requestWindow({ width: w, height: h })`.
   Don't pass `preferInitialWindowPlacement` or `disallowReturnToOpener` (defaults: the browser
   remembers placement, and the back-to-tab button stays). The sizes are the content area; the
   browser draws its own thin bar above it. The browser may clamp them; the layout copes (2.1).
4. Set up the document:
   - `pip.document.documentElement.lang = 'en'`, `dataset.theme = theme` (from `useTheme`; an
     effect keeps it in sync while open), `pip.document.title = 'Arena Coach · Draft'`.
   - **Copy stylesheets** (`copyStyles(from: Document, to: Document)`, new file
     `popout/copyStyles.ts`): for each `document.styleSheets` entry, try `sheet.cssRules` → write a
     `<style>` with the joined `cssText`; if that throws (cross-origin: the Google Fonts sheet),
     append a `<link rel="stylesheet" href={sheet.href}>`. Also copy the two `<link rel="preconnect">`
     tags. Fonts then load in the PiP document from Google Fonts like the main page (no font files).
   - **Keep copying**: a `MutationObserver` on `document.head` (childList) mirrors any `<style>` or
     stylesheet `<link>` added later (Vite dev injects styles; lazy chunks add CSS). Disconnect on close.
   - Import the pop-up's CSS (`popout/popout.css`) from `PopoutProvider.tsx` so it is in the main
     document before the window opens.
   - `pip.document.body.className = 'pop-body'` (margin 0, `background: var(--bg-raise)`,
     `color: var(--ink)`, `font: 14px/1.4 var(--font-text)`, `height: 100vh`, `overflow: hidden`).
5. Render: the provider keeps `pipWindow` in state and renders
   `createPortal(<PopoutPanel />, pipWindow.document.body)`. React context crosses the portal, so
   `useServices()`, the router, settings and plan all work, and the state is the main tab's.
6. `acquire()` the shared `LiveDraft`, and move its timer to the pop-up (1.5).
7. On any rejection: set `error` to "The browser didn't open the pop-up. Try the button again." and
   keep the in-page overlay. Never retry automatically.

### 1.4 Closing
- `pip.addEventListener('pagehide', onClose, { once: true })`. `onClose`: save
  `{ w: pip.innerWidth, h: pip.innerHeight }` to `acl-popout-size`, disconnect the observer,
  `release()` the `LiveDraft`, clear `pipWindow` (the portal unmounts).
- `close()` (the page's Close pop-up button) calls `pipWindow.close()`; the same `pagehide` path runs.
- Closing or reloading the Lab tab closes the pop-up (browser behaviour); nothing else to do.
- `openWindow()` while open does nothing (only one PiP window per page).

### 1.5 Timers and animation inside the pop-up (important)
- When the Lab tab is hidden (Arena in front, Chrome minimised), Chrome throttles the tab's timers
  and stops its `requestAnimationFrame`. So:
  - **`LiveDraft` gets a scheduler**: `start(timers = window)` uses `timers.setInterval` /
    `timers.clearInterval`. While the pop-up is open, the provider restarts it with
    `timers = pipWindow` (a visible window); on close, back to `window`. Unit-test that `start`
    uses the given scheduler. Whether this fully avoids throttling is open item 7.3.
  - **No `motion` (Framer) animation inside the pop-up.** Motion runs on the main window's
    `requestAnimationFrame`, which stops when the tab is hidden, and would leave elements stuck at
    their start values (opacity 0). Use CSS animations and transitions only; they run in the PiP
    document. The pop-up imports nothing from `motion/react`.
  - Reduced motion: CSS `@media (prefers-reduced-motion: reduce)` works in the PiP document because
    the stylesheets are copied; JS checks use `pipWindow.matchMedia(...)`.
- **Card names are plain text** in the pop-up: `CardName` portals its hover preview into the main
  window's `document.body`, and a 300×418 image doesn't fit the window anyway. Render
  `<span className="pop-name" title={fullName}>`. (Hover previews stay on the page.)
- Links that go to the Lab (See Pro, Open the full build, Back to the Lab) call
  `navigate(path)` in the shared router and then `window.focus()` (best effort to bring the tab
  forward; the browser may refuse, which is fine).

### 1.6 Supported or not
- `supported = typeof window !== 'undefined' && 'documentPictureInPicture' in window && window.top === window`.
  Feature-detect only; never sniff the user agent. Today that is Chrome and Edge 116+ on desktop;
  MDN also lists recent Firefox. Safari and every mobile browser have none.
- Unsupported: the button is not rendered (1.1 copy), the banner shows its current buttons, and
  the in-page overlay works as today. Phones never see a Pop out button.
- The page must be top-level and https (the Lab on `arenacoach-lab.web.app` and `localhost` both qualify).

---

## 2. Layout

### 2.1 Sizes and the compact switch
- Requested: **360×560** (regular). Designed second size: **300×420** (compact), reached by the
  player resizing the window.
- `.pop-root` fills the body (`height: 100vh; display: flex; flex-direction: column;
  container: pop / size`). Compact styles apply with
  `@container pop (max-width: 339px) or (max-height: 499px)`. No JS size checks, so the component
  tests don't care about size.
- Everything in every state fits without scrolling at 300×420 and up. Below that (the browser
  allowed a smaller window), `.pop-main` gets `overflow-y: auto` as a fallback; the footer credit
  stays pinned.
- Structure: `.pop-root` > `.pop-sweep` (new-pack line, absolute) + `.pop-main` (header, tracker,
  body; `padding: var(--pop-pad-y) var(--pop-pad-x)`; flex column, `gap: 10px`, compact `8px`) +
  `.pop-foot` (`margin-top: auto; border-top: 1px solid var(--line)`, same padding, the credit).

### 2.2 Pop-local custom properties (in `popout.css`, on `.pop-root`)
| Name | Regular | Compact | Why not a token |
|---|---|---|---|
| `--pop-pad-y` | 12px (`--space-3`) | 10px | the window is small |
| `--pop-pad-x` | 14px | 12px (`--space-3`) | as the mockup |
| `--pop-radius` | 10px | 10px | between `--radius-s` 8 and `--radius-m` 14 |

Everything else uses `src/styles/tokens.css`: `--bg-raise` (window), `--surface` (hero, tracker,
pick rows), `--surface-2` (empty lane), `--line`, `--line-strong`, `--ink`, `--ink-muted`,
`--ink-faint` (decoration only), `--petrol-text` (live, new, links, "Yours"), `--brass` (top grade
of each list, Copy for Arena), `--on-brass`, `--accent` (curve bars), `--mana-*` (colour dots,
lane, basics split), `--font-display`, `--font-text`, `--font-mono`, `--ease-out`, `--dur-fast`.

### 2.3 Type (nothing under 11px)
| Element | Class | Font | Size / weight | Colour |
|---|---|---|---|---|
| Where ("Pack 2 · pick 5") | `.pop-where` | text | 14 / 600 | ink |
| Live / Done label | `.pop-live` | mono | 11 / 500 | petrol-text (Done: ink-muted) |
| New pack chip | `.pop-new` | mono | 11 / 500 | petrol-text |
| Tracker line | `.pop-yours` | text | 12 / 400; counts in mono 12 / 500 ink | ink-muted |
| Your picks link | `.pop-picks-link` | text | 12 / 500 | petrol-text |
| Curve ticks | `.pop-curve small` | mono | 11 | ink-muted |
| List heading | `.pop-lh` | text | 13 / 600 | ink; right-side mono 11 ink-muted |
| Hero name | `.pop-hero-name` | display | **18 / 600 (changed from the mockup's 17**, for the 1.25× step over 14px body**)**; compact 16 | ink |
| Hero meta | `.pop-meta` | text | 12 | ink-muted |
| Hero grade | `.pop-grade--xl` | display | 28 / 700, `letter-spacing: -.01em` | brass |
| Row grade | `.pop-grade` | display | 20 / 700 | ink |
| Win rate | `.pop-pct` | mono | 12 | ink-muted |
| Row rank | `.pop-rank` | mono | 11 | ink-muted |
| Row name | `.pop-name` | text | 14 / 400, one line, ellipsis | ink |
| Fit tag | `.pop-fit` | text | 12 | petrol-text (Yours / Any deck) or ink-muted (Adds X) |
| Colour letters | `.pop-letters` | mono | 11 | ink-muted |
| Hint lines | `.pop-hint` | text | 12 / 1.4 | ink-muted |
| Credit | `.pop-credit` | text | 11 / 1.4 | ink-muted; link petrol-text |
| Waiting / done title | `.pop-title` | display | 18 / 600 | ink |
| Picks view row name | `.pop-pn` | text | 14 / 600 (set aside / late: 500 ink-muted) | ink |
| Toggle | `.pop-tog` | text | 12 | ink-muted; pressed petrol-text |
| Back link | `.pop-back` | text | 13 | petrol-text |
| Land control | `.pop-landctl` | text | 13; numbers mono | ink |
| Basics split labels | `.pop-split` | mono | 11 / 500 | per-colour ink (2.6) |
| Copy for Arena | `.pop-btn-brass` | text | 14 / 650 | on-brass on brass |

### 2.4 The pieces, top to bottom (pack states)
1. **Header** `.pop-hd`: flex, space-between, `gap: 8px`. Left `.pop-where` "Pack 2 · pick 5"
   (`Sealed pool` for Sealed). Then `.pop-new` chip when new (3.8). Right `.pop-live` (3.9).
2. **Tracker** `.pop-track` (from option C, **moved to the top**): `background: var(--surface)`,
   `border: 1px solid var(--line)`, `border-radius: var(--pop-radius)`, `padding: 8px 10px`,
   grid `gap: 6px`.
   - Row 1 `.pop-tl` (flex, space-between, baseline): `.pop-yours` line (4.4) and the
     `Your picks ›` button `.pop-picks-link` (no border, chevron 11px). Hidden when no picks.
   - Row 2 regular: grid `minmax(0,1fr) 96px`, `gap: 12px`: the lane (6px tall, `border-radius: 3px`,
     segments `--mana-*` by counted share, `aria-hidden`) and the curve (26px tall, 6 bars
     1, 2, 3, 4, 5, 6+, bar `background: var(--accent)`, `border-radius: 2px 2px 0 0`, min 2px).
     Compact: the lane only, full width.
3. **Lists** (4.3). Each list is a `<section class="pop-list" aria-labelledby>`, grid `gap: 6px`.
   The second list gets `.pop-list--yours`: `padding-top: 8px; border-top: 1px solid var(--line)`.
   - Heading `<h2 class="pop-lh">`: "Best overall" with a right-aligned `All 13 ›` button
     (mono 11, petrol-text; opens the Pack view, 3.10) **(added to the mockup)**; "Best in your
     colours" with the colour letters right-aligned (`R-W`, mono 11 ink-muted); P1P1: "Best cards"
     with "on card quality" right-aligned and the `All 14 ›` button below the list, as the mockup's
     `.more` row (`border: 1px solid var(--line)`, `border-radius: var(--radius-s)`,
     `padding: 7px 10px`, 13px ink-muted).
   - **Hero** `<article class="pop-hero">` for the list's first card: flex, `gap: 10px`,
     `padding: 9px 10px`, `background: var(--surface)`, `border-radius: var(--pop-radius)`,
     `border: 1px solid color-mix(in srgb, var(--brass) 55%, transparent)`. Body: name (one line,
     ellipsis) and a meta line: colour dots + letters, then in Best overall the fit tag, then
     ` · reason` (4.6; compact drops the reason in Best overall). Right: `.pop-hero-grade` (grid,
     centred, `gap: 4px`, `min-width: 40px`): grade letter (brass) over the win rate.
     **No card image placeholder (changed from the mockup)**: card images appear only in hover
     previews, and the pop-up has none.
   - **Rows** `<ol class="pop-rows">` (`gap: 2px`, no list style): `<li class="pop-row">`, grid
     `16px 28px minmax(0,1fr) auto`, `gap: 8px`, `padding: 5px 10px`, align centre: rank (2, 3),
     grade (ink), name + colour dots + letters, then the fit tag (Best overall) or the win rate
     (other lists).
   - Counts: regular = hero + 2 rows per list; compact = hero + 1 row per list. P1P1 single list:
     hero + 2 rows (both sizes), then the All button.
4. **Hint** (late picks only, 3.4) `.pop-hint`.
5. **Footer** `.pop-foot`: the 17Lands credit, always (4.8). **(changed from the mockup:** the
   footer's "Your colours" line and the Your picks bar move into the top tracker, as the user asked.)

### 2.5 Colour dots and letters
New `PopColours` component: 9px circles (`--mana-*`, `box-shadow: inset 0 0 0 1px rgb(0 0 0 / .3)`,
`gap: 3px`, `aria-hidden`) followed by `.pop-letters` ("RW", colourless "C"). **Don't reuse
`ManaPips`** here: its letter is drawn inside the circle at 0.52 × size, under 11px at this size.

### 2.6 Basics split colours (done state)
`.pop-split`: 24px tall, `border-radius: 6px`, flex segments sized by count, each
`background: var(--mana-x)` with text colours copied from `manaPips.css` (W `#3a3220`, U `#0b2238`,
B `#17121a`, R `#fff4f2`, G `#0d2616`). A segment narrower than its label shows the number only;
the whole bar has `role="img"` and `aria-label="9 Mountain, 8 Plains"`.

### 2.7 Reuse vs new
- Reuse (functions): `suggestBuild`, `splitBasics`, `buildToArena`, `clampLands`, `MIN_LANDS`,
  `MAX_LANDS`, `DEFAULT_LANDS`, `BASIC_NAME` (`landPlan.ts`); `cardQuality`
  (`ratingsService.ts`); `copyText` (`core/download`); `FREE.overlayPicks` (`billing/tiers.ts`);
  `useRatings`, `useCards`, `usePlan`, `useSettings`, `useServices`; `MANA_ORDER`, `sortColors`.
- Reuse (UI): `chip chip--sm connect__primary` for the Pop out / Close buttons on the page and banner.
- Extract: the overlay's `RatingsCredit` into `src/features/overlay/RatingsCredit.tsx` with a
  `compact` prop, used by the page and the pop-up (one source for the credit wording).
- New, all classes prefixed `pop-` in `src/features/overlay/popout/popout.css`: `PopoutProvider`,
  `PopoutPanel` (state switch), `PopHeader`, `PopTracker`, `PopLists`, `PopHero`, `PopRow`,
  `PopColours`, `PopPicksView`, `PopPackView`, `PopWaiting`, `PopDone`, `PopLock`, `PopAnnouncer`.
- **Class names**: never unprefixed. The mockup's first window class `.pip` collided with the shared
  pip class (lesson `web-css-class-names-collide`); in the app, `.pip`, `.pips` (`manaPips.css`,
  `pageHeader.css`, `formatProfile.css`) and `.dot` (`formats.css`) already exist. The mockup's
  `.lane`, `.curve`, `.grade`, `.fit`, `.live`, `.more`, `.lock`, `.hint` are free today but generic,
  so they become `pop-lane`, `pop-curve`, `pop-grade`, `pop-fit`, `pop-live`, `pop-more`,
  `pop-lock`, `pop-hint`.

---

## 3. States

`PopoutPanel` picks one state from `LiveDraft.status`, `DraftState`, the plan and the view:

| Order | Condition | State |
|---|---|---|
| 1 | `status` is `no-source` or `needs-permission` | Not connected (3.11) |
| 2 | no `DraftState` | No draft yet (3.11) |
| 3 | `sealed` | Sealed (3.6) |
| 4 | `complete` | Finished (3.6) |
| 5 | free plan and `!FREE.overlayPicks.includes(pickNumber)` and pack not empty | Free-plan lock (3.7) |
| 6 | `pack.length === 0` | Waiting (3.5) |
| 7 | no counted colours | Single list (3.1) |
| 8 | otherwise | Two lists (3.2–3.4) |

View (`'pack' | 'picks' | 'all'`, component state, resets to `'pack'` on a new pick) overlays
states 5–8: `picks` = Your picks view (3.3), `all` = Pack view (3.10).

### 3.1 Single list (P1P1, or nothing counted yet)
Header, tracker ("No picks yet: every colour is open"; no Your picks link while there are no
picks), "Best cards · on card quality", hero + 2 rows (win rate on the right, no fit tags), the
`All 14 ›` row, footer. Shot: `shots/a-p1p1-360.png` (without the card placeholder).

### 3.2 Two lists (P1P2 onward)
Header, tracker, "Best overall" (fit tag on hero and rows), "Best in your colours R" (win rate on
rows). Example P1P2 after a red first pick: Best overall Gravetide Hex `Adds B`, Best in your
colours Ridgeline Charger. If the in-colour list is empty (no card in the pack fits), it shows one
muted line: "Nothing in R in this pack." Shot: `shots/a-p1p2-360.png`.

### 3.3 Mid-draft with set-aside: the Your picks view
Opened by `Your picks ›`. Replaces `.pop-main` content (footer stays):
- `.pop-pv-hd`: `‹ Pack 2 · pick 5` back button (focus lands here on open) and the Live label.
- The tracker line and lane (same as 2.4.2, no curve).
- `<h2 class="pop-lh">Your picks <span>18</span></h2>`.
- `<ul class="pop-plist">`, newest first, scrolls inside the view (`overflow-y: auto; flex: 1;
  min-height: 0`): this secondary view may scroll; the pack view never does.
- Row `.pop-prow`: flex, space-between, `padding: 6px 8px`, `border-radius: var(--radius-s)`,
  `background: var(--surface)`, `border: 1px solid var(--line)`. Left: name (`.pop-pn`) + colours;
  meta line "P2 p4" (mono) and, when not counted, ` · Set aside` or ` · Late · not counted`.
  Uncounted rows: `background: transparent; border-style: dashed`.
- Right, one `.pop-tog` button (pill, `border: 1px solid var(--line-strong)`, `padding: 4px 10px`):
  - counted → `Set aside` (`aria-pressed="false"`);
  - set aside → check icon + `Set aside` (`aria-pressed="true"`, petrol-text border and text);
    pressing counts it again;
  - late default → `Count it` (plain button); pressing counts it; a counted late pick then shows
    `Set aside` like any other.
- Hint under the list: "Throwaway picks? Put them in your sideboard in Arena, and set them aside
  here so they don't steer your colours." (Reviewer, 2026-12-02: the user's rule says to tell the
  player to sideboard throwaways.) Regular adds: " Late picks graded C or lower start uncounted; Count it brings one back."
- Escape or the back button returns to the pack view and focuses `Your picks ›`.
- Shot: `shots/a-p2p5-picks-360.png`.

### 3.4 Late picks (uncounted by default)
Rule (4.5): from pick 10 of a pack, a pick graded C or lower starts uncounted. While the current
pick is 10 or later, the pack view adds the hint under the lists: regular "Late pick: it won't count
toward your colours unless you count it. Sideboard throwaways in Arena." compact "Late pick: it
won't count. Sideboard throwaways." (Only when the pack's best card is itself C or lower would the taken card be late,
but the hint is shown from pick 10 regardless: it's cheap and the rule is easy to remember.)
Shot: `shots/a-late-360.png`.

### 3.5 Waiting
`pack` empty, not complete. Header (no chip), tracker (with curve at regular), then `.pop-wait`:
title "Waiting for the next pack" (`.pop-title`), meta "You took {last picked name}. Pick {n}
shows here as soon as it reaches the log." where `{n}` is the next pick from `pickPosition`. Before
any pick: "Waiting for pack 1" / "Pick 1 shows here as soon as it reaches the log."

### 3.6 Finished: the land plan (and Sealed)
Header shows "Draft complete" (or "Sealed pool") and the still `Done` dot. Body `.pop-done`
(grid, `gap: 10px`):
- Title "Draft complete: 42 cards" (`.pop-title`); Sealed: "Sealed pool: 84 cards".
- Meta "R-W from 36 counted picks · 27 playables for 23 slots" (`· 3 short` when short).
- Land control `role="group" aria-label="Lands in your build"`: `−` (aria-label "Fewer lands",
  disabled at `MIN_LANDS`), `<output aria-live="polite">17 lands · 23 spells</output>`, `+`
  ("More lands", disabled at `MAX_LANDS`). Buttons 28×28, `border-radius: 7px`,
  `border: 1px solid var(--line-strong)`. Changes write `settings.set({ limitedLands })`, the same
  setting the page uses. When not 17: a `Back to 17` link button.
- Basics split bar (2.6).
- Regular only: "Your 23 by mana value" (`.pop-lh`) and the curve at 40px.
- Actions: `Copy for Arena` (`.pop-btn-brass`: `border: 0; border-radius: 9px; padding: 9px 14px`,
  brass fill; brass's one job in this state) + `<span role="status">` "Copied: in Arena, import it
  into your deck." (compact "Copied.") or "Copy was blocked here." Then a link button
  "Open the full build in the Lab" (navigates to `/app/overlay`, 1.5).
- Build = `suggestBuild(fullPool, lands, quality, colours)` where `colours` come from the counted
  picks (4.7). Free plan: replace everything after the title with `PopLock` "Your suggested 40 is
  part of Pro" / "Land count, the basics split and Copy for Arena."
- Sealed: no counted/uncounted (every card counts; Your picks link hidden); free plan gets the lock
  "Sealed pool help is part of Pro" / "Pro ranks your pool and suggests the 40."
- Shot: `shots/a-done-360.png`.

### 3.7 Free-plan lock
Header (Live), tracker (colours are not a Pro feature; Your picks works), then `.pop-lock`
(`border: 1px dashed var(--line-strong)`, `border-radius: var(--pop-radius)`, `padding: 12px`,
grid `gap: 6px`): lock icon (16px line, ink-muted) + title "Pick 5: live pick help is part of Pro"
(15/600); body (13 ink-muted) "Free ranks the first pick of each pack. Pack {next} pick 1 is free
again." In pack 3: "Free ranks the first pick of each pack; that was the last one this draft."
Regular adds "Pro ranks every pick in two lists and suggests your 40." Link "See Pro"
(petrol-text, navigates to `/app/plans`, 1.5). Copy matches `FREE_FEATURES` wording. On pick 1 of
each pack the free user gets the full lists (3.1/3.2). Shot: `shots/a-lock-360.png`.

### 3.8 The new-pack signal
"New" = the `(packNumber, pickNumber)` pair changed **and** `pack.length > 0`, compared with the
previous render's pair (`useRef`). Not on first render of the window (opening mid-pick isn't news).
- **Sweep**: `.pop-sweep` (absolute, top 0, full width, 3px, `background: var(--petrol-text)`,
  `transform-origin: 0 50%`), animation `scaleX(0 → 1)` **420ms `var(--ease-out)`**, then fades
  out (`opacity 1 → 0`, 180ms, delay 1600ms). Replays via `key={packNumber-pickNumber}`.
- **Chip** "New pack" (`.pop-new`: pill, `border: 1px solid color-mix(in srgb, var(--petrol-text)
  60%, transparent)`, `padding: 2px 8px`): shown for **6s** after arrival, then fades out over
  180ms (**changed from the mockup**, which kept it until the pick; since every pick brings a new
  pack, a permanent chip would mean nothing).
- **Rows**: hero and rows `opacity 0 → 1`, `translateY(6px) → 0`, **240ms `var(--ease-out)`**,
  delays 0 / 40 / 80ms (cap at 80ms), keyed on the pick so they replay once per pick only.
- Reduced motion: no sweep animation or fade (the line shows statically while the chip shows),
  the chip appears and disappears without fading, rows appear at once. Set-aside toggles and the
  tracker numbers change in place, no animation in either mode. The view switch (pack ↔ picks) is
  an instant swap **(changed from the mockup's 200ms slide**, to keep the pop-up quiet over a game;
  it's a high-frequency action**)**.
- All of it in CSS (1.5).

### 3.9 The Live dot
`.pop-live`: 7px dot + label.
- **Live** (petrol-text, 2s pulse ring: `box-shadow 0 0 0 0 → 0 0 0 6px transparent`, as the
  mockup's `@keyframes pulse`): only while `status === 'watching'`, the draft is not complete, and
  the last successful read was under 5s ago. `title="Reads the log every second"`.
- **Done** (still `--ink-faint` dot, ink-muted label): draft or Sealed complete.
- **Paused** (still dot, ink-muted): watching but no read for 5s or more (tab throttled), or not
  connected. Needs `LiveDraft.lastReadAt` (set on every `ok`/`unchanged` result) and a 1s re-check
  driven by the pop-up's timer.
- Reduced motion: no pulse in any state.

### 3.10 Pack view (`All 13 ›`)
Back button `‹ Pack 2 · pick 5`, then every card in the pack in one `<ol>` (`pop-row` rows, rank,
grade, name, colours, fit tag when colours are counted, win rate), sorted as Best overall; it may
scroll. Escape/back returns and focuses the All button.

### 3.11 Not connected, no draft
- Not connected: `.pop-wait` title "Not reading the log" + "Connect the MTGA folder in the Lab
  (or press Sync once there), then come back." + link button "Back to the Lab" (navigates to
  `/app/overlay`). The folder picker stays in the tab.
- No draft: title "Waiting for a draft" + "Start a Draft or Sealed event in Arena; the pack appears
  here." Live dot pulses (the log is being read).

---

## 4. Data and logic

All new logic is pure, in **`src/core/draft/draftPicks.ts`** (no React), with
`draftPicks.test.ts`. Names below are the API to implement.

### 4.1 Inputs
- `DraftState` from `LiveDraft` (`pack`, `picked` oldest first, `packNumber`, `pickNumber`,
  `complete`, `sealed`, `event`, `setCode`).
- `PoolCard` per grpId, built as the page does today (`info()` in `OverlayPage.tsx`; move it to a
  shared `usePoolCard()` helper so the page and the pop-up build cards the same way).
- `SetRatings` from `useRatings(setCode)`; rating lookup by name with the `' // '` front-face
  fallback (as `ratingOf` today; move it into `draftPicks.ts` as `ratingFor(ratings, name)`).
- Lands setting (`limitedLands`, clamped).

### 4.2 Grades: letter + win rate
- `gradeScale(ratings): { mean: number; sd: number } | null`: mean and population standard
  deviation of `gih` over every card in the set file that has `gih` (they already need 200+ games).
  `null` when fewer than 20 cards have `gih` (pick-order-only sets).
- `gradeOf(rating, scale): { letter: string; rank: number } | null`:
  `LETTERS = ['F','D','C-','C','C+','B-','B','B+','A-','A','A+']`,
  `rank = clamp(round((gih - mean) / sd / 0.5) + 4, 0, 10)`. So the set's average card is C+,
  +1 sd is B, +2 sd A-, +3 sd A+, −1 sd C-, −2 sd F. `null` without `gih` or scale. This is the
  Lab's own scale, not 17Lands' grades; the credit line already says the numbers are 17Lands data.
- Display: grade letter + `{(gih*100).toFixed(1)}%`. No `gih` but `ata`: no letter; the grade slot
  shows `–` (ink-muted) and the win-rate slot shows `ATA 2.1`. No rating: `–` and nothing.
- Quality for sorting: the existing `cardQuality(rating, baseline)` (win rate over baseline, or
  pick order). Unrated cards score 0.

### 4.3 The two lists
`packLists(pack: PoolCard[], yours: ManaColor[], quality, lands) → { mode: 'single' | 'two';
overall: Ranked[]; inColours: Ranked[] }`
- `overall`: the whole pack sorted by `quality` desc; ties by `curveFit(manaValue, lands)` desc,
  then name. No colour logic at all (the user's "in a vacuum").
- `mode = 'single'` when `yours` is empty (P1P1, or every pick so far is uncounted or colourless);
  then only `overall` is shown, titled "Best cards".
- `inColours`: `overall` filtered to cards whose colours are all in `yours` (colourless cards
  included), same order.
- `Ranked` = `PoolCard & { quality: number; fit: Fit }`.
- When the set has no ratings file: `overall` falls back to the existing `rankPack` order (colours
  and curve), the grade slots show `–`, and the credit line says "No card ratings for {SET} yet:
  ranking by colours and curve." (current wording).

### 4.4 Which picks count, and your colours
- `pickPosition(index, packSize) → { pack, pick }`: `pack = floor(index / packSize) + 1`,
  `pick = index % packSize + 1`. `packSize` = the pack's length seen at pick 1 of pack 1 (stored
  with the marks, 4.9); default **14** until seen.
- `pickStatus(index, grpId, marks, defaultCounted) → 'counted' | 'aside' | 'late'`: a mark for
  that index (whose `grpId` matches) wins; otherwise `'late'` if `defaultCounted` is false, else
  `'counted'`.
- `yourColours(picks: { card: PoolCard; status }[], quality) → { colours: ManaColor[];
  counts: Partial<Record<ManaColor, number>>; counted: number; notCounted: number }`:
  - `counts`: over **counted** picks only, each card adds 1 to each of its colours (a gold R/W card
    adds 1 to R and 1 to W); colourless and land cards add nothing. (Cards, not mana symbols: it's
    what the player reads as "how many red picks".)
  - Order: count desc; ties by the summed `quality` of counted picks in that colour, then WUBRG.
  - **Yours**: the first colour if its count ≥ 1; the second too if its count ≥ 1 and
    ≥ `SECOND_COLOUR_SHARE` × the first's count. `SECOND_COLOUR_SHARE = 0.34` (exported, to tune).
    Never more than two. Examples: R 1 → R; R 1 · W 1 → R-W (order by quality); R 8 · W 5 → R-W;
    R 8 · W 2 → R (W shows as "Adds W" in Best overall); R 6 · W 5 · B 5 → R plus the better of W/B.
  - `notCounted` = picks with status `aside` or `late`.
- Tracker line (`.pop-yours`), letters with counts, never colour alone:
  - no picks: "No picks yet: every colour is open"
  - picks but nothing counted: "Your colours: none counted yet · not counted 2"
  - otherwise: "Your colours: **R 8 · W 5** · not counted 3" (only colours with a count, in count
    order; the "not counted" part only when > 0). Regular, one counted pick: "Your colours: **R 1**
    (1 pick)" as the mockup. The lane shows the same counts; the curve shows counted non-land picks
    by mana value (0–1 in the first bar, 6+ in the last), `role="img"` with an aria-label
    ("Counted picks by mana value: 1 at 1, 4 at 2, …").

### 4.5 Late picks start uncounted (the proposed rule)
`defaultCounted(position, rating, scale): boolean` is **false** when
`position.pick >= LATE_FROM_PICK` (10) **and** the card is low value:
- with a grade: `rank <= LATE_MAX_RANK` (3, i.e. C or lower);
- pick-order only: `ata >= LATE_MIN_ATA` (8.0);
- unrated: never late (we can't judge it; the player can set it aside).
Constants exported. Sealed: everything counts (no positions).

### 4.6 Fit and reasons
- `fitOf(card, yours) → { kind: 'yours' | 'any' | 'adds'; adds: ManaColor[] }`: colourless →
  `any`; all colours in `yours` → `yours`; else `adds` with the missing colours in WUBRG order.
- Labels, shape + word: `yours` → filled 8px square (petrol-text) + "Yours"; `any` → filled
  square + "Any deck"; `adds` → hollow square (`inset 0 0 0 1.5px var(--ink-muted)`) + "Adds B" /
  "Adds BG". Shown only in Best overall (and the Pack view); the in-colours list doesn't need it.
- `reasonFor(...)` for the hero meta (short, honest, nothing invented):
  - single list / Best overall #1: "Highest win rate in the pack" (has `gih`) or "Picked earliest
    by 17Lands players" (ata only); none without ratings.
  - Best in your colours #1: if it is also Best overall #1, "Also best overall"; else
    "Best {letters} card here" (e.g. "Best R-W card here").

### 4.7 The build at the end
`suggestBuild(pool, lands, quality, colors?)`: **add the optional `colors` parameter** to
`landPlan.ts` (when given, it replaces `mainColors(pool)`), plus a test. The pop-up passes the
whole pool (every pick, so a late in-colour playable can still make the 40) and
`colors = mainColors(countedPicks)` (falls back to `mainColors(pool)` when nothing is counted).
Basics with `splitBasics`, export with `buildToArena`, both unchanged.

### 4.8 The credit (always visible)
`.pop-foot` always holds the credit, in every state and view, at both sizes:
- regular: "Ratings from [17Lands](sourceUrl) public data · {SET} {Event} · {games} games · {date}"
  (the page's wording, pick-order-only sets say "pick order only so far");
- compact: "Ratings: [17Lands](sourceUrl) public data · {SET} · {date}";
- no ratings: "No card ratings for {SET} yet: ranking by colours and curve."
The link opens in a new tab (`target="_blank" rel="noreferrer noopener"`; from a PiP window that
opens a normal tab).

### 4.9 Set-aside storage (per draft, in the browser)
- Service, not a raw `localStorage` call in components: `DraftMarksStore` in
  `src/core/services/draftMarks.ts` with `LocalDraftMarksStore` (real) and `MemoryDraftMarksStore`
  (fakes/tests), wired in `appServices.tsx`, read via `useServices().draftMarks` and a
  `useDraftMarks(key)` hook (`useSyncExternalStore`).
- Key: `draftKey(state) = `${state.event}#${state.picked[0]}`` (null until the first pick exists;
  then nothing can be marked anyway). Same event drafted twice with the same first pick: the
  `grpId` check per index (4.4) drops marks that don't match.
- Record: `{ v: 1, packSize?: number, marks: Record<index, { grpId: number; mark: 'count' | 'aside' }>,
  updatedAt: number }`. `'count'` = the player counted a late pick or un-set-aside a pick; `'aside'`
  = set aside. Toggling back to the default deletes the mark.
- Storage: one `localStorage` key `acl-draft-marks-v1` holding the 10 most recent drafts (by
  `updatedAt`); writes wrapped in try/catch (storage can be missing; marks then last for the
  session only). Demo mode uses the memory store, so demo and the player's data never mix.
- `packSize` is written the first time the pop-up or page sees pick 1 of pack 1 with a non-empty pack.

### 4.10 Unit tests (`draftPicks.test.ts`, plus the two existing files)
- `gradeScale` / `gradeOf`: average → C+, +1 sd → B, +3 sd and beyond → A+, −2 sd and below → F,
  null without `gih`, null scale under 20 cards.
- `packLists`: single mode with no colours; two lists after one red pick (the P1P2 example); the
  in-colours list includes colourless; ties broken by curve then name; empty in-colours list.
- `yourColours`: gold cards count for both; set-aside and late picks excluded; the 0.34 threshold
  (R 8 · W 2 → R; R 8 · W 3 → R-W); tie broken by quality then WUBRG; never three colours.
- `defaultCounted`: pick 9 C → counted; pick 10 C → late; pick 12 B- → counted; ATA-only 8.0 →
  late; unrated → counted; Sealed → counted.
- `pickPosition` with 14 and 15; `pickStatus` with a mark whose grpId doesn't match (ignored).
- `fitOf` and `reasonFor` labels.
- `landPlan.test.ts`: `suggestBuild` with `colors` given uses them.
- `liveDraft` test: `start(timers)` uses the given scheduler; `lastReadAt` set on reads.
- `draftMarks` test: 10-draft cap, storage throwing doesn't throw.

Component tests (Vitest + Testing Library, fake services, demo draft fixture): `PopoutPanel`
rendered directly (no PiP) in each state of section 3; the Your picks toggle changes the tracker
numbers and the in-colours list; free plan on pick 5 shows the lock and on pick 1 the lists; the
credit is present in every state. `PopoutProvider` with a stubbed `documentPictureInPicture`
(returns a window object around a `document.implementation.createHTMLDocument()` document):
requests `{ width: 360, height: 560 }` (or the saved size, clamped), copies a `<style>`, portals the
panel, and unmounts on `pagehide`; without the API, no Pop out button and the fallback line.

---

## 5. Accessibility
- **Landmarks**: `.pop-root` is `<main aria-label="Draft pop-up">` (it's its own document). Lists
  are `<section aria-labelledby>` with `<h2>`; the hero is an `<article>` whose accessible name is
  "Top pick: {name}".
- **Grade**: visible letter + win rate; accessible text on the grade element: "Grade B+, 61.0% win
  rate when drawn" (ATA only: "Picked 2.1 on average"; none: "No rating"). The `%` text is then
  `aria-hidden` to avoid reading it twice.
- **Colours**: dots `aria-hidden`; the letters are read ("R W"); add `aria-label="Colours: R W"` on
  the group.
- **Fit**: square `aria-hidden`, the word is the label ("Adds B").
- **Focus order** (pack view): Your picks › → All 13 › → the credit link. Rows are not focusable
  (nothing to do on them). Picks view: back → each row's toggle in list order → credit. Done: − →
  + → Back to 17 (when shown) → Copy for Arena → Open the full build → credit. Lock: See Pro →
  Your picks → credit. Visible focus ring: `outline: 2px solid var(--petrol-text);
  outline-offset: 2px` on every `.pop-*` button and link.
- Opening a view moves focus to its back button; closing returns focus to the opener. Escape closes
  a view. The window never grabs focus on a new pack.
- **Toggles**: `aria-pressed` for Set aside; "Count it" is a plain button whose label includes the
  card ("Count it: Gloomvault Thief", visible text stays "Count it"); likewise "Set aside: {name}".
- **Live region** (`PopAnnouncer`): one visually hidden `<p aria-live="polite" aria-atomic="true">`.
  It speaks **once per new pick**, 400ms after the new pack renders (so a quick second log update
  replaces rather than queues): "Pack 2, pick 5. Best overall: Deepwell Leviathan, A plus. Best in
  your colours: Ridgeline Charger, A minus." Single list: "Pack 1, pick 1. Best card: Gravecall
  Reaper, A." Lock: "Pack 2, pick 5. Pick help is part of Pro." Draft complete: "Draft complete."
  Nothing on window open, on every one-second read, on set-aside, or on the 6s chip fade. The land
  count `<output>` and the Copy status keep their own polite announcements. The in-page overlay
  adds no announcer.
- Contrast (measured on the tokens, WCAG ratios): dark: ink 14.9 / 14.1, ink-muted 7.0 / 6.6,
  petrol-text 7.5 / 7.1, brass 8.9 / 8.4 (on bg-raise / surface); light: ink 13.1 / 17.2,
  ink-muted 5.8 / 7.7, petrol-text 5.0 / 6.6, brass **4.4** / 5.8. So **brass text only on
  `--surface`** (the hero), never on the window's `--bg-raise` in light mode; on-brass on brass
  8.9 dark / 5.8 light. `--ink-faint` only for the still dot.
- Text ≥ 11px everywhere (2.3); targets ≥ 24px (toggles 26px tall, land buttons 28px).

---

## 6. Acceptance checks (tester)
1. **Opening**: on Chrome desktop, Pop out on the Overlay page and on the draft-start banner opens a
   window with a 360×560 content area (`innerWidth`/`innerHeight`), Urbanist and DM Mono loaded,
   the current theme. A second click while open does nothing; Close pop-up closes it; closing it
   from its own ×, or reloading the tab, leaves the page working. Resize, close, reopen: the new
   size is reused (clamped 300–480 × 420–720).
2. **Shared state**: set a pick aside in the pop-up; the page's picks line and build change too.
   Navigate the Lab to another page; the pop-up keeps updating.
3. **Sizes**: at 360×560 and 300×420, in both themes, every state of section 3 fits with no scroll
   and no clipped text in the pack view (Playwright: `scrollHeight <= clientHeight` on `.pop-main`
   and `scrollWidth <= clientWidth` on every row, using `PopoutPanel` in a fixed-size frame with
   the demo draft). Compact shows hero + 1 row per list and no curve.
4. **Rule**: P1P1 shows one list "Best cards" with no fit tags; after a red P1P1 the next pick shows
   "Best overall" and "Best in your colours R"; set aside the red pick and the pop-up returns to one
   list; a pick-10 C card appears as "Late · not counted" and Count it adds it to the counts.
5. **Free plan**: pick 1 of each pack ranked; pick 2+ shows the lock with the right "free again"
   pack (and the last-pack wording in pack 3); the finished state shows the build lock.
6. **Finished**: − / + stay within 12–20; the basics split and Copy for Arena output match
   `buildToArena` for the counted colours; the status line says Copied.
7. **Motion**: a new pack plays the 420ms sweep, the chip for 6s, the row fade once; nothing moves
   on one-second reads. Under `prefers-reduced-motion: reduce` (emulated in the PiP window too):
   no sweep, fade, slide or pulse; content appears at once. The Live dot pulses only while reading
   a live draft, shows Done when complete, Paused after 5s without a read.
8. **Contrast** in both themes on both surfaces (lesson `web-contrast-both-themes-both-surfaces`):
   every text colour above 4.5:1 where it sits; brass never on `--bg-raise` in light.
9. **Unsupported**: in Safari, Firefox without the API, and at 390px on a phone emulator, no Pop out
   button, the fallback line shows, the in-page overlay works; the banner shows Open overlay.
10. **Credit**: the 17Lands credit with its link is visible in every state, view and size, and the
    no-ratings wording appears for a set without a ratings file.
11. **Accessibility**: tab order as section 5; screen reader (NVDA or VoiceOver on the page side)
    hears one announcement per pick and nothing between; grades read as letter + win rate.
12. **No motion import** in `src/features/overlay/popout/` (grep `motion/react`), no unprefixed
    class in `popout.css`, no card image in the pop-up.
13. `npm test` and `npm run build` pass.

---

## 7. Open items (verify in a real draft)
7.1 **Over Arena**: the pop-up beside **windowed and borderless** Arena at 1080p and 1440p stays on
    top and stays legible at 300 px wide. Arena's **exclusive fullscreen** may draw over every other
    window, including always-on-top ones; if it does, the pop-up can't help there, and the page and
    banner copy should add "Use Arena in windowed or borderless mode." Check before shipping copy.
7.2 **Sideboard moves**: whether Arena's Player.log records moving a card to the sideboard during
    a draft (the user's other wording for setting a pick aside). If it does, a later change can
    pre-mark those picks as set aside; until then the in-pop-up toggle is the only path.
7.3 **Throttling**: with the Lab tab hidden for 10+ minutes and the pop-up driving `LiveDraft` from
    its own timer (1.5), confirm reads still happen every second (watch the Live dot never turns
    Paused during a full draft). If Chrome still throttles, the fallback is keeping the Lab tab in
    its own visible window; say so in the Paused state's text.
7.4 **Initial size**: whether Chrome honours 360×560 exactly at 100%, 125% and 150% display scaling.
7.5 **Grade scale feel**: check the 0.5-sd bands against a real set file (e.g. how many cards land
    on A or better); tune the band width in one constant if the letters feel too generous.

## 8. Builder decisions left open
- Whether the **in-page overlay** also switches to the two lists now (recommended, same rule; it
  can reuse `packLists` and render `PopLists` in a wider column), or keeps `rankPack` until a
  follow-up. The pop-up must not wait for it. At minimum, the page's "Your picks" line and its
  `BuildPanel` use `yourColours` / the counted colours so the two never disagree.
- The exact module split inside `src/features/overlay/popout/` (one file per piece or a few).
