import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Icon } from './Icon'
import type { CSSProperties } from 'react'
import { NAV_GROUPS, SETTINGS_UNREAD_PATH, badged, navFor, sectionOf } from './nav'
import { useUser } from '../../core/services/appServices'
import { useSupportUnread } from '../support/useTickets'
import { useAdminBadge } from '../admin/adminBadge'
import { useId } from 'react'

/** Phone navigation: four sections in a bar, the rest in a sheet behind More. */
export function BottomBar() {
  const NAV = navFor(!!useUser()?.admin)
  const { pathname } = useLocation()
  const current = sectionOf(pathname)
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(false), [pathname])
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])
  const more = NAV.filter((n) => n.phone === 'more')
  const moreOn = more.some((n) => n.id === current)
  // Support replied: a dot on More and on Settings inside it (live `_settingsBadge`).
  const unread = useSupportUnread()
  const tickets = useAdminBadge()
  const dotId = useId()
  const moreDot = more.some((n) => badged(n.id, unread))

  return (
    <>
      <nav className="bottombar" aria-label="Sections">
        {NAV.filter((n) => n.phone === 'bar').map((item) => (
          <Link key={item.id} to={item.path} className={`bar-link ${item.id === current ? 'is-on' : ''}`} aria-current={item.id === current ? 'page' : undefined}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        ))}
        <button type="button" className={`bar-link ${moreOn ? 'is-on' : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)} aria-describedby={moreDot ? dotId : undefined}>
          <span className="bar-link__icon"><Icon name="more" />{moreDot && <span className="nav-dot bar-link__dot" aria-hidden="true" />}</span>
          <span>More</span>
        </button>
        {unread && <span id={dotId} hidden>New reply from support</span>}
      </nav>
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="more-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div
              className="more-sheet"
              role="dialog"
              aria-label="More sections"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
            >
              <div className="more-sheet__grip" aria-hidden="true" />
              <div className="more-sheet__list">
                {NAV_GROUPS.filter((g) => more.some((n) => n.group === g.id)).map((g) => (
                  <div key={g.id} className="more-group" style={{ '--grp': `var(--grp-${g.id})` } as CSSProperties}>
                    <h2 id={`sheet-grp-${g.id}`} className="side-group__h">{g.label}</h2>
                    <ul aria-labelledby={`sheet-grp-${g.id}`}>
                      {more.filter((n) => n.group === g.id).map((item) => (
                        <li key={item.id}>
                          <Link to={badged(item.id, unread) ? SETTINGS_UNREAD_PATH : item.path} className={`more-link ${item.id === current ? 'is-on' : ''}`} aria-current={item.id === current ? 'page' : undefined} aria-describedby={badged(item.id, unread) ? dotId : undefined}>
                            <Icon name={item.icon} />
                            <span>{item.label}</span>
                            {badged(item.id, unread) && <span className="nav-dot more-link__dot" aria-hidden="true" />}
                            {item.id === 'admin' && !!tickets && <span className="nav-count" aria-label={`${tickets} open tickets`}>{tickets}</span>}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
