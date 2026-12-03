/**
 * What's free and what's paid, in one place (owner's decision, 2026-12-03).
 * Paid is the "AI tools" group only: the Coach, the Overlay (the draft overlay
 * and the deck tracker during games) and Export. Everything else is free:
 * every Analysis tab, replays of every game, the dashboard, decks, formats,
 * ladders, ranks, filters, deck pages, sync and settings. Free players get a
 * taste of each paid tool so they can see what they'd buy.
 */
export const FREE = {
  /** The overlay ranks the pack on these picks of each pack (1 = the first pick). */
  overlayPicks: [1] as readonly number[],
  /** The deck tracker follows the first game of each Limited event (game 1 of its first match). */
  trackerGames: 'first-of-event',
} as const

/** Coach questions a week by plan (UTC weeks, as the live server counts). */
export const COACH_WEEKLY = { free: 5, pro: 10, coach: 20, proCoach: 50 } as const

/** What Pro adds, said the same way on the Plans page and on every lock. */
export const PRO_FEATURES = [
  'Live draft overlay on every pick, with your suggested 40',
  'Deck tracker in every game of your Limited events',
  'Data exports: 2 a month, or 24 a year',
  `${COACH_WEEKLY.pro} Coach questions a week`,
  'No ads',
] as const

export const FREE_FEATURES = [
  'Sync and auto-sync from your Arena log',
  'Dashboard, decks, formats, ranks and ladders',
  'All of Analysis: matchups, mana and hands, cards and sideboard',
  'Replays of every game',
  'Deck pages: card ideas, swaps, versions and matchups',
  'Draft overlay on the first pick of each pack',
  'Deck tracker in the first game of each Limited event',
  `${COACH_WEEKLY.free} Coach questions a week`,
] as const
