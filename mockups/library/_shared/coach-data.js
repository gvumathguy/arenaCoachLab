// Same conversation for every Coach mockup (demo data, invented card names). The Coach works with or without a deck.
// The head-with-question-mark icon is the Lab's own line icon (src/features/shell/Icon.tsx), drawn here as an inline SVG path.
window.COACH_ICON = 'M9 21v-3H8a2 2 0 0 1-2-2v-2.5H4.3L6 10a7 7 0 1 1 10 6.3V21M11.2 8.6a1.9 1.9 0 1 1 2.7 1.7c-.6.3-.9.7-.9 1.2v.4M13 14.2h.01'
window.coachIcon = (size = 18) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="${window.COACH_ICON}"/></svg>`
window.COACH = {
  plan: 'Free', limit: 5, used: 2, period: 'week', resets: 'Monday 00:00 UTC',
  deck: { name: 'Ember Rush', colors: ['R', 'W'], format: 'Standard', record: '14–9', wr: '61%', games: 23, lands: 23, curve: [0, 9, 10, 7, 4, 2, 1], top: ['Ashpath Scout', 'Cinder Volley', 'Ridgeline Charger', 'Cindercall Drake'] },
  scope: { all: 'All your games · 68 matches', deck: 'Ember Rush · 23 games' },
  threads: [
    { id: 'g1', title: 'Why do I lose to Dimir?', ctx: 'All games', when: 'Today' },
    { id: 'g2', title: 'Mulligan a one-lander on the play?', ctx: 'Ember Rush', when: 'Yesterday' },
    { id: 'g3', title: 'Is Cindercall Drake worth 4 mana?', ctx: 'Ember Rush', when: 'Nov 28' },
    { id: 'g4', title: 'How many lands for a 2-color aggro deck', ctx: 'No deck', when: 'Nov 26' },
  ],
  suggestions: {
    general: ['Why do I lose to Dimir Control?', 'When should I mulligan?', 'How many lands should I run?'],
    deck: ['What should Ember Rush sideboard against control?', 'Is 23 lands right for this curve?', 'Which card is pulling its weight least?'],
  },
  question: 'Why do I keep losing to Dimir Control?',
  answer: [
    'You are 1–4 against Dimir Control this month, and four of those losses share a shape: you commit three or more creatures by turn 5, they answer with one sweeper, and you run out of cards first.',
    'Against blue-black with five lands open, hold one creature back and cast it after the sweeper. Your burn is better aimed at their few early blockers than at their face, so the Scout keeps attacking.',
  ],
  evidence: [
    { game: 'Dec 1 · Lost 1–2', turn: 'Turn 5', what: 'Tidal Purge took three creatures for one card', tag: 'swing' },
    { game: 'Nov 29 · Lost 0–2', turn: 'Turn 6', what: 'Same sweeper after you emptied your hand', tag: 'swing' },
    { game: 'Dec 1 · Lost 1–2', turn: 'Turn 4', what: 'Ended the turn with Cinder Volley castable', tag: 'flag' },
  ],
  followups: ['Show me the games', 'What should I side in?', 'Build a hold-back plan for turn 5'],
}
window.toggleTheme = () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light' }
