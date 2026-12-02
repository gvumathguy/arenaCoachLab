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

## What I'd research next
1. **Phone layout and bottom bar**: teammates will test on phones; check the bar's five items (Dashboard, Decks, Analysis, Coach, More) against FotMob, Strava and chess.com's apps, and where the Coach composer sits above the bar.
2. **Coach entry points in context**: "Ask about this turn" from a play flag, "Ask about this deck" from the deck header (Duolingo's moment-of-mistake entry).
3. **Deck page with traced line art**: references for contour illustration next to data
   (editorial sports graphics, topographic map styles) and the soft blended seams the user wants.
4. **Motion for the replay**: how a turn change should animate (board diff in, life count tick)
   at under 200 ms, with a reduced-motion version; use the emil `choreograph` skill.
5. **Ladders and social**: standings tables in FotMob and chess.com clubs.
6. **Empty states inside sections** (a match with no turn detail, a new set with no ratings yet), using the run-2 rule: say when it fills, never fake it.
7. A **Taste Engine extraction** of the shipped Lab once a direction is chosen, to check the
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
