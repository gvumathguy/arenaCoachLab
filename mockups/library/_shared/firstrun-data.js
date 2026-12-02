// Same copy for every first-run mockup. Text follows src/core/firstGames.ts and logSource.ts LOG_PATHS so the mockups say what the app says.
window.FIRST = {
  title: 'Play a game to see your stats',
  connectFirst: 'Press Sync to connect Arena’s game log, then play a game. Your stats start with your first game.',
  watching: 'Connected to “MTGA”. Play a game in Arena (with Detailed Logs on) and it shows up here when the match ends.',
  phone: 'Your games appear here after you sync on the computer where you play Arena.',
  privacy: 'Read in your browser and never uploaded. Nothing about you leaves your computer.',
  detailed: 'In Arena: Options › Account › check Detailed Logs (Plugin Support), then restart Arena.',
  paths: [
    { os: 'Windows', path: '%USERPROFILE%\\AppData\\LocalLow\\Wizards Of The Coast\\MTGA', hint: 'AppData is hidden: paste the path into the folder picker’s address bar.' },
    { os: 'macOS', path: '~/Library/Logs/Wizards Of The Coast/MTGA', hint: 'Chrome can’t open folders in Library: upload Player.log instead (⌘⇧G in the upload window, then paste the path).' },
  ],
  steps: [
    { id: 'logs', t: 'Turn on Detailed Logs', d: 'Arena only writes your games to its log when this is on.' },
    { id: 'connect', t: 'Connect the MTGA folder', d: 'Once. After that, new games arrive by themselves.' },
    { id: 'play', t: 'Play a game', d: 'It shows up here when the match ends.' },
  ],
  fills: [
    { k: 'Record', v: 'after your first match' },
    { k: 'Win rate', v: 'after your first match' },
    { k: 'Rank', v: 'from Arena’s log on first sync' },
    { k: 'Decks', v: 'every deck you have in Arena' },
  ],
  moved: 'Arena Coach moved to arenacoach.io. Your games are safe in your account; connect the MTGA folder once more so new games keep arriving.',
}
window.toggleTheme = () => { const r = document.documentElement; r.dataset.theme = r.dataset.theme === 'light' ? 'dark' : 'light' }
