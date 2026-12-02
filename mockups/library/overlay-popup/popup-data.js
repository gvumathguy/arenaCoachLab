// Draft pop-up mockups: one demo draft in seven states, shared by options A, B and C.
// Demo numbers, invented card names and a made-up set code.
//
// The user's rule for the overlay (2026-12-02):
// 1. Pack 1 pick 1: one list, "Best cards", on card quality alone (no colour logic).
// 2. From pick 2: two separate lists, "Best overall" (open to a new colour or a pivot) and
//    "Best in your colours" (sticking with what you have).
// 3. Your colours come from the picks that count: set-aside picks don't count, and late
//    low-value picks don't either (proposed default: from pick 10 of a pack, a pick graded C or
//    lower is "late, not counted" until the player counts it).
// 4. Set aside: a toggle on each pick in the pop-up's "Your picks" list.
// 5. "Your colours" is always written in letters with counts, never colour alone.
// Land plan as the Lab's suggestBuild / splitBasics / buildToArena; free plan = FREE.overlayPicks [1].
window.POP = {
  set: 'DEMO', event: 'Premier Draft', games: 184230, updated: 'Nov 30', baseline: 55.2,
  names: { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' },
  states: {
    p1p1: {
      label: 'New pack', pack: 1, pick: 1, isNew: true, single: true,
      yours: [], counted: {}, notCounted: 0, pickedCount: 0,
      cards: [
        { n: 'Gravecall Reaper', c: ['B'], mv: 4, g: 62.8, why: 'Highest win rate in the pack' },
        { n: 'Cinderfall Drake', c: ['R'], mv: 5, g: 61.5, why: 'Flying top end' },
        { n: 'Hush the Tide', c: ['U'], mv: 2, g: 60.2, why: 'Cheap removal' },
        { n: 'Sunlance Recruit', c: ['W'], mv: 2, g: 58.9 }, { n: 'Brambleback Boar', c: ['G'], mv: 3, g: 57.4 },
        { n: 'Kindle the Ranks', c: ['R', 'W'], mv: 3, g: 57.0 }, { n: 'Wayfarer’s Lantern', c: [], mv: 2, g: 55.3 },
        { n: 'Mistfold Sentry', c: ['U'], mv: 3, g: 54.6 }, { n: 'Ashpath Scout', c: ['R'], mv: 1, g: 54.1 },
        { n: 'Gloomvault Thief', c: ['B'], mv: 3, g: 53.8 }, { n: 'Plainsrider Lancer', c: ['W'], mv: 4, g: 53.2 },
        { n: 'Thornveil Druid', c: ['G'], mv: 2, g: 52.4 }, { n: 'Scrapyard Mule', c: [], mv: 4, g: 51.0 },
        { n: 'Shrouded Glade', c: [], mv: 0, g: 50.2 },
      ],
    },
    // P1P1 was red (Cinderfall Drake): the best overall card, and separately the best for staying mono-red.
    p1p2: {
      label: 'Second pick', pack: 1, pick: 2, isNew: true,
      yours: ['R'], counted: { R: 1 }, notCounted: 0, pickedCount: 1,
      picks: [{ n: 'Cinderfall Drake', c: ['R'], p: 'P1 p1' }],
      cards: [
        { n: 'Gravetide Hex', c: ['B'], mv: 2, g: 61.9, why: 'Best card here' },
        { n: 'Stormcall Adept', c: ['U'], mv: 3, g: 60.6, why: 'Strong 3-drop' },
        { n: 'Brambleback Boar', c: ['G'], mv: 3, g: 58.1, why: 'Solid body' },
        { n: 'Ridgeline Charger', c: ['R'], mv: 3, g: 57.4, why: 'Best red card' },
        { n: 'Ashpath Scout', c: ['R'], mv: 1, g: 56.2, why: 'Cheap red attacker' },
        { n: 'Ember Volley', c: ['R'], mv: 2, g: 55.9, why: 'Red removal' },
        { n: 'Sunlance Recruit', c: ['W'], mv: 2, g: 57.0 }, { n: 'Mistfold Sentry', c: ['U'], mv: 3, g: 54.6 },
        { n: 'Gloomvault Thief', c: ['B'], mv: 3, g: 53.8 }, { n: 'Plainsrider Lancer', c: ['W'], mv: 4, g: 53.2 },
        { n: 'Thornveil Druid', c: ['G'], mv: 2, g: 52.4 }, { n: 'Scrapyard Mule', c: [], mv: 4, g: 51.0 },
        { n: 'Shrouded Glade', c: [], mv: 0, g: 50.2 },
      ],
    },
    // Red-white; one pick set aside by the player, two late picks not counted.
    p2p5: {
      label: 'Mid-draft', pack: 2, pick: 5,
      yours: ['R', 'W'], counted: { R: 8, W: 5 }, notCounted: 3, aside: 1, lateN: 2, pickedCount: 18,
      picks: [
        { n: 'Kindle the Ranks', c: ['R', 'W'], p: 'P2 p4' },
        { n: 'Stormcall Adept', c: ['U'], p: 'P2 p3', aside: true },
        { n: 'Ember Volley', c: ['R'], p: 'P2 p2' },
        { n: 'Sunlance Recruit', c: ['W'], p: 'P2 p1' },
      ],
      curve: [1, 4, 3, 2, 2, 1],
      cards: [
        { n: 'Deepwell Leviathan', c: ['U'], mv: 6, g: 63.1, why: 'Best card here' },
        { n: 'Gravecall Reaper', c: ['B'], mv: 4, g: 61.0, why: 'Strong, adds black' },
        { n: 'Ridgeline Charger', c: ['R'], mv: 3, g: 60.4, why: 'Fills your 3-drops' },
        { n: 'Brightfield Squire', c: ['W'], mv: 2, g: 58.6, why: 'A 2-drop you need' },
        { n: 'Emberglass Wyrm', c: ['R'], mv: 5, g: 56.9, why: 'Top end' },
        { n: 'Plainsrider Lancer', c: ['W'], mv: 4, g: 54.9 }, { n: 'Scrapyard Mule', c: [], mv: 4, g: 51.4 },
        { n: 'Mistfold Sentry', c: ['U'], mv: 3, g: 53.0 }, { n: 'Thornveil Druid', c: ['G'], mv: 2, g: 52.0 },
        { n: 'Gloomvault Thief', c: ['B'], mv: 3, g: 53.8 },
      ],
    },
    // Late in pack 2: what's left is weak; earlier late picks are flagged and ignored.
    late: {
      label: 'Late pack', pack: 2, pick: 12, late: true,
      yours: ['R', 'W'], counted: { R: 10, W: 6 }, notCounted: 3, aside: 1, lateN: 2, pickedCount: 25,
      picks: [
        { n: 'Gloomvault Thief', c: ['B'], p: 'P2 p11', late: true },
        { n: 'Thornveil Druid', c: ['G'], p: 'P2 p10', late: true },
        { n: 'Ridgeline Charger', c: ['R'], p: 'P2 p9' },
        { n: 'Stormcall Adept', c: ['U'], p: 'P2 p3', aside: true },
      ],
      curve: [1, 5, 4, 3, 2, 1],
      cards: [
        { n: 'Plainsrider Lancer', c: ['W'], mv: 4, g: 54.9, why: 'Playable filler' },
        { n: 'Mistfold Sentry', c: ['U'], mv: 3, g: 53.0, why: 'Off colour' },
        { n: 'Scrapyard Mule', c: [], mv: 4, g: 51.4, why: 'Any deck, weak' },
      ],
    },
    wait: {
      label: 'Waiting', pack: 2, pick: 6, waiting: true, last: 'Ridgeline Charger',
      yours: ['R', 'W'], counted: { R: 9, W: 5 }, notCounted: 3, pickedCount: 19,
      curve: [1, 4, 4, 2, 2, 1],
    },
    done: {
      label: 'Draft finished', pack: 3, pick: 14, done: true,
      yours: ['R', 'W'], counted: { R: 21, W: 15 }, notCounted: 6, pickedCount: 42,
      lands: 17, spells: 23, playables: 27, basics: { R: 9, W: 8 },
      curve: [2, 6, 5, 4, 4, 2],
    },
    lock: {
      label: 'Free plan', pack: 2, pick: 5, locked: true,
      yours: ['R', 'W'], counted: { R: 8, W: 5 }, notCounted: 3, pickedCount: 18,
      curve: [1, 4, 3, 2, 2, 1],
    },
  },
}

// 17Lands-style letter: bands of about 1.1 points of win rate around the set's baseline (demo).
window.grade = (g, base = window.POP.baseline) => {
  const d = (g - base) / 1.1
  const L = ['F', 'D', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+']
  return L[Math.max(0, Math.min(10, Math.round(d) + 3))]
}
