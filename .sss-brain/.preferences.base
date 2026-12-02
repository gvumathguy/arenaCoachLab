# SSS team taste

What the team and the user like, so every agent starts from the same taste
instead of learning it again from corrections. Every agent reads this at the
start of a run; `ux` ranks its options by it.

How it grows: agents propose additions in their hand-back ("Preference
proposal: ..."); only the coordinator (the main session) writes them here.
The user's corrections count as preferences: when the user corrects a look,
a tone or a way of working, and it applies beyond the task, the coordinator
adds it. Write each one as a plain statement, with its reason when the user
gave one. Never invent taste the user didn't express. Edits flow back to
sssBrain with brain-sync, like lessons.

A project's own CLAUDE.md wins where it differs; a project section here wins
over the team-wide one. Project sections hold taste, not rules the project's
CLAUDE.md already states. If this file grows long, the plan is to split the
project sections into `preferences/<project>.md`.

## Team-wide
- Decisions over menus: make the call, say it in a line with its reason, and
  move on. Offer two or three options only when the look is truly open, each
  with a recommendation.
- Delegate the work so conversations with the user stay on direction, not on
  build detail.
- Plain, short copy. No filler, no marketing voice inside the app.
- Every new text color passes contrast in both themes, on each surface it sits
  on (lesson `web-contrast-both-themes-both-surfaces`).
- Design from tokens: per-item colors get their own variable, never a reused
  global one (lesson `web-react-service-container`).
- Landing and marketing pages go through taste-skill and its gate (lesson
  `web-landing-pages-taste-skill`); app UI goes through Impeccable.
- Motion has a purpose (feedback, orientation, continuity), is quick, and
  honours reduced motion.
- Works on phones and desktops; checked at several widths before it ships.
- Never copy another product's logo, illustrations, photos or exact layout.

## Projects

### arenaCoachLab
The project's `CLAUDE.md` holds its fixed rules: the palette (muted blues,
blacks and grays with petrol and brass accents), standard WUBRG shades,
Urbanist + DM Mono, and the card art rules (no Wizards art or mana symbol
files, card images only in hover previews, traced line art on deck pages).
Read it with this; the taste below adds to it.
- WUBRG colors are for deck identity only, never decoration or accents.
- Copy: plain and short.
- The traced deck line art is as detailed as it was before, with soft,
  blended seams.
- Light mode differs from dark "ever so slightly": subtle contrast lifts,
  never a dramatic change.
- Motion is purposeful and honours reduced motion.
- Negatives and warnings (watch out for, flags to check, problems) use the red
  `--warn` colour, never brass; brass has one job: highlights and the primary
  action (user, 2026-12-02).
- Opponent decks go by their MTGTop8 archetype name ("The Rock (Golgari)"),
  with the generic type ("Green-Black Midrange") in smaller text under it on
  prominent cards (user, 2026-12-02).
- The Coach mark is a head in profile with a question mark, drawn in the app's
  line-icon style.
- The user prefers decisions made and stated over long option lists, and wants
  work delegated so conversations stay on direction.
- Ship each change to the test site as soon as it passes; the user demos as
  changes land (user, 2026-12-02).
- Work as close to the real product as possible without touching the live
  app: every commit, push, pull request, merge and deploy is finished and
  cleaned up (obsolete branches and copies deleted), so the swap to the new
  app is quick when the user calls it (user, 2026-12-02).
