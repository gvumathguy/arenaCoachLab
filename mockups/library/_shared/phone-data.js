// Phone layout and Coach entry mockups (demo data, invented card names).
// Nav mirrors src/features/shell/nav.ts (order, groups, which five sit in the bar);
// icon paths are the Lab's own line icons from src/features/shell/Icon.tsx.
window.ICONS = {
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  dash: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  decks: 'M6 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6zM9 3v18M20 6v14',
  analysis: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  coach: 'M9 21v-3H8a2 2 0 0 1-2-2v-2.5H4.3L6 10a7 7 0 1 1 10 6.3V21M11.2 8.6a1.9 1.9 0 1 1 2.7 1.7c-.6.3-.9.7-.9 1.2v.4M13 14.2h.01',
  constructed: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  limited: 'M5 4h9l5 5v11H5zM14 4v5h5M8 13h8M8 17h5',
  brawl: 'M12 3l3 6 6 .9-4.5 4.3 1 6.3L12 17.5 6.5 20.5l1-6.3L3 9.9 9 9z',
  ladders: 'M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10',
  export: 'M12 3v12M7 10l5 5 5-5M4 19h16',
  overlay: 'M3 5h18v12H3zM8 21h8M12 17v4',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z',
  tutorial: 'M4 6l8-3 8 3-8 3zM8 8v5c0 1.7 1.8 3 4 3s4-1.3 4-3V8M20 6v6',
  brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1',
  send: 'M12 19V5M6 11l6-6 6 6',
  back: 'M15 18l-6-6 6-6',
  close: 'M6 6l12 12M18 6L6 18',
  arrow: 'M5 12h14M13 6l6 6-6 6',
}
window.icon = (name, size = 20, sw = 1.6) => `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${name === 'more' ? 3 : sw}" stroke-linecap="round" stroke-linejoin="round"><path d="${window.ICONS[name]}"/></svg>`

window.NAV_GROUPS = [
  { id: 'games', label: 'Your games' }, { id: 'formats', label: 'Formats' }, { id: 'ai', label: 'AI tools' },
  { id: 'account', label: 'Account' }, { id: 'lab', label: 'Lab' },
]
window.NAV = [
  { id: 'dashboard', label: 'Dashboard', icon: 'dash', phone: 'bar', group: 'games' },
  { id: 'decks', label: 'Decks', icon: 'decks', phone: 'bar', group: 'games' },
  { id: 'ladders', label: 'Ladders', icon: 'ladders', phone: 'more', group: 'games', desc: 'Friday league, 6 players' },
  { id: 'analysis', label: 'Analysis', icon: 'analysis', phone: 'bar', group: 'games' },
  { id: 'constructed', label: 'Constructed', icon: 'constructed', phone: 'more', group: 'formats', desc: 'Ranked and play queues' },
  { id: 'brawl', label: 'Brawl', icon: 'brawl', phone: 'more', group: 'formats', desc: 'Commanders you play' },
  { id: 'limited', label: 'Limited', icon: 'limited', phone: 'more', group: 'formats', desc: 'Drafts and runs' },
  { id: 'coach', label: 'Coach', icon: 'coach', phone: 'bar', group: 'ai' },
  { id: 'overlay', label: 'Overlay', icon: 'overlay', phone: 'more', group: 'ai', desc: 'Draft ratings beside Arena' },
  { id: 'export', label: 'Export', icon: 'export', phone: 'more', group: 'ai', desc: 'Decks and history as files' },
  { id: 'settings', label: 'Settings', icon: 'settings', phone: 'more', group: 'account', desc: 'Arena log, theme, demo data' },
  { id: 'tutorial', label: 'Tutorial', icon: 'tutorial', phone: 'more', group: 'account', desc: 'Set up in three steps' },
  { id: 'brain', label: 'Brain', icon: 'brain', phone: 'more', group: 'lab', desc: 'How this Lab was built' },
]

// The player's demo dashboard, as it would read on a phone.
window.DASH = {
  scope: 'Standard · this season',
  headline: { label: 'Win rate', value: '57%', sub: '39–29 in 68 matches', delta: '+4 pts this week' },
  tiles: [
    { label: 'Rank', value: 'Platinum 2', sub: '3 pips to Platinum 1' },
    { label: 'This week', value: '6–3', sub: '9 matches' },
    { label: 'Best deck', value: 'Ember Rush', sub: '61% · 23 games' },
    { label: 'On the play', value: '64%', sub: 'on the draw 50%' },
  ],
  trend: [48, 52, 50, 55, 53, 51, 56, 57], // weekly win rate, 8 weeks
  matchups: [
    { opp: 'Dimir Control', colors: ['U', 'B'], rec: '1–4', wr: 20, games: 5, play: '0–2', draw: '1–2' },
    { opp: 'Mono-Green Stompy', colors: ['G'], rec: '5–1', wr: 83, games: 6, play: '3–0', draw: '2–1' },
    { opp: 'Azorius Fliers', colors: ['W', 'U'], rec: '4–3', wr: 57, games: 7, play: '2–1', draw: '2–2' },
    { opp: 'Rakdos Midrange', colors: ['B', 'R'], rec: '3–3', wr: 50, games: 6, play: '2–1', draw: '1–2' },
  ],
  recent: [
    { res: 'L', score: '1–2', opp: 'Dimir Control', deck: 'Ember Rush', when: 'Dec 1', flags: 1 },
    { res: 'W', score: '2–0', opp: 'Mono-Green Stompy', deck: 'Ember Rush', when: 'Dec 1', flags: 0 },
    { res: 'W', score: '2–1', opp: 'Azorius Fliers', deck: 'Ember Rush', when: 'Nov 30', flags: 2 },
  ],
}
window.FAN = 'Demo data. Arena Coach is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards. Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.'
window.pips = (cs) => cs.map((c) => `<span class="pip pip--${c}" title="${c}"></span>`).join('')
window.toggleTheme = () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light' }
