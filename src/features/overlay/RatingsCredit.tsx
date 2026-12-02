import type { SetRatings } from '../../core/draft/ratingsAggregate'

const eventName = (e: string) => e.replace(/([a-z])([A-Z])/g, '$1 $2')
const dateOf = (r: SetRatings) => r.datasetUpdated ?? r.builtAt

/**
 * Credit for the numbers, kept visible as 17Lands' usage guidelines ask:
 * where they come from, a link, and what this set has (win rates or pick order
 * only). One source for the wording: the page uses the full line; the pop-up
 * (`compact`) prints its regular and compact lines and lets CSS pick one by
 * the window's size.
 */
export function RatingsCredit({ ratings, set, compact }: { ratings?: SetRatings; set?: string; compact?: boolean }) {
  if (compact) {
    if (!ratings) return <p className="pop-credit">{set ? `No card ratings for ${set} yet: ranking by colours and curve.` : 'Ranking by colours and curve.'}</p>
    const link = <a href={ratings.sourceUrl} target="_blank" rel="noreferrer noopener">17Lands</a>
    return (
      <p className="pop-credit">
        <span className="pop-reg">Ratings from {link} public data · {ratings.set} {eventName(ratings.event)} · {ratings.baseline != null ? `${ratings.games.toLocaleString()} games` : 'pick order only so far'} · {dateOf(ratings)}</span>
        <span className="pop-cmp">Ratings: {link} public data · {ratings.set} · {dateOf(ratings)}</span>
      </p>
    )
  }
  if (!ratings) return <p className="ratings-credit muted">{set ? `No card ratings for ${set} yet: ranking by colors and curve.` : 'Ranking by colors and curve.'}</p>
  return (
    <p className="ratings-credit">
      Card ratings from <a href={ratings.sourceUrl} target="_blank" rel="noreferrer noopener">17Lands</a> public data
      <span className="muted"> · {ratings.set} {eventName(ratings.event)} · {ratings.baseline != null ? `${ratings.games.toLocaleString()} games` : 'pick order only so far'} · updated {dateOf(ratings)}</span>
    </p>
  )
}
