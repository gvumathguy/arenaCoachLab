import { Link } from 'react-router'
import { productById } from '../../core/billing/products'
import { usePlan } from '../../core/services/appServices'
import './account.css'

/**
 * Where an ad goes (live: AdMob/AdSense, sample ids in debug). Hidden with
 * ad_free from any source (a plan, Remove ads, an older Ad-free, invites).
 * The Lab shows a house ad instead of a real one; the Remove ads offer only
 * to someone who can buy (paid UI is hidden from the signed out).
 */
export function AdSlot({ place }: { place: string }) {
  const billing = usePlan()
  if (billing.has('ad_free')) return null
  const ads = productById('mtgac_remove_ads')!
  return (
    <aside className="ad-slot" aria-label="Advertisement" data-place={place}>
      <span className="ad-slot__tag">Ad</span>
      <p>Ads keep Arena Coach free.{billing.offersPurchases() && <> <Link to="/app/plans" className="connect__link">{ads.name} for {ads.price}, once</Link></>}</p>
    </aside>
  )
}
