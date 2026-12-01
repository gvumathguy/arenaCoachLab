import { useState } from 'react'
import { HashRouter } from 'react-router'
import { createFakeServices, ServicesProvider } from './core/services/appServices'
import { AppRoutes } from './routes'

export default function App() {
  const [services] = useState(() => createFakeServices())
  return (
    <ServicesProvider services={services}>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </ServicesProvider>
  )
}
