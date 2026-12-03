import type { SetRatings } from '../../core/draft/ratingsAggregate'

const eventName = (e: string) => e.replace(/([a-z])([A-Z])/g, '$1 $2')
const dateOf = (r: SetRatings) => r.datasetUpdated ?? r.builtAt

/** What a ranking with no win rates rests on (said wherever such a ranking shows). */
export const estimateLine = (set?: string) => `No win rates for ${set ?? 'this set'} yet: the ranking is an estimate from each card’s rarity, text and cost.`

/**
 * Credit for the numbers, kept visible as 17Lands' usage guidelines ask:
 * where they come from, a link, and what this set has (win rates or pick order
 * only). Without win rates it says the ranking is an estimate. One source for
 * the wording: the page uses the full line; the pop-up (`compact`) prints its
 * regular and compact lines and lets CSS pick one by the window's size.
 */
export function RatingsCredit({ ratings, set, compact }: { ratings?: SetRatings; set?: string; compact?: boolean }) {
  const pickOrderOnly = !!ratings && ratings.baseline == null
  if (compact) {
    if (!ratings) return <p className="pop-credit">{estimateLine(set)}</p>
    const link = <a href={ratings.sourceUrl} target="_blank" rel="noreferrer noopener">17Lands</a>
    return (
      <p className="pop-credit">
        <span className="pop-reg">Ratings from {link} public data · {ratings.set} {eventName(ratings.event)} · {pickOrderOnly ? 'pick order only so far, so the ranking is an estimate' : `${ratings.games.toLocaleString()} games`} · {dateOf(ratings)}</span>
        <span className="pop-cmp">Ratings: {link} public data · {ratings.set} · {pickOrderOnly ? 'estimate' : dateOf(ratings)}</span>
      </p>
    )
  }
  if (!ratings) return <p className="ratings-credit muted">{estimateLine(set)}</p>
  return (
    <p className="ratings-credit">
      Card ratings from <a href={ratings.sourceUrl} target="_blank" rel="noreferrer noopener">17Lands</a> public data
      <span className="muted"> · {ratings.set} {eventName(ratings.event)} · {pickOrderOnly ? 'pick order only so far, so the ranking is an estimate' : `${ratings.games.toLocaleString()} games`} · updated {dateOf(ratings)}</span>
    </p>
  )
}
