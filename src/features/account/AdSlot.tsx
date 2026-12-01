import { Link } from 'react-router'
import { usePlan } from '../../core/services/appServices'
import './account.css'

/**
 * Where an ad goes (live: AdMob/AdSense, sample ids in debug). Hidden for
 * Ad-free. The Lab shows a house ad instead of a real one.
 */
export function AdSlot({ place }: { place: string }) {
  const billing = usePlan()
  if (billing.has('ad_free')) return null
  return (
    <aside className="ad-slot" aria-label="Advertisement" data-place={place}>
      <span className="ad-slot__tag">Ad</span>
      <p>Ads keep Arena Coach free. <Link to="/app/plans" className="connect__link">Go Ad-free for $1.99 a month</Link></p>
    </aside>
  )
}
