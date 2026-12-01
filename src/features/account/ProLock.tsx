import { Link } from 'react-router'
import '../../components/chip.css'
import './account.css'

/** Where a free player meets a Pro feature: what it is, that it's Pro, and the way to the plans. */
export function ProLock({ title, children, compact }: { title: string; children?: React.ReactNode; compact?: boolean }) {
  return (
    <div className={`pro-lock ${compact ? 'pro-lock--compact' : ''}`} data-testid="pro-lock">
      <span className="pro-tag" aria-hidden="true">Pro</span>
      <div>
        <p className="pro-lock__title">{title}</p>
        {children && <p className="muted pro-lock__body">{children}</p>}
      </div>
      <Link className="chip chip--sm connect__primary" to="/app/plans">See Pro</Link>
    </div>
  )
}

/** The small "Pro" mark next to a locked tab or row. */
export const ProTag = () => <span className="pro-tag" title="Part of Pro">Pro</span>
