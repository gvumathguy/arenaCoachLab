// Same game for every match mockup (demo data). Life, board and hand are at the end of each of your turns.
window.MATCH = {
  title: 'Lost 1–2 vs Dimir Control', deck: 'Ember Rush', colors: ['R', 'W'], opp: ['U', 'B'], bo: 'Bo3', day: 'Dec 1, 2026',
  game: 1, result: 'Lost', endedOn: 'Their turn 9',
  turns: [
    { t: 1, l: [20, 20], b: [0, 0], h: [7, 7], you: ['Mountain'], them: ['Island'] },
    { t: 2, l: [20, 19], b: [1, 0], h: [6, 7], you: ['Plains', 'Cast Ashpath Scout', 'Scout attacks for 1'], them: ['Swamp'] },
    { t: 3, l: [20, 17], b: [2, 0], h: [5, 6], you: ['Mountain', 'Cast Sunlance Recruit', 'Scout attacks for 2'], them: ['Island', 'Hush the Flame on Sunlance Recruit'] },
    { t: 4, l: [20, 15], b: [1, 1], h: [5, 5], you: ['Plains', 'Scout attacks for 2'], them: ['Island', 'Cast Mistfold Sentry'], tag: 'flag', note: 'You ended the turn with Cinder Volley castable while Mistfold Sentry was their only blocker.' },
    { t: 5, l: [18, 15], b: [3, 1], h: [3, 5], you: ['Mountain', 'Cast Ridgeline Charger', 'Cast Brightfield Squire'], them: ['Swamp', 'Tidal Purge: every creature destroyed'], tag: 'swing', note: 'Tidal Purge took three of your creatures for one card.' },
    { t: 6, l: [18, 15], b: [0, 1], h: [2, 4], you: ['Plains', 'Cindercall Drake, countered'], them: ['Island', 'Cast Deepwell Leviathan (5/5)'], tag: 'swing', note: 'They countered the Drake and landed a 5/5 the same turn.' },
    { t: 7, l: [13, 15], b: [1, 1], h: [2, 3], you: ['Mountain', 'Cast Ashpath Scout'], them: ['Leviathan attacks for 5'] },
    { t: 8, l: [8, 13], b: [1, 1], h: [1, 3], you: ['Cinder Volley to their face for 2'], them: ['Leviathan attacks for 5'], tag: 'note', note: 'One card left against their three: out of options first.' },
    { t: 9, l: [3, 13], b: [0, 1], h: [0, 3], you: ['Scout blocks the Leviathan'], them: ['Leviathan attacks for 5: game over'] },
  ],
  better: [
    'Turn 4: Cinder Volley on Mistfold Sentry keeps the Scout attacking and saves two life a turn.',
    'Turn 5: against blue-black with five lands open, hold one creature back from a sweeper.',
  ],
  games: [{ n: 1, r: 'Lost', s: '9 turns' }, { n: 2, r: 'Won', s: '7 turns' }, { n: 3, r: 'Lost', s: '11 turns' }],
}
window.toggleTheme = () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light' }
