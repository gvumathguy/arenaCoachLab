/**
 * What to tell a player before their first games arrive, in one place so the
 * tutorial, the Sync messages and the empty dashboard say the same thing
 * (live app: FirstGames in first_games.dart).
 */
export const FIRST_GAMES = {
  title: 'Play a game to see your stats',
  /** Nothing connected yet. */
  connectFirst: 'Press Sync to connect Arena’s game log, then play a game. Your stats start with your first game.',
  /** A folder is connected and auto-sync watches it. */
  watching: (folder: string) => `Connected to “${folder}”. Play a game in Arena (with Detailed Logs on) and it shows up here within about 30 seconds.`,
  /** A folder is connected, auto-sync is off. */
  folderNoAuto: (folder: string) => `Connected to “${folder}”. Play a game in Arena (with Detailed Logs on), then press Sync.`,
  /** Uploaded files: a snapshot that won't grow. */
  uploaded: (files: string) => `Read ${files}. Play a game in Arena (with Detailed Logs on), then upload the new Player.log, or connect the MTGA folder so new games arrive by themselves.`,
  /** On a phone: Arena runs on a computer. */
  phone: 'Your games appear here after you sync on the computer where you play Arena.',
  /** The log was read but holds no finished match yet. */
  noMatches: 'Connected, no games found yet. Play a game (make sure Detailed Logs is on in Arena) and it will show up here.',
} as const

/** Turning on Detailed Logs, said the same way everywhere. */
export const DETAILED_LOGS = {
  how: 'In Arena: Options › Account › check Detailed Logs (Plugin Support), then restart Arena.',
  on: 'Detailed Logs is on: Arena is recording your games turn by turn.',
  off: 'Detailed Logs is off in Arena, so new games aren’t being recorded.',
  unknown: 'Before you play: turn on Detailed Logs in Arena, or your games won’t be in the log.',
} as const
