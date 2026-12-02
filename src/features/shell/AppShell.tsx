import { AnimatePresence, MotionConfig, motion } from 'motion/react'
import { useEffect, type CSSProperties, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useMediaQuery, PHONE_QUERY } from '../../hooks/useMediaQuery'
import { useTheme } from '../../hooks/useTheme'
import { Logo } from '../../components/Logo'
import { BottomBar } from './BottomBar'
import { Sidebar } from './Sidebar'
import { groupOf, sectionOf } from './nav'
import { LogDropZone } from '../sync/LogDropZone'
import { usePointerGlow } from '../../hooks/usePointerGlow'
import { BroadcastBanner } from '../admin/BroadcastBanner'
import { DraftPrompt } from '../draftPrompt/DraftPrompt'
import { PopoutProvider } from '../overlay/popout/PopoutProvider'
import { ReconnectBanner } from '../sync/ReconnectBanner'
import { MatchEndNotice } from '../sync/MatchEndNotice'
import { ShellSyncNote } from '../sync/ConnectLog'
import { HeaderSync } from '../sync/SyncButton'
import { HeaderSlot } from '../../components/HeaderSlot'
import { NewVersion } from './NewVersion'
import { MobileTag } from './MobileTag'
import { useIsMobile } from '../../hooks/useIsMobile'
import '../../components/sheet.css'
import { Link } from 'react-router'
import { useSettings, useUser } from '../../core/services/appServices'
import { useApplyUiScale, useUiScale } from '../../hooks/useUiScale'
import '../account/account.css'
import './shell.css'

/** Sync at the right of every section's header (pages with their own `actions` place theirs). */
const HEADER_SYNC = <HeaderSync />

export function AppShell({ children }: { children: ReactNode }) {
  const { theme, toggle } = useTheme()
  const phone = useMediaQuery(PHONE_QUERY)
  const section = sectionOf(useLocation().pathname)
  const group = groupOf(section)
  // A shared public profile isn't the player's own page: no Sync in its header, no sync notes.
  const own = section !== 'u'
  // Sync is in every section's header, so what it couldn't do is said on every section
  // (the dashboard places its own note; the tutorial reports in its step).
  const syncNotes = own && section !== 'dashboard' && section !== 'tutorial'
  usePointerGlow()
  const mobile = useIsMobile()
  // Settings › Appearance, applied to the whole page: Display size and Highlight clickable items.
  const { displaySize, highlightClickable } = useSettings()
  useApplyUiScale(useUiScale(displaySize))
  useEffect(() => {
    document.documentElement.toggleAttribute('data-highlight-clickable', highlightClickable)
  }, [highlightClickable])
  return (
    // reducedMotion="user": under prefers-reduced-motion, Motion drops movement and keeps opacity.
    <MotionConfig reducedMotion="user">
      {/* Owns the draft pop-up window and the shared live draft; survives route changes. */}
      <PopoutProvider>
      <div className={`shell ${phone ? 'shell--phone' : ''}`}>
        <header className="topbar">
          <div className="topbar__left">
          {/* The landing is a separate static page (index.html), so this is a plain link. */}
          <a href="./" className="brand" aria-label="Arena Coach home">
            <Logo size={26} />
            <span>Arena Coach</span>
            {/* On a phone the Mobile mark takes this place (the real app drops "Lab"). */}
            {!mobile && <span className="brand__tag">Lab</span>}
          </a>
          <MobileTag />
          </div>
          <div className="topbar__right">
            <AccountChip />
            <button type="button" className="theme-toggle" onClick={toggle} aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}>
              {/* Moon in dark, sun in light: a short crossfade with a small turn (reduced motion keeps only the fade). */}
              <AnimatePresence initial={false} mode="popLayout">
                <motion.svg
                  key={theme}
                  data-icon={theme === 'dark' ? 'moon' : 'sun'}
                  className="theme-toggle__icon"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  initial={{ opacity: 0, rotate: -60, scale: 0.8 }}
                  animate={{ opacity: 1, rotate: 0, scale: 1, transition: { duration: 0.2, ease: [0.23, 1, 0.32, 1] } }}
                  exit={{ opacity: 0, rotate: 60, scale: 0.8, transition: { duration: 0.15, ease: 'easeIn' } }}
                >
                  {theme === 'dark' ? (
                    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" fill="currentColor" />
                  ) : (
                    <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                      <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
                      <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
                    </g>
                  )}
                </motion.svg>
              </AnimatePresence>
            </button>
          </div>
        </header>
        <NewVersion />
        <BroadcastBanner />
        <ReconnectBanner />
        <DraftPrompt />
        <div className="shell__body">
          {!phone && <Sidebar />}
          <div className="shell__content">
            {syncNotes && <ShellSyncNote />}
            <main className="shell__main" data-group={group} style={{ '--section': `var(--grp-${group})` } as CSSProperties}>
              <HeaderSlot.Provider value={own ? HEADER_SYNC : null}>{children}</HeaderSlot.Provider>
            </main>
        <footer className="footer">
          <p>
            Arena Coach is unofficial Fan Content permitted under the Fan Content Policy. Not approved/endorsed by Wizards.
            Portions of the materials used are property of Wizards of the Coast. ©Wizards of the Coast LLC.
          </p>
          <p className="footer__lab">Lab build: demo data is made up; your own Arena log is read and kept only in this browser.</p>
        </footer>
          </div>
        </div>
        {phone && <BottomBar />}
        <LogDropZone />
        <MatchEndNotice />
      </div>
      </PopoutProvider>
    </MotionConfig>
  )
}

function AccountChip() {
  const user = useUser()
  return (
    <Link to="/app/account" className="account-chip">{user ? (user.anonymous ? 'Guest' : user.displayName ?? user.email) : 'Sign in'}</Link>
  )
}
