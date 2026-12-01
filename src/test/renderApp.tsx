import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { AppRoutes } from '../routes'
import { createFakeServices, ServicesProvider, type AppServices } from '../core/services/appServices'

/** Renders the whole app at `path` on fast fake services (no delays). */
export function renderApp(path = '/', services: AppServices = createFakeServices({ stepMs: 0, delayMs: 0 })) {
  const utils = render(
    <ServicesProvider services={services}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </ServicesProvider>,
  )
  return { ...utils, services }
}
