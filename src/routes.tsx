import { AnimatePresence } from 'motion/react'
import { Suspense, lazy, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router'
import { PageTransition } from './components/PageTransition'
import { useEffect } from 'react'
import { useDataSource, useDecks, useServices, useSettings } from './core/services/appServices'
import { visibleDecks } from './core/stats'
import { NoDecks } from './features/decks/NoDecks'
import { CoachPage } from './features/coach/CoachPage'
import { Dashboard } from './features/dashboard/Dashboard'
import { DeckPage } from './features/decks/DeckPage'
import { AnalysisPage } from './features/analysis/AnalysisPage'
import { PRODUCTION } from './core/build'
// The Brain page is the Lab's own: fetched only when opened, and absent from the production build.
const BrainPage = lazy(() => import('./features/brain/BrainPage').then((m) => ({ default: m.BrainPage })))
import { MatchPage } from './features/match/MatchPage'
import { BrawlPage } from './features/brawl/BrawlPage'
import { CommanderPage } from './features/brawl/CommanderPage'
import { ConstructedPage } from './features/constructed/ConstructedPage'
import { LimitedPage } from './features/limited/LimitedPage'
import { RunPage } from './features/limited/RunPage'
import { ExportPage } from './features/export/ExportPage'
import { LadderPage } from './features/ladders/LadderPage'
import { LaddersPage } from './features/ladders/LaddersPage'
import { PlayerPage } from './features/ladders/PlayerPage'
import { SeasonResultsPage } from './features/ladders/SeasonResultsPage'
import { OverlayPage } from './features/overlay/OverlayPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { SubmitIssuePage } from './features/support/SubmitIssuePage'
import { MyIssuesPage } from './features/support/MyIssuesPage'
import { IssueThreadPage } from './features/support/IssueThreadPage'
import { TutorialPage } from './features/tutorial/TutorialPage'
import { AccountPage } from './features/account/AccountPage'
import { PlansPage } from './features/account/PlansPage'
import { PublicProfilePage } from './features/social/PublicProfilePage'
import { AdminPage } from './features/admin/AdminPage'
import { AppShell } from './features/shell/AppShell'
import { SignInGate } from './features/account/SignInGate'
import { sectionOf } from './features/shell/nav'
import { useFlowDirection } from './hooks/useFlowDirection'

/** Where each route sits in the flow; drives transition direction. List pages 1, detail 2, deepest 3. */
export function depthOf(pathname: string): number {
  const parts = pathname.split('/').filter(Boolean) // ['app', section, id?, sub?, subId?]
  if (parts[0] !== 'app') return 0
  const section = parts[1]
  if (!section) return 1
  if (section === 'coach') return 3
  if (section === 'matches') return 3
  if (section === 'ladders' && parts[3] === 'players') return 3
  if (section === 'ladders' && parts[3] === 'results') return 3
  if (section === 'settings' && parts[2] === 'issues' && parts[3]) return 3
  if (section === 'analysis' || section === 'constructed') return 1
  return parts[2] ? 2 : 1
}

/** One key per page: switching tabs inside a page (decks, analysis, formats) is not a page transition. */
function pageKey(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean)
  const section = sectionOf(pathname)
  if (section === 'decks' || section === 'analysis' || section === 'constructed') return section
  if (parts[1] === 'matches') return `match-${parts[2]}`
  return parts.slice(1, 5).join('/') || 'dashboard'
}

const page = (el: ReactNode) => <PageTransition>{el}</PageTransition>

function DeckRoute() {
  const { deckId = '' } = useParams()
  const { decks } = useServices()
  useDecks()
  const deck = decks.getDeck(deckId)
  // A deck deleted in Arena is gone from Decks; an old link lands on your decks.
  return deck && !deck.deletedInArena ? <DeckPage deckId={deckId} /> : <Navigate to="/app/decks" replace />
}
/** /app/decks: the first deck, or a way to get some. */
function DecksIndex() {
  const { decks } = useServices()
  useDecks()
  const first = visibleDecks(decks.listDecks()).find((d) => d.format !== 'Brawl')
  return first ? <Navigate to={`/app/decks/${first.id}`} replace /> : <NoDecks />
}
function MatchRoute() {
  const { matchId = '' } = useParams()
  return useServices().decks.getMatch(matchId).length ? <MatchPage /> : <Navigate to="/app/analysis" replace />
}
function RunRoute() {
  const { runId = '' } = useParams()
  return useServices().decks.getRun(runId) ? <RunPage /> : <Navigate to="/app/limited" replace />
}
function CommanderRoute() {
  const { commanderId = '' } = useParams()
  return useServices().decks.getCommander(commanderId) ? <CommanderPage /> : <Navigate to="/app/brawl" replace />
}
function LadderRoute() {
  const { ladderId = '' } = useParams()
  return useServices().ladders.get(ladderId) ? <LadderPage /> : <Navigate to="/app/ladders" replace />
}
function ResultsRoute() {
  const { ladderId = '' } = useParams()
  return useServices().ladders.get(ladderId) ? <SeasonResultsPage /> : <Navigate to="/app/ladders" replace />
}
function PlayerRoute() {
  const { ladderId = '', playerId = '' } = useParams()
  const { ladders } = useServices()
  if (!ladders.get(ladderId)) return <Navigate to="/app/ladders" replace />
  return ladders.player(ladderId, playerId) ? <PlayerPage /> : <Navigate to={`/app/ladders/${ladderId}`} replace />
}

