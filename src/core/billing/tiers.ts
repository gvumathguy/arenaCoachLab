/**
 * What's free and what's Pro, in one place, so the split can be tuned on the
 * test site without touching the screens. Free is the player's own record,
 * complete and accurate; Pro is what helps them win. The Coach is the one
 * feature with a cost per use, so its volume sits behind a plan.
 */
export const FREE = {
  /** Your newest games keep a full replay; older ones keep their summary and charts. */
  recentReplays: 10,
  /** Play flags written out per game; the rest show as a count. */
  flagsShown: 1,
  /** The overlay ranks the pack on these picks of each pack (1 = the first pick). */
  overlayPicks: [1] as readonly number[],
  /** Analysis tabs open on the free plan; the others are Pro. */
  analysisTabs: ['overview', 'games'] as readonly string[],
} as const

/** Coach questions a week by plan (UTC weeks, as the live server counts). */
export const COACH_WEEKLY = { free: 5, pro: 10, coach: 20, proCoach: 50 } as const

/** What Pro adds, said the same way on the Plans page and on every lock. */
export const PRO_FEATURES = [
  'Replays of every game, not just your newest 10',
  'Every play flag, on every game',
  'Live draft overlay on every pick, with your suggested 40',
  'Matchups, mana and hands, card and sideboard analysis',
  `${COACH_WEEKLY.pro} Coach questions a week`,
  'No ads, and data exports included',
] as const

export const FREE_FEATURES = [
  'Sync and auto-sync from your Arena log',
  'Dashboard, decks, formats, ranks and rank history',
  'Every match with its summary and charts',
  `Replays of your newest ${FREE.recentReplays} games`,
  'Play flags: the count and the first one written out',
  'Draft overlay on the first pick of each pack',
  `${COACH_WEEKLY.free} Coach questions a week`,
] as const
