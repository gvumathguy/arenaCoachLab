/**
 * Support tickets on Firestore, in the live app's document shape (support_tickets.dart
 * `FirestoreSupportTickets`), accepted by the live rules (backend/firestore.rules). Loaded only
 * with the backend (firebaseBackend.ts imports it), so the main bundle carries no Firebase code.
 * No Cloud Function is involved, as live: nothing is emailed.
 */
import { FirebaseError } from 'firebase/app'
import type { Auth } from 'firebase/auth'
import {
  Timestamp, collection, deleteDoc, doc, getCountFromServer, getDocs, limit, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
  type DocumentData, type Firestore, type Query, type QueryDocumentSnapshot,
} from 'firebase/firestore'
import {
  ADMIN_NOTES_LIMIT, ISSUE_LIMITS, IssueFailure, LIMIT_MESSAGE, adminThreadFields, adminThreadId, checkDraft, cleanIssueText, issueDay, issueFields, newestFirst,
  sortTickets, ticketFromDoc, ticketId,
  type AdminNote, type IssueMessage, type IssueStatus, type IssueTicket,
} from '../../tickets'
import { NOTE_EMPTY, type TicketService } from '../ticketService'

const iso = (v: unknown): string | undefined => (v instanceof Timestamp ? v.toDate().toISOString() : v instanceof Date ? v.toISOString() : typeof v === 'string' ? v : undefined)
const toTicket = (d: QueryDocumentSnapshot<DocumentData>) => ticketFromDoc(d.id, d.data({ serverTimestamps: 'estimate' }), iso)
const toMessage = (d: QueryDocumentSnapshot<DocumentData>): IssueMessage => {
  const m = d.data({ serverTimestamps: 'estimate' })
  return { id: d.id, fromAdmin: m.from === 'admin', text: typeof m.text === 'string' ? m.text : '', at: iso(m.at) }
}
const toNote = (d: QueryDocumentSnapshot<DocumentData>): AdminNote => {
  const n = d.data({ serverTimestamps: 'estimate' })
  return { id: d.id, text: String(n.text ?? ''), authorUid: String(n.authorUid ?? ''), authorEmail: String(n.authorEmail ?? ''), createdAt: iso(n.createdAt) }
}
const asError = (e: unknown) => (e instanceof Error ? e : new Error(String(e)))

