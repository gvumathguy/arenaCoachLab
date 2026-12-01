import { useEffect, useState } from 'react'
import { HashRouter } from 'react-router'
import { createAppServices, ServicesProvider } from './core/services/appServices'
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

/** Auto-sync while the page is open, when Settings has it on (as the live app does). */
function useRunAutoSync(services: ReturnType<typeof createAppServices>) {
  useEffect(() => {
    const { autoSync: auto, settings } = services
    if (!auto) return
    const apply = () => (settings.get().autoSync ? auto.start() : auto.stop())
    apply()
    const off = settings.subscribe(apply)
    return () => {
      off()
      auto.stop()
    }
  }, [services])
}
