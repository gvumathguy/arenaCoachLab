// Same pack for both draft mockups. Demo numbers, invented cards and a made-up set code.
window.DRAFT = {
  set: 'DEMO', event: 'Premier Draft', packNo: 1, pick: 4, games: 184230, updated: 'Nov 30',
  baseline: 55.2,
  picked: [
    { n: 'Ashpath Scout', c: ['R'], mv: 1 }, { n: 'Cinder Volley', c: ['R'], mv: 2 }, { n: 'Brightfield Squire', c: ['W'], mv: 2 },
  ],
  pack: [
    { n: 'Ridgeline Charger', c: ['R'], mv: 3, gih: 60.8, why: 'fills your 3-drop' },
    { n: 'Deepwell Leviathan', c: ['U'], mv: 6, gih: 61.9, off: true },
    { n: 'Sunlance Recruit', c: ['W'], mv: 2, gih: 58.9, why: 'second 2-drop' },
    { n: 'Emberglass Wyrm', c: ['R'], mv: 5, gih: 58.1, why: 'top end' },
    { n: 'Tidal Purge', c: ['U', 'B'], mv: 5, gih: 59.4, off: true },
    { n: 'Hush the Flame', c: ['U'], mv: 2, gih: 56.7, off: true },
    { n: 'Wayfarer’s Lantern', c: [], mv: 2, gih: 54.0, why: 'any deck' },
    { n: 'Brambleback Boar', c: ['G'], mv: 3, gih: 55.6, off: true },
    { n: 'Plainsrider Lancer', c: ['W'], mv: 4, gih: 54.9, why: 'fits' },
    { n: 'Gloomvault Thief', c: ['B'], mv: 3, gih: 53.8, off: true },
    { n: 'Kindle the Ranks', c: ['R', 'W'], mv: 3, gih: 57.3, why: 'gold card, your pair' },
    { n: 'Mistfold Sentry', c: ['U'], mv: 3, gih: 52.6, off: true },
    { n: 'Scrapyard Mule', c: [], mv: 4, gih: 51.1, why: 'filler' },
  ],
  lands: 17,
  curve: { have: [1, 2, 0, 0, 0, 0], target: [1, 6, 5, 4, 3, 2] },
  basics: { R: 9, W: 8 },
}
// 17Lands-style letter: bands of ~1.1 points of win rate around the baseline (demo).
window.grade = (g, base) => { const d = (g - base) / 1.1; const L = ['F', 'D', 'C-', 'C', 'C+', 'B-', 'B', 'B+', 'A-', 'A', 'A+']; return L[Math.max(0, Math.min(10, Math.round(d) + 3))] }
window.toggleTheme = () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light' }
