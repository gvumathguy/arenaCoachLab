import { CONFIG, STAYS_IN_BROWSER } from './config'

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
  watching: (folder: string) => `Connected to “${folder}”. Play a game in Arena (with Detailed Logs on) and it shows up here when the match ends.`,
  /** A folder is connected, auto-sync is off. */
  folderNoAuto: (folder: string) => `Connected to “${folder}”. Play a game in Arena (with Detailed Logs on), then press Sync.`,
  /** A folder is connected, but Arena hasn't written Player.log there yet (a Mac's Documents › MTGA Logs before Arena restarts). */
  noLog: (folder: string, mac = false) =>
    `Connected to “${folder}”, but Arena hasn’t written a game log there yet. Open Arena and play a game; it shows up here when the match ends.${mac ? ' If nothing shows up, check that the launch option’s path ends in this folder’s name, and restart Arena.' : ''}`,
  /** Uploaded files: a snapshot that won't grow. */
  uploaded: (files: string) => `Read ${files}. Play a game in Arena (with Detailed Logs on), then upload the new Player.log, or connect the MTGA folder so new games arrive by themselves.`,
  /** On a phone: Arena runs on a computer. */
  phone: CONFIG.accountSync ? 'Your games appear here after you sync on the computer where you play Arena.' : STAYS_IN_BROWSER,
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
