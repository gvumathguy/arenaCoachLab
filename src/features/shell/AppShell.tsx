import { MotionConfig } from 'motion/react'
import type { CSSProperties, ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useMediaQuery, PHONE_QUERY } from '../../hooks/useMediaQuery'
import { useTheme } from '../../hooks/useTheme'
import { Logo } from '../../components/Logo'
import { BottomBar } from './BottomBar'
import { Sidebar } from './Sidebar'
import { groupOf, sectionOf } from './nav'
import './shell.css'

export function AppShell({ children }: { children: ReactNode }) {
  const { theme, toggle } = useTheme()
  const phone = useMediaQuery(PHONE_QUERY)
  const group = groupOf(sectionOf(useLocation().pathname))
  return (
    // reducedMotion="user": under prefers-reduced-motion, Motion drops movement and keeps opacity.
    <MotionConfig reducedMotion="user">
      <div className={`shell ${phone ? 'shell--phone' : ''}`}>
        <header className="topbar">
          {/* The landing is a separate static page (index.html), so this is a plain link. */}
          <a href="./" className="brand" aria-label="Arena Coach home">
            <Logo size={26} />
            <span>Arena Coach</span>
            <span className="brand__tag">Lab</span>
          </a>
          <div className="topbar__right">
            <button type="button" className="theme-toggle" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
              <span className={`theme-toggle__dot theme-toggle__dot--${theme}`} aria-hidden="true" />
            </button>
          </div>
        </header>
        <div className="shell__body">
          {!phone && <Sidebar />}
          <div className="shell__content">
            <main className="shell__main" data-group={group} style={{ '--section': `var(--grp-${group})` } as CSSProperties}>{children}</main>
        <footer className="footer">
          <p>
            Arena Coach is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards.
            Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
          </p>
          <p className="footer__lab">Lab build: all data is made up and stays in your browser.</p>
        </footer>
          </div>
        </div>
        {phone && <BottomBar />}
      </div>
    </MotionConfig>
  )
}
