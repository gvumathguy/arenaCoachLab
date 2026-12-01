# Palette, clickable cards and theme toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace espresso with petrol and brass, make linked cards look clickable, and give the theme toggle a sun and moon.

**Architecture:** Token swap in `tokens.css` with every `--crema`/`--espresso` use moved to `--brass`/`--petrol`; one shared `card-link` class plus an arrow in `cards.css`; the toggle swaps two inline SVG icons with AnimatePresence.

**Tech Stack:** React 19, TypeScript, motion/react, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-01-tester-agent-and-polish-design.md` (Part 2 only)

## Global Constraints

- Muted blues, blacks, grays; petrol `#4f8f9a` and brass `#d4b06a` in dark; WUBRG unchanged.
- No espresso or crema left in `src/` or `index.html` (comments included).
- Group colors and text uses of brass/petrol ≥ 3:1 against `--bg`; chart series re-validated with the dataviz script.
- Reduced motion respected (MotionConfig `reducedMotion="user"` already wraps the app).
- No comparison screenshots (user preference, CLAUDE.md).

## Review Focus

1. A linked card that is missed by the clickable style (e.g. a new `<Link>` card class): test sweeps every card-like link on the pages that have them (Task 2).
2. Keyboard focus on a clickable card is visible, not only hover (Task 2, `:focus-visible` rule plus screenshot).
3. Phones have no hover: the corner arrow is what marks a clickable card there (Task 2).
4. Light theme contrast for brass and petrol text (Task 1 contrast run).
5. Toggling theme twice quickly leaves one icon, the right one (Task 3 test clicks twice).

---

### Task 1: Petrol and brass replace espresso

**Files:** Modify `src/styles/tokens.css`, every file listed by `grep -rln "crema\|espresso" src index.html`, `src/components/Logo.tsx`, `index.html` (logo copies), `public/favicon.svg`.

- Tokens (dark / light):

  | Token | Dark | Light |
  |---|---|---|
  | `--petrol` | `#4f8f9a` | `#2f6b75` |
  | `--brass` | `#d4b06a` | `#7d5f22` |
  | `--surface` | `#161b21` | `#fcfcfb` |
  | `--surface-2` | `#1f262e` | `#e8e9eb` |

- `--grp-formats: var(--brass)` and `--grp-lab: var(--petrol)`.
- `--espresso*` and `--crema` are removed.
- The `.tile--rate` and `.tile--net` washes use `--petrol`.
- The logo edge becomes `#d4b06a`.

- [ ] **Step 1: Failing test** `src/styles/palette.test.ts` → `it('has no espresso or crema left')`: read `tokens.css` and every `.css`/`.tsx` under `src` and `index.html` via `import.meta.glob(..., { query: '?raw', eager: true })`, and expect none to match `/espresso|crema/i`.
- [ ] **Step 2: Run.** Expected: FAIL, naming files.
- [ ] **Step 3: Implement** the swap.
- [ ] **Step 4: Run** the contrast calculation (petrol and brass vs `--bg` in both themes, ≥ 3:1) and the dataviz validator on the new surfaces. Expected: pass; record the ratios in the commit.
- [ ] **Step 5: Run** `npx vitest run`. Expected: all pass. Commit `Lab: petrol and brass replace espresso`.

### Task 2: Clickable cards

**Files:** Modify `src/styles/cards.css`; add `card-link` to the linked cards (`deck-card`, `fcard` links, `yg__tile`) in their `.tsx`; create `src/components/CardArrow.tsx`.
Test: `src/features/shell/cards.test.tsx`.

**Interfaces:**
- `CardArrow(): JSX.Element`: a 16px `aria-hidden` arrow SVG with `className="card-link__arrow"`.
- CSS:
  - `.card-link`: `position: relative; cursor: pointer; transition: transform, border-color, box-shadow 160ms ease-out`.
  - On hover (hover devices only): `translate: 0 -2px`, `border-color: color-mix(in srgb, var(--section) 55%, var(--card-edge))`.
  - `:active`: `scale: 0.985`.
  - `:focus-visible`: 2px outline in `var(--section)`.
  - `.card-link__arrow`: top-right, `--ink-faint`; it turns `--section` on hover.

- [ ] **Step 1: Failing test:**
  - `it.each(['/app', '/app/constructed', '/app/limited', '/app/brawl', '/app/ladders'])('every card that links somewhere looks clickable (%s)')`: in `main`, every `a` whose class matches `/card|tile/` has class `card-link` and contains `.card-link__arrow`, and there's at least one such link.
  - Plus `it('info cards do not look clickable')`: on `/app`, no `.tile` that isn't a link has `card-link`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run`; take dashboard and Limited screenshots (hover and focus) to look at. Expected: tests pass; the arrow shows; cards lift on hover.
- [ ] **Step 5: Commit** `Lab: linked cards look clickable; info cards stay flat`.

### Task 3: Sun and moon toggle

**Files:** Modify `src/features/shell/AppShell.tsx`, `shell.css`. Test: `src/features/shell/shell.test.tsx`.

- The toggle holds one icon at a time: `<svg data-icon="moon">` in dark, `<svg data-icon="sun">` in light.
- It's wrapped in `AnimatePresence initial={false} mode="popLayout"`, keyed by theme.
- Enter: `{ opacity: 0, rotate: -60, scale: 0.8 } → { opacity: 1, rotate: 0, scale: 1 }`, 200ms ease-out. Exit is the reverse at 150ms.
- The label is unchanged.

- [ ] **Step 1: Failing test** `it('the theme toggle shows a moon in dark and a sun in light')`:
  - start dark, and expect `[data-icon="moon"]` in the button;
  - click, then wait for exactly one icon, `[data-icon="sun"]`;
  - click again, then wait for exactly one icon, `moon`.
- [ ] **Step 2: Run.** Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npx vitest run`. Expected: all pass. Commit `Lab: sun and moon theme toggle`.

### Task 4: Check, record, publish

- [ ] Run the phone overflow script (all routes, 320 and 390px), then `npx tsc -b`, `npm test`, `npm run build`, and the taste-skill gate. Expected: no overflow, gate PASS.
- [ ] Add brain entries for brain hits in Tasks 1–3, then `npm run brain-log`.
- [ ] Commit, push, then republish the artifact (patch the changed files, `shared_live: "public"`).
