import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { Icon } from './Icon'
import { NAV, sectionOf } from './nav'

/** Phone navigation: four sections in a bar, the rest in a sheet behind More. */
export function BottomBar() {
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

  return (
    <>
      <nav className="bottombar" aria-label="Sections">
        {NAV.filter((n) => n.phone === 'bar').map((item) => (
          <Link key={item.id} to={item.path} className={`bar-link ${item.id === current ? 'is-on' : ''}`} aria-current={item.id === current ? 'page' : undefined}>
            <Icon name={item.icon} />
            <span>{item.label}</span>
          </Link>
        ))}
        <button type="button" className={`bar-link ${moreOn ? 'is-on' : ''}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          <Icon name="more" />
          <span>More</span>
        </button>
      </nav>
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="sheet-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.div
              className="sheet"
              role="dialog"
              aria-label="More sections"
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
            >
              <div className="sheet__grip" aria-hidden="true" />
              <ul className="sheet__list">
                {more.map((item) => (
                  <li key={item.id}>
                    <Link to={item.path} className={`sheet-link ${item.id === current ? 'is-on' : ''}`} aria-current={item.id === current ? 'page' : undefined}>
                      <Icon name={item.icon} />
                      <span>{item.label}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
