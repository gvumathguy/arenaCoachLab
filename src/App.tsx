import { useState } from 'react'
import { BrowserRouter } from 'react-router'
import { createFakeServices, ServicesProvider } from './core/services/appServices'
import { AppRoutes } from './routes'

export default function App() {
  const [services] = useState(() => createFakeServices())
  return (
    <ServicesProvider services={services}>
      <BrowserRouter basename={import.meta.env.BASE_URL}>
        <AppRoutes />
      </BrowserRouter>
    </ServicesProvider>
  )
}
