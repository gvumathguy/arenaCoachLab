import { useEffect, useState } from 'react'
import { HashRouter } from 'react-router'
import { createAppServices, ServicesProvider } from './core/services/appServices'
import { runAutoSync } from './core/services/autoSync'
import { AppRoutes } from './routes'

export default function App() {
  const [services] = useState(() => createAppServices())
  useRunAutoSync(services)
  return (
    <ServicesProvider services={services}>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </ServicesProvider>
  )
}

/**
 * Auto-sync while the page is open, when Settings has it on (as the live app
 * does): once on opening the site, when a match ends, and every 30 min as a backstop.
 */
function useRunAutoSync(services: ReturnType<typeof createAppServices>) {
  useEffect(() => runAutoSync(services), [services])
}
