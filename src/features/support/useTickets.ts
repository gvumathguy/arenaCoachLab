import { useEffect, useState } from 'react'
import { useServices, useUser } from '../../core/services/appServices'
import type { Unwatch } from '../../core/services/ticketService'
import type { IssueMessage, IssueTicket } from '../../core/tickets'

interface Watched<T> {
  /** Undefined until the first answer. */
  value?: T
  error?: Error
  /** The key the value belongs to (a stale answer for another key is never shown). */
  key: string
}

/** A ticket watch while the component is mounted, again whenever `key` changes (another ticket, another account). */
function useWatch<T>(key: string, start: (on: (v: T) => void, onError: (e: Error) => void) => Unwatch): Watched<T> {
  const [state, setState] = useState<Watched<T>>({ key: '' })
  useEffect(() => {
    let live = true
    // The same answer again (a listener firing for something else) keeps the state, so nothing re-renders.
    let last: string | undefined
    const off = start((value) => {
      if (!live) return
      const json = JSON.stringify(value)
      if (json === last) return
      last = json
      setState({ value, key })
    }, (error) => {
      if (!live) return
      last = undefined
      setState({ error, key })
    })
    return () => {
      live = false
      off()
    }
    // `start` is rebuilt every render; `key` names what it watches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return state.key === key ? state : { key }
}

/** The player's tickets, newest first (live while open). */
export function useMyTickets(): Watched<IssueTicket[]> {
  const { tickets } = useServices()
  const uid = useUser()?.uid ?? ''
  return useWatch(`mine|${uid}`, (on, err) => tickets.watchMine(on, err))
}

/** One ticket (null: missing or not yours). */
export function useTicket(id: string): Watched<IssueTicket | null> {
  const { tickets } = useServices()
  const uid = useUser()?.uid ?? ''
  return useWatch(`t|${uid}|${id}`, (on, err) => tickets.watchTicket(id, on, err))
}

/** A ticket's chat, oldest first. */
export function useTicketMessages(id: string): Watched<IssueMessage[]> {
  const { tickets } = useServices()
  const uid = useUser()?.uid ?? ''
  return useWatch(`m|${uid}|${id}`, (on, err) => tickets.watchMessages(id, on, err))
}

/** Support replied to one of the player's issues (users/{uid}.supportUnread): the dot on Settings. */
export function useSupportUnread(): boolean {
  const { tickets } = useServices()
  const uid = useUser()?.uid ?? ''
  return useWatch<boolean>(`u|${uid}`, (on) => tickets.watchUnread(on)).value === true
}
