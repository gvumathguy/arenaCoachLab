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
    const { autoSync: auto, matchEndWatch: watch, settings, logs } = services
    if (!auto) return
    // Auto-sync (every 30 min, a backstop) and the match-end watch (syncs when a match ends) both follow the Settings switch; the watch needs a folder.
    const apply = () => {
      const on = settings.get().autoSync
      if (on) auto.start()
      else auto.stop()
      if (on && logs.kind() === 'folder') watch?.start()
      else watch?.stop()
    }
    apply()
    const off = settings.subscribe(apply)
    const offLogs = logs.subscribe(apply)
    return () => {
      off()
      offLogs()
      auto.stop()
      watch?.stop()
    }
  }, [services])
}
