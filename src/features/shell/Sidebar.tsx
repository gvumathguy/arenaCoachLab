import { motion } from 'motion/react'
import { Link, useLocation } from 'react-router'
import { Icon } from './Icon'
import { NAV, sectionOf } from './nav'

/** Desktop navigation. The current-section highlight slides between items (shared layout). */
export function Sidebar() {
  const current = sectionOf(useLocation().pathname)
  return (
    <nav className="sidebar" aria-label="Sections">
      <ul>
        {NAV.map((item) => {
          const on = item.id === current
          return (
            <li key={item.id}>
              <Link to={item.path} className={`side-link ${on ? 'is-on' : ''}`} aria-current={on ? 'page' : undefined}>
                {on && <motion.span layoutId="side-indicator" className="side-link__bg" transition={{ type: 'spring', duration: 0.35, bounce: 0.1 }} />}
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