/** The app's pages; with the backend on, behind the sign-in (features/account/SignInGate). */
export function AppRoutes() {
  return (
    <SignInGate>
      <AppPages />
    </SignInGate>
  )
}

function AppPages() {
  const location = useLocation()
  const dir = useFlowDirection(depthOf(location.pathname))
  // First visit in this browser: the setup tutorial opens by itself, once (it marks itself shown).
  // Only over the dashboard: a link to a match, a deck, a ladder or a shared profile opens what it names.
  // Never for a player whose games are already in (they set up before the tutorial existed): the flag is just cleared.
  const { settings, decks } = useServices()
  const unseen = useSettings().showTutorial
  const returning = useDataSource() === 'player' && decks.allMatches().length > 0
  useEffect(() => {
    if (unseen && returning) settings.set({ showTutorial: false })
  }, [unseen, returning, settings])
  if (unseen && !returning && location.pathname === '/app') {
    return <AppShell><Navigate to="/app/tutorial" replace state={{ from: `${location.pathname}${location.search}` }} /></AppShell>
  }

  return (
    <AppShell>
      <AnimatePresence mode="popLayout" custom={dir} initial={false}>
        <Routes location={location} key={pageKey(location.pathname)}>
          <Route path="/" element={<Navigate to="/app" replace />} />
          <Route path="/app" element={page(<Dashboard />)} />
          <Route path="/app/decks" element={page(<DecksIndex />)} />
          <Route path="/app/decks/:deckId/:tab?" element={page(<DeckRoute />)} />
          <Route path="/app/matches/:matchId" element={page(<MatchRoute />)} />
          <Route path="/app/analysis/:tab?" element={page(<AnalysisPage />)} />
          <Route path="/app/coach" element={page(<CoachPage />)} />
          <Route path="/app/constructed/:format?" element={page(<ConstructedPage />)} />
          <Route path="/app/limited" element={page(<LimitedPage />)} />
          <Route path="/app/limited/:runId" element={page(<RunRoute />)} />
          <Route path="/app/brawl" element={page(<BrawlPage />)} />
          <Route path="/app/brawl/:commanderId" element={page(<CommanderRoute />)} />
          <Route path="/app/ladders" element={page(<LaddersPage />)} />
          <Route path="/app/ladders/:ladderId" element={page(<LadderRoute />)} />
          <Route path="/app/ladders/:ladderId/players/:playerId" element={page(<PlayerRoute />)} />
          <Route path="/app/ladders/:ladderId/results" element={page(<ResultsRoute />)} />
          <Route path="/app/export" element={page(<ExportPage />)} />
          <Route path="/app/overlay" element={page(<OverlayPage />)} />
          <Route path="/app/settings" element={page(<SettingsPage />)} />
          <Route path="/app/settings/issues" element={page(<MyIssuesPage />)} />
          <Route path="/app/settings/issues/new" element={page(<SubmitIssuePage />)} />
          <Route path="/app/settings/issues/:ticketId" element={page(<IssueThreadPage />)} />
          <Route path="/app/tutorial" element={page(<TutorialPage />)} />
          {!PRODUCTION && <Route path="/app/brain" element={page(<Suspense fallback={null}><BrainPage /></Suspense>)} />}
          <Route path="/app/account" element={page(<AccountPage />)} />
          <Route path="/app/plans" element={page(<PlansPage />)} />
          <Route path="/app/u/:shareId" element={page(<PublicProfilePage />)} />
          <Route path="/app/admin" element={page(<AdminPage />)} />
          <Route path="*" element={<Navigate to="/app" replace />} />
        </Routes>
      </AnimatePresence>
    </AppShell>
  )
}
