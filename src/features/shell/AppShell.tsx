import { MotionConfig } from 'motion/react'
import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import { useTheme } from '../../hooks/useTheme'
import './shell.css'

export function AppShell({ children }: { children: ReactNode }) {
  const { theme, toggle } = useTheme()
  const inApp = useLocation().pathname.startsWith('/app')
  return (
    // reducedMotion="user": under prefers-reduced-motion, Motion drops movement and keeps opacity.
    <MotionConfig reducedMotion="user">
      <div className="shell">
        <header className="topbar">
          {/* The landing is a separate static page (index.html), so this is a plain link. */}
          <a href="./" className="brand" aria-label="Arena Coach home">
            <span className="brand__mark" aria-hidden="true" />
            <span>Arena Coach</span>
            <span className="brand__tag">Lab</span>
          </a>
          <div className="topbar__right">
            {inApp && <Link to="/app" className="topbar__link">Dashboard</Link>}
            <button type="button" className="theme-toggle" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
              <span className={`theme-toggle__dot theme-toggle__dot--${theme}`} aria-hidden="true" />
            </button>
          </div>
        </header>
        <main className="shell__main">{children}</main>
        <footer className="footer">
          <p>
            Arena Coach is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards.
            Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
          </p>
          <p className="footer__lab">Lab build: all data is made up and stays in your browser.</p>
        </footer>
      </div>
    </MotionConfig>
  )
}
