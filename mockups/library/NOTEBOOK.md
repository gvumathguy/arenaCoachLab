# UX notebook: Arena Coach Lab

Started 2026-12-02 by the SSS UX agent. What I learned about this project's taste, house
rules for the library, what to research next, and taste-file proposals for the coordinator.

## The taste, as I read it
- **Quiet base, two accents with jobs.** Muted blue-black surfaces; petrol for "live / you are
  here / links", brass for "the one thing to act on or look at". Brass works best when it has
  one job per screen (the top pick, the primary button, a play flag).
- **WUBRG is data, not decoration.** Mana colors appear only where they say something about a
  deck or card (pips, the basics split, the color lane). That is why every brand option drops
  today's five-color strip from the logo.
- **Line drawing is the house hand.** The Coach head, the section icons and the traced deck art are all
  contour lines; a logo in the same pen (brand option C) fits better than a filled badge.
- **The mosaic of small squares is the signature picture.** It reads as "data, filled in over time".
  Use it as header art and as a band; don't repeat it in every card.
- **Plain, short copy.** Sentence case, no slogans, says what happens ("When a match ends, it shows
  up here"). The landing copy passed taste-skill's copy check with 0 FAIL and 0 WARN (A and C).
- **Honesty is part of the look.** Demo data is labelled, 17Lands is credited on screen,
  "nothing about you leaves your computer" is stated once, plainly.
- **Light mode is a near twin.** Same layout, deeper page tone, darker edges; brass drops to
  #7d5f22 for text. The light panels on the brand sheets check this.

## House rules for library mockups
- **Functional text ≥ 11px.** Labels, meta rows, timecodes, table cells, chips and axis ticks are
  11px or larger; only sr-only text and sup/sub are exempt. (Coordinator, 2026-12-02.)
- **Pulse only for a live feed.** A pulsing dot is allowed only where data really updates live
  (the draft overlay reads the log every second), it carries a text label ("Live"), and it stops
  under `prefers-reduced-motion`. Anything else gets a static dot. (Coordinator, 2026-12-02.)
- **Placeholders only for assets.** No card images, card art, mana symbol files or other brands'
  logos saved in the library. Cards are named tiles; the game window is a labelled placeholder.
- **Same content across options**, so only the look differs; demo data and invented card names.
- **Color never alone.** Grades are a letter and a number; play flags are a filled square, swings
  an outlined one, plus a text label.
- **Fan Content notice** on every mockup page.
- **No kicker labels above headings.** No small tracked uppercase label stacked on a heading; the heading carries it, and any extra words go into the heading or the line below. (Coordinator, 2026-12-02.)
- **At least one ≥1.25× size step between heading and body** on every page; section headings are real headings (sentence case, bigger and bolder than body), never 11px mono caps. (Coordinator, 2026-12-02.)
- **Phone frames for phone areas.** Phone-layout mockups draw each state in a 375px frame on desktop and full width at ≤560px, and are shot at 1440, 390 and 430.
- **Measure contrast in both themes on every surface** (lesson `web-contrast-both-themes-both-surfaces`);
  the faint ink is for decoration only.

## Run 2 (2026-12-02): first run and Coach
What I learned:
- **The first screen is a state machine, not a page.** Nothing connected, watching, uploaded file, phone, and after the move to arenacoach.io each need their own sentence; the app's `firstGames.ts` already has them, so mockups should be built from that copy, with a state switch, not a single frame.
- **No fake numbers on an empty dashboard.** The empty mosaic and dashed tiles that say *when* each fills (Plausible's honesty, applied) beat sample charts on the player's own view. Demo data stays a separate, labelled switch.
- **The Coach's trust comes from receipts.** Now that a deck is optional, each answer should say what it used ("Used: all your games · 68 matches") and list the games and turns behind it, with the same flag and swing shapes as the match page. That ties the Coach to the replay we already have.
- **Brass held to one job on both screens** (Connect the MTGA folder; Send). Petrol carries context chips, links and the watching dot.
- **Watching dot is static.** Folder watching checks every 2 s for a finished match, but nothing visibly streams, so it gets a still dot and "last checked 9:41 PM" (house rule kept).
- Nimble's agent run read no pages this time (ungrounded summary); I checked the key references with Firecrawl reads and marked snippet-only ones in INDEX.md.

## Run 3 (2026-12-02): phone layout and ways into the Coach
What I learned:
- **The bar is fine; the More sheet is where it is won or lost.** Material, Apple and NN/g agree on five labelled items. Apple's warning is about More hiding things, so the sheet should name each section and say what it holds (one line), grouped like the sidebar.
- **Dense stats on 390 means fewer shapes, not smaller text.** One headline number, a 2 by 2 of tiles, and rows with bars read at a glance without breaking the 11px floor; a swipeable table works only with a pinned first column and a visible hint, so it belongs on Analysis.
- **The bar moves for the keyboard, never for scroll.** Material allows hide-on-scroll but not with a screen reader; Apple says hiding it loses people. The one place it should step aside is while typing to the Coach.
- **Context has to be seen and removable.** Every assistant that does this well (Copilot, VS Code, Gemini) shows the selection as a chip or card and lists what it used under the answer. Our "Looking at" card plus the run-2 "Used:" line covers both ends.
- **Say the cost before a one-tap ask.** With 5 asks a week, a ready question must say "uses 1 of 3 left" before it spends one.
- Run-2 fixes: kicker labels and flat type hierarchy were real; both are now house rules above.
- Firecrawl reads worked for Material, Apple, NN/g, VS Code and Microsoft Learn; GitHub Docs, the Gemini blog, FotMob and the old Duolingo Max post read empty, so those are marked snippet-only or dropped.

## Run 4 (2026-12-02): the draft pop-up
The user's rule for the overlay (2026-12-02, via the coordinator). Every overlay design follows it:
1. **Pack 1 pick 1: one list, "Best cards", on card quality alone** ("in a vacuum"), no colour logic.
2. **From pick 2: two clearly separated lists**, "Best overall" (open to adding a colour or pivoting) and "Best in your colours" (sticking with what you have). Example: P1P1 red, so P1P2 shows the best card overall and, apart, the best for staying mono-red.
3. **Your colours come from the picks that count**: picks set aside don't count, and late low-value picks (end-of-pack throwaways) don't pull the colours either.
4. **Setting aside happens in the overlay**: a Set aside toggle on each pick in a compact Your picks list, with the hint "Throwaway picks? Set them aside so they don't steer your colours." The user's other wording, moving throwaways to the sideboard in Arena, depends on the log recording sideboard moves during a draft, which is unverified, so the toggle is the dependable path.
5. **Show which colours count right now**, in letters with counts ("Your colours: R 8 · W 5 · not counted 3"), never colour alone.

What I learned:
- **The pop-up has to fit, not scroll.** At 300×420 two lists of two, a picks bar and the 17Lands credit just fit; anything more goes behind a tap (the Your picks view, "All 13 cards"). I checked every frame for overflow with a script, which also caught a real bug: `.pip` collides with the shared mana-pip class in `_shared/app.css` (lesson `web-css-class-names-collide`), so the window class is `.pop`.
- **Brass gets one job per list, petrol owns "live" and "new".** With two lists there are two cards to look at, so brass marks the top of each list; the new-pack signal (a sweep line and a chip) is petrol so it never competes with the pick.
- **The pick number is the least useful big thing.** Option C leads with it, but the game already shows it; its tracker line ("Your colours … · Your picks ›") is the part worth keeping.
- **Set aside needs its own view.** A toggle on every pick doesn't fit next to the lists; a picks bar at the bottom that opens a Your picks view does, and "late, not counted" rows get a Count it button instead.
- **Browser facts changed.** MDN now lists Firefox 151 for Document PiP, so "Chrome and Edge only" is no longer quite true; Safari and mobile still have none.

## Run 5 (2026-12-02): the pop-up build spec
The user chose A with C's tracker on top; the spec is `overlay-popup/spec.md`.
What I learned:
- **A PiP window can't lean on the main tab's animation loop.** Motion (Framer) runs on the main
  window's `requestAnimationFrame`, which stops when the Lab tab is hidden behind Arena, so pop-up
  motion is CSS only, and the log timer runs from the PiP window. The same goes for `CardName`: its
  hover preview portals into the main document, so names in the pop-up are plain text.
- **"New" has to expire.** In a draft every pick brings a new pack, so a chip that stays until the
  pick says nothing; it shows for 6 s and the sweep runs once.
- **Brass fails on `--bg-raise` in light (4.4:1)**: fine on `--surface` (5.8). The top grade sits
  in the hero card, so it passes; brass text must never sit on the window background.
- **The rule needed numbers**: your colours = card counts over counted picks, a second colour
  from 34% of the first, never three; late = pick 10+ and graded C or lower (ATA 8+ without win
  rates); grades are the Lab's own half-sd bands around the set's mean, not 17Lands' letters.

## Run 6 (2026-12-03): stat highlights and bare pages
What I learned:
- **Colour every number and nothing stands out.** The dashboard colours all ten deck rates green or red (even 2–8), so a highlight needs the default to go neutral first. That is the biggest change in the spec.
- **Honest thresholds need one rule, not a table of magic numbers.** An 80% Wilson interval plus a 55/45 gap plus a per-stat minimum explains itself and kills the current "Best card: 100% when drawn" (5 draws).
- **Alias tokens must be declared in both theme blocks.** `--hl-good: var(--brass)` set only in `:root` keeps dark brass in light mode (1.9:1); caught by measuring every chip on its tinted surface.
- **The design check flags coloured glow** (option B), which is a fair strike against it on top of weak tiles being nearly invisible.
- **Bare pages are the ones without art from their own information**: Sign in, Coach, Export. Settings is long but flat; Ladders has art but an empty half.

## What I'd research next
0. **The pop-up in a real Chrome window over Arena** (now spec section 7: exclusive fullscreen, legibility, sideboard moves, timer throttling): open a Document PiP prototype from the Lab beside windowed and borderless Arena at 1080p and 1440p, check legibility at 300 px and whether the log records sideboard moves during a draft (rule 4's other wording).
0b. **Settings at-a-glance strip and the Ladders list's empty half** (stat-highlights SPEC.md, "Next").
1. **Deck page with traced line art**: references for contour illustration next to data
   (editorial sports graphics, topographic map styles) and the soft blended seams the user wants;
   include the "Ask the Coach about this deck" button from run 3.
2. **Motion for the replay**: how a turn change should animate (board diff in, life count tick)
   at under 200 ms, with a reduced-motion version; use the emil `choreograph` skill. Add the side panel's
   open and the phone sheet's drag here.
3. **Analysis on a phone**: the pinned-column matchup table from phone option C, hands and sideboard views at 390.
4. **Ladders and social**: standings tables in FotMob and chess.com clubs.
5. **Empty states inside sections** (a match with no turn detail, a new set with no ratings yet), using the run-2 rule: say when it fills, never fake it.
6. A **Taste Engine extraction** of the shipped Lab once a direction is chosen, to check the
   build against the mockup with its brand-adherence verifier.

## Proposed additions to the team taste file (the coordinator decides)
1. **Brass has one job per screen**: the primary action or the single thing to look at; never
   decoration, never a border on everything.
2. **WUBRG only carries deck or card identity**: not in logos, section marks, charts of
   non-color data, or marketing decoration.
3. **Section marks share the logo's pen**: 24px grid, 1.6px round stroke, `currentColor`, at most
   one accent point.
4. **Grades and flags never rely on color alone**: a letter or number with every grade, a shape
   and a word with every flag.
5. **Show the real product as proof**: landing pages use HTML-built product fragments with demo
   data labelled, not stock imagery or invented testimonials and user counts.
6. **Live indicators**: the pulse rule above.
7. **Empty states never show made-up numbers**: on the player's own view, an empty stat says when
   it fills ("after your first match"); demo numbers only behind the labelled demo switch.
8. **AI answers show what they used and cite the player's games**: a "Used:" line on every Coach
   answer and links to the games and turns behind each claim, with a plain "Was this useful?".
9. **Set-up copy has one source**: first-run, tutorial and Sync messages share one text module
   (today `core/firstGames.ts`); mockups take their copy from it.
10. **Phone bar: five labelled items, More names what it holds**: every bar item has a one-word label;
    the current one gets a shape (pill) as well as color; the More sheet lists each section with a one-line
    description, grouped like the sidebar.
11. **The phone bar never hides on scroll**; it steps aside only while the keyboard is up (the Coach composer).
12. **Phone stats keep the 11px floor by showing fewer shapes**: one headline number, tiles, rows with bars;
    tables that swipe only with a pinned first column and a visible hint, and the page never scrolls sideways.
13. **The Coach always says what it is looking at**: entering from a turn or a deck pins a "Looking at" card
    and a removable chip; the answer's "Used:" line and receipts close the loop, and a link returns to the exact turn.
14. **Say what an AI ask costs before spending it**: one-tap questions show the asks left ("uses 1 of 3 left").
15. **Draft suggestions follow the user's rule**: one quality-only list on pack 1 pick 1, then "Best overall" and "Best in your colours" as two separate lists; your colours from counted picks only, shown in letters with counts.
16. **Throwaway picks are the player's call**: an in-overlay Set aside on every pick, late low-value picks start uncounted with a one-tap Count it.
17. **Always-on-top windows are opaque, fit without scrolling at their smallest size, and keep the data credit visible**; anything more is one tap away.

