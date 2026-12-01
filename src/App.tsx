import { useEffect, useState } from 'react'
import { HashRouter } from 'react-router'
import { createAppServices, ServicesProvider } from './core/services/appServices'
import { AutoSync, LogSyncService } from './core/services/logSyncService'
import { AppRoutes } from './routes'

export default function App() {
  const [services] = useState(() => createAppServices())
  useAutoSync(services)
  return (
    <ServicesProvider services={services}>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </ServicesProvider>
  )
}

/** Auto-sync while the page is open, when Settings has it on (as the live app does). */
function useAutoSync(services: ReturnType<typeof createAppServices>) {
  useEffect(() => {
    const { sync, settings } = services
    if (!(sync instanceof LogSyncService)) return
    const auto = new AutoSync(sync)
    const apply = () => (settings.get().autoSync ? auto.start() : auto.stop())
    apply()
    const off = settings.subscribe(apply)
    return () => {
      off()
      auto.stop()
    }
  }, [services])
}