export function createFirestoreTickets(db: Firestore, auth: Auth, now: () => number = Date.now): TicketService {
  const col = collection(db, 'supportTickets')
  const ticketRef = (id: string) => doc(col, id)
  const messages = (id: string) => collection(ticketRef(id), 'messages')
  const notes = (id: string) => collection(db, 'adminTicketNotes', id, 'notes')
  const userRef = (uid: string) => doc(db, 'users', uid)

  const me = () => {
    const u = auth.currentUser
    if (!u) throw new IssueFailure('Sign in to your account first.')
    return { uid: u.uid, email: u.email ?? '' }
  }
  const message = (fromAdmin: boolean, text: string) => {
    const clean = cleanIssueText(text, ISSUE_LIMITS.message)
    if (!clean) throw new IssueFailure('Write a message first.')
    return { from: fromAdmin ? 'admin' : 'user', text: clean, at: serverTimestamp() }
  }
  /** A query's documents as tickets, live. */
  const watchQuery = <T>(q: Query<DocumentData>, map: (d: QueryDocumentSnapshot<DocumentData>[]) => T, on: (v: T) => void, onError?: (e: Error) => void) =>
    onSnapshot(q, (s) => on(map(s.docs)), (e) => onError?.(asError(e)))

  return {
    async submit(draft) {
      checkDraft(draft)
      const { uid } = me()
      const day = issueDay(now())
      // The slots used today (the player's own tickets; one query).
      const mine = await getDocs(query(col, where('uid', '==', uid), where('day', '==', day)))
      const used = new Set(mine.docs.map((d) => d.data().slot))
      let denied = 0
      for (let slot = 1; slot <= ISSUE_LIMITS.perDay; slot++) {
        if (used.has(slot)) continue
        const id = ticketId(uid, day, slot)
        const fields = issueFields(uid, draft, day, slot)
        try {
          await setDoc(ticketRef(id), { ...fields, createdAt: serverTimestamp() })
        } catch (e) {
          // Taken meanwhile (another device): try the next slot.
          if (e instanceof FirebaseError && e.code === 'permission-denied') {
            denied++
            continue
          }
          throw e
        }
        return ticketFromDoc(id, { ...fields, createdAt: new Date(now()).toISOString() })
      }
      if (denied > 0 && used.size + denied === ISSUE_LIMITS.perDay && used.size < ISSUE_LIMITS.perDay - 1) {
        throw new IssueFailure('Couldn’t submit the issue right now. Please email us instead.')
      }
      throw new IssueFailure(LIMIT_MESSAGE)
    },

    watchMine(on, onError) {
      const u = auth.currentUser
      if (!u) {
        on([])
        return () => {}
      }
      return watchQuery(query(col, where('uid', '==', u.uid), limit(50)), (docs) => newestFirst(docs.map(toTicket)), on, onError)
    },

    watchTicket(id, on, onError) {
      return onSnapshot(ticketRef(id), (s) => on(s.exists() ? ticketFromDoc(s.id, s.data({ serverTimestamps: 'estimate' }), iso) : null), (e) => {
        // Missing or someone else's: the rules refuse the read.
        if (e.code === 'permission-denied') on(null)
        else onError?.(asError(e))
      })
    },

    watchMessages(id, on, onError) {
      return watchQuery(query(messages(id), orderBy('at'), limit(200)), (docs) => docs.map(toMessage), on, onError)
    },

    async userReply(id, text) {
      const batch = writeBatch(db)
      batch.set(doc(messages(id)), message(false, text))
      batch.update(ticketRef(id), { lastSeenAt: serverTimestamp() })
      await batch.commit()
    },

    markSeen: (id) => updateDoc(ticketRef(id), { lastSeenAt: serverTimestamp() }),
    reopen: (id) => updateDoc(ticketRef(id), { status: 'open' }),
    clearUnread: () => setDoc(userRef(me().uid), { supportUnread: false }, { merge: true }),

    watchUnread(on) {
      const u = auth.currentUser
      if (!u) {
        on(false)
        return () => {}
      }
      let last: boolean | undefined
      return onSnapshot(userRef(u.uid), (s) => {
        const v = s.data()?.supportUnread === true
        if (v === last) return
        last = v
        on(v)
      }, () => {})
    },

    // ---- admins (the rules allow these to admins only) ----

    async adminList() {
      const [recent, active] = await Promise.all([
        getDocs(query(col, orderBy('createdAt', 'desc'), limit(100))),
        // Every open / in-progress ticket, however old.
        getDocs(query(col, where('status', 'in', ['open', 'in_progress']), limit(200))),
      ])
      const byId = new Map<string, IssueTicket>()
      for (const d of [...recent.docs, ...active.docs]) byId.set(d.id, toTicket(d))
      return sortTickets([...byId.values()])
    },

    async adminCounts() {
      const count = async (q: Query<DocumentData>) => (await getCountFromServer(q)).data().count
      const month = new Date(now()).toISOString().slice(0, 7)
      const [open, inProgress, closedMonth, closed] = await Promise.all([
        count(query(col, where('status', '==', 'open'))),
        count(query(col, where('status', '==', 'in_progress'))),
        count(query(col, where('status', '==', 'closed'), where('closedMonth', '==', month))),
        count(query(col, where('status', '==', 'closed'))),
      ])
      return { open, inProgress, closedMonth, closed }
    },

    async openTicketCount() {
      try {
        return (await getCountFromServer(query(col, where('status', 'in', ['open', 'in_progress'])))).data().count
      } catch {
        return null
      }
    },

    async userTickets(uid, max = 50) {
      const s = await getDocs(query(col, where('uid', '==', uid), limit(Math.min(max, 50))))
      return newestFirst(s.docs.map(toTicket))
    },

    async adminReply(t, text) {
      const batch = writeBatch(db)
      batch.set(doc(messages(t.id)), message(true, text))
      batch.update(ticketRef(t.id), { lastAdminReplyAt: serverTimestamp(), ...(t.status === 'open' ? { status: 'in_progress' } : {}) })
      batch.set(userRef(t.uid), { supportUnread: true }, { merge: true })
      await batch.commit()
    },

    markReplied: (t) => updateDoc(ticketRef(t.id), { lastAdminReplyAt: serverTimestamp(), ...(t.status === 'open' ? { status: 'in_progress' } : {}) }),

    async setStatus(t, status: IssueStatus) {
      const a = me()
      await updateDoc(ticketRef(t.id), status === 'closed'
        // The rules check closedBy and closedByEmail are the caller's own.
        ? { status, closedAt: serverTimestamp(), closedBy: a.uid, ...(a.email ? { closedByEmail: a.email } : {}), closedMonth: new Date(now()).toISOString().slice(0, 7) }
        : { status, closedAt: null, closedBy: null, closedByEmail: null, closedMonth: null })
    },

    async setRemoved(tickets, removed) {
      const a = me()
      const batch = writeBatch(db)
      for (const t of tickets) batch.update(ticketRef(t.id), { removed, removedBy: removed ? a.email : null, removedAt: removed ? serverTimestamp() : null })
      await batch.commit()
    },

    async deleteTickets(tickets) {
      for (const t of tickets) {
        const [m, n] = await Promise.all([getDocs(messages(t.id)), getDocs(notes(t.id))])
        // The ticket first: the rules then let any admin clear the notes.
        await deleteDoc(ticketRef(t.id))
        const batch = writeBatch(db)
        for (const d of [...m.docs, ...n.docs]) batch.delete(d.ref)
        await batch.commit()
      }
    },

    async openAdminThread(uid) {
      const s = await getDocs(query(col, where('uid', '==', uid), where('initiatedBy', '==', 'admin'), limit(20)))
      return newestFirst(s.docs.map(toTicket).filter((t) => t.status !== 'closed'))[0] ?? null
    },

    async adminStartThread(uid, text) {
      const a = me()
      const at = now()
      const ref = ticketRef(adminThreadId(uid, at))
      const fields = adminThreadFields(uid, a.uid)
      const batch = writeBatch(db)
      batch.set(ref, { ...fields, createdAt: serverTimestamp(), lastAdminReplyAt: serverTimestamp() })
      batch.set(doc(messages(ref.id)), message(true, text))
      batch.set(userRef(uid), { supportUnread: true }, { merge: true })
      await batch.commit()
      const when = new Date(at).toISOString()
      return ticketFromDoc(ref.id, { ...fields, createdAt: when, lastAdminReplyAt: when })
    },

    async adminNotes(id) {
      const s = await getDocs(query(notes(id), orderBy('createdAt', 'desc'), limit(ADMIN_NOTES_LIMIT)))
      return s.docs.map(toNote).reverse()
    },

    async addAdminNote(id, text) {
      const a = me()
      const clean = cleanIssueText(text, ISSUE_LIMITS.adminNote)
      if (!clean) throw new IssueFailure(NOTE_EMPTY)
      const ref = doc(notes(id))
      const fields = { text: clean, authorUid: a.uid, authorEmail: a.email }
      await setDoc(ref, { ...fields, createdAt: serverTimestamp() })
      return { id: ref.id, ...fields, createdAt: new Date(now()).toISOString() }
    },

    deleteAdminNote: (id, noteId) => deleteDoc(doc(notes(id), noteId)),
  }
}
