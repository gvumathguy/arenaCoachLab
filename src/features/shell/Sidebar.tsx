import { motion } from 'motion/react'
import type { CSSProperties } from 'react'
import { Link, useLocation } from 'react-router'
import { Icon } from './Icon'
import { NAV_GROUPS, SETTINGS_UNREAD_PATH, badged, navFor, sectionOf } from './nav'
import { useUser } from '../../core/services/appServices'
import { useSupportUnread } from '../support/useTickets'
import { useId } from 'react'

/** Desktop navigation in the real app's groups. The current-section highlight slides between items (shared layout). */
export function Sidebar() {
  const NAV = navFor(!!useUser()?.admin)
  const current = sectionOf(useLocation().pathname)
  // Support replied: a dot on Settings, which then opens at Your issues (live `_settingsBadge`).
  const unread = useSupportUnread()
  const dotId = useId()
  return (
    <nav className="sidebar" aria-label="Sections">
      {NAV_GROUPS.map((g) => (
        <div key={g.id} className="side-group" style={{ '--grp': `var(--grp-${g.id})` } as CSSProperties}>
          <h2 id={`grp-${g.id}`} className="side-group__h">{g.label}</h2>
          <ul aria-labelledby={`grp-${g.id}`}>
            {NAV.filter((n) => n.group === g.id).map((item) => {
              const on = item.id === current
              return (
                <li key={item.id}>
                  <Link to={badged(item.id, unread) ? SETTINGS_UNREAD_PATH : item.path} className={`side-link ${on ? 'is-on' : ''}`} aria-current={on ? 'page' : undefined} aria-describedby={badged(item.id, unread) ? dotId : undefined}>
                    {on && <motion.span layoutId="side-indicator" className="side-link__bg" transition={{ type: 'spring', duration: 0.35, bounce: 0.1 }} />}
                    <Icon name={item.icon} />
                    <span>{item.label}</span>
                    {badged(item.id, unread) && <span className="nav-dot side-link__dot" aria-hidden="true" />}
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      ))}
      {unread && <span id={dotId} hidden>New reply from support</span>}
    </nav>
  )
}

