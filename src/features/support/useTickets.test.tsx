import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { expect, it } from 'vitest'
import { createFakeServices, ServicesProvider } from '../../core/services/appServices'
import type { TicketService } from '../../core/services/ticketService'
import { useSupportUnread } from './useTickets'

it('a watch that repeats the same value does not re-render (the unread dot on every page stays cheap)', () => {
  const services = createFakeServices()
  let push: (v: boolean) => void = () => {}
  services.tickets = { ...services.tickets, watchUnread: (on: (v: boolean) => void) => { push = on; on(true); return () => {} } } as TicketService
  let renders = 0
  const wrapper = ({ children }: { children: ReactNode }) => <ServicesProvider services={services}>{children}</ServicesProvider>
  const { result } = renderHook(() => { renders++; return useSupportUnread() }, { wrapper })
  expect(result.current).toBe(true)
  const before = renders
  act(() => { push(true); push(true) })
  expect(renders).toBe(before)
  act(() => push(false))
  expect(result.current).toBe(false)
})
