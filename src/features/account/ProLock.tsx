import { Link } from 'react-router'
import { PLAN_NAMES } from '../../core/billing/products'
import '../../components/chip.css'
import './account.css'

/** Where a free player meets a paid AI tool: what it is, that it's in a plan, and the way to the plans. */
export function ProLock({ title, children, compact }: { title: string; children?: React.ReactNode; compact?: boolean }) {
  return (
    <div className={`pro-lock ${compact ? 'pro-lock--compact' : ''}`} data-testid="pro-lock">
      <span className="pro-tag" aria-hidden="true">{PLAN_NAMES.pro}</span>
      <div>
        <p className="pro-lock__title">{title}</p>
        {children && <p className="muted pro-lock__body">{children}</p>}
      </div>
      <Link className="chip chip--sm connect__primary" to="/app/plans">See {PLAN_NAMES.pro}</Link>
    </div>
  )
}
