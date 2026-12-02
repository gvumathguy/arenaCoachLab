// Draft pop-up mockups: one demo draft, five states, shared by options A, B and C.
// Demo numbers, invented card names and a made-up set code. Mirrors the Lab's overlay:
// rankPack (colour fit after 4 picks, curve for the land count, 17Lands quality),
// suggestBuild / splitBasics / buildToArena (land plan), FREE.overlayPicks = [1].
window.POP = {
  set: 'DEMO', event: 'Premier Draft', games: 184230, updated: 'Nov 30', baseline: 55.2,
  names: { W: 'white', U: 'blue', B: 'black', R: 'red', G: 'green' },
  states: {
    // Pack 1, pick 1: no colours yet, so every card fits; ranked by win rate and curve.
    p1p1: {
      label: 'New pack', pack: 1, pick: 1, isNew: true,
      picked: {}, pickedCount: 0,
      cards: [
        { n: 'Gravecall Reaper', c: ['B'], mv: 4, g: 62.8, why: 'Highest win rate in the pack' },
        { n: 'Cinderfall Drake', c: ['R'], mv: 5, g: 61.5, why: 'Flying top end' },
        { n: 'Hush the Tide', c: ['U'], mv: 2, g: 60.2, why: 'Cheap removal' },
        { n: 'Sunlance Recruit', c: ['W'], mv: 2, g: 58.9 },
        { n: 'Brambleback Boar', c: ['G'], mv: 3, g: 57.4 },
        { n: 'Kindle the Ranks', c: ['R', 'W'], mv: 3, g: 57.0 },
        { n: 'Wayfarer’s Lantern', c: [], mv: 2, g: 55.3 },
        { n: 'Mistfold Sentry', c: ['U'], mv: 3, g: 54.6 },
        { n: 'Ashpath Scout', c: ['R'], mv: 1, g: 54.1 },
        { n: 'Gloomvault Thief', c: ['B'], mv: 3, g: 53.8 },
        { n: 'Plainsrider Lancer', c: ['W'], mv: 4, g: 53.2 },
        { n: 'Thornveil Druid', c: ['G'], mv: 2, g: 52.4 },
        { n: 'Scrapyard Mule', c: [], mv: 4, g: 51.0 },
        { n: 'Shrouded Glade', c: [], mv: 0, g: 50.2 },
      ],
    },
    // Pack 2, pick 5: red-white after 18 picks; strong off-colour cards shown apart.
    p2p5: {
      label: 'Mid-draft', pack: 2, pick: 5, isNew: false,
      picked: { R: 9, W: 6, B: 2, U: 1 }, pickedCount: 18,
      curve: [1, 4, 3, 2, 2, 1],
      cards: [
        { n: 'Ridgeline Charger', c: ['R'], mv: 3, g: 60.4, why: 'Fills your 3-drops' },
        { n: 'Kindle the Ranks', c: ['R', 'W'], mv: 3, g: 59.1, why: 'Gold card in your pair' },
        { n: 'Sunlance Recruit', c: ['W'], mv: 2, g: 57.8, why: 'A 2-drop you still need' },
        { n: 'Deepwell Leviathan', c: ['U'], mv: 6, g: 63.1, off: true, why: '1 blue pick so far' },
        { n: 'Gravetide Hex', c: ['B'], mv: 2, g: 61.0, off: true, why: '2 black picks so far' },
        { n: 'Emberglass Wyrm', c: ['R'], mv: 5, g: 56.9 },
        { n: 'Plainsrider Lancer', c: ['W'], mv: 4, g: 54.9 },
        { n: 'Scrapyard Mule', c: [], mv: 4, g: 51.4 },
        { n: 'Mistfold Sentry', c: ['U'], mv: 3, g: 53.0, off: true },
        { n: 'Thornveil Druid', c: ['G'], mv: 2, g: 52.0, off: true },
      ],
    },
    // Between packs: the pick is made, the log is read every second for the next one.
    wait: {
      label: 'Waiting', pack: 2, pick: 6, waiting: true,
      last: 'Ridgeline Charger',
      picked: { R: 10, W: 6, B: 2, U: 1 }, pickedCount: 19,
      curve: [1, 4, 4, 2, 2, 1],
    },
    // Draft over: the land plan, as BuildPanel shows it (17 lands, 23 spells, basics by symbols).
    done: {
      label: 'Draft finished', pack: 3, pick: 14, done: true,
      picked: { R: 21, W: 15, B: 3, U: 2, G: 1 }, pickedCount: 42,
      colors: ['R', 'W'], lands: 17, spells: 23, playables: 27,
      basics: { R: 9, W: 8 },
      curve: [2, 6, 5, 4, 4, 2],
    },
    // Free plan on pick 5: FREE.overlayPicks = [1], so this pick is locked.
    lock: {
      label: 'Free plan', pack: 2, pick: 5, locked: true,
      picked: { R: 9, W: 6, B: 2, U: 1 }, pickedCount: 18,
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
