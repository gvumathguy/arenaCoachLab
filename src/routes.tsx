import { AnimatePresence } from 'motion/react'
import { useRef } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router'
import { PageTransition } from './components/PageTransition'
import { useServices } from './core/services/appServices'
import { AppShell } from './features/shell/AppShell'
import { CoachPage } from './features/coach/CoachPage'
import { Dashboard } from './features/dashboard/Dashboard'
import { DeckPage } from './features/decks/DeckPage'
import { Landing } from './features/landing/Landing'

/** Where each route sits in the flow; drives transition direction. */
function depthOf(pathname: string): number {
  if (pathname.startsWith('/app/coach')) return 3
  if (pathname.startsWith('/app/decks')) return 2
  if (pathname.startsWith('/app')) return 1
  return 0
}

/** Switching deck tabs stays on one "page", so it isn't a page transition. */
function pageKey(pathname: string): string {
  return ['landing', 'dashboard', 'decks', 'coach'][depthOf(pathname)]
}

function DeckRoute() {
  const { deckId = '' } = useParams()
  const { decks } = useServices()
  return decks.getDeck(deckId) ? <DeckPage deckId={deckId} /> : <Navigate to="/app" replace />
}

export function AppRoutes() {
  const location = useLocation()
  const depth = depthOf(location.pathname)
  const prev = useRef(depth)
  const dir = depth >= prev.current ? 1 : -1
  prev.current = depth

  return (
    <AppShell>
      <AnimatePresence mode="popLayout" custom={dir} initial={false}>
        <Routes location={location} key={pageKey(location.pathname)}>
          <Route path="/" element={<PageTransition><Landing /></PageTransition>} />
          <Route path="/app" element={<PageTransition><Dashboard /></PageTransition>} />
          <Route path="/app/decks/:deckId" element={<PageTransition><DeckRoute /></PageTransition>} />
          <Route path="/app/coach" element={<PageTransition><CoachPage /></PageTransition>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </AppShell>
  )
}
