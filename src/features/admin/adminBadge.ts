import { useEffect, useSyncExternalStore } from 'react'
import { useServices, useUser } from '../../core/services/appServices'
import type { TicketService } from '../../core/services/ticketService'
import { Listeners } from '../../core/services/listeners'

/** Open + in-progress tickets for the Admin nav badge (live AdminAccess.openTickets): one count after the admin check; the Admin page keeps it current. */
class Badge {
  count: number | null = null
  uid: string | null = null
  private listeners = new Listeners()
  subscribe = (fn: () => void) => this.listeners.subscribe(fn)
  get = () => this.count
  set(n: number | null) {
    if (n === this.count) return
    this.count = n
    this.listeners.notify()
  }
}
const BADGES = new WeakMap<TicketService, Badge>()
const badgeFor = (t: TicketService) => { let b = BADGES.get(t); if (!b) BADGES.set(t, (b = new Badge())); return b }

/** The Admin page counted the tickets itself. */
export function setAdminBadge(tickets: TicketService, n: number) {
  badgeFor(tickets).set(n)
}

/** The badge count for an admin (null: not an admin, or not read yet). */
export function useAdminBadge(): number | null {
  const { tickets } = useServices()
  const user = useUser()
  const b = badgeFor(tickets)
  const admin = !!user?.admin
  const uid = user?.uid ?? null
  useEffect(() => {
    if (!admin) { b.uid = null; b.set(null); return }
    if (b.uid === uid && b.count != null) return
    b.uid = uid
    let live = true
    tickets.openTicketCount().then((n) => { if (live && n != null) b.set(n) }, () => {})
    return () => { live = false }
  }, [admin, uid, tickets, b])
  const n = useSyncExternalStore(b.subscribe, b.get)
  return admin ? n : null
}
