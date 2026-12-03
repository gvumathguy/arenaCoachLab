import { useState } from 'react'
import { useServices } from '../../core/services/appServices'
import type { BlockedDoc } from '../../core/services/backend/gateway'
import '../../components/chip.css'
import '../sync/sync.css'

/** Where a blocked account may write (the live app's AppConfig.supportEmail, public on the site's pages). */
export const SUPPORT_EMAIL = 'schroederssoftwaresolutions@gmail.com'
const REASON_MAX = 500

const supportLink = (uid: string) =>
  `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('My Arena Coach account was blocked')}&body=${encodeURIComponent(`Hi,\n\n(Tell us about your account.)\n\n${uid ? `Account: ${uid}\n` : ''}`)}`

/** One line of the admin's reason, as text only, at most 500 characters. */
// oxlint-disable-next-line no-control-regex -- control characters are what it removes
const clean = (s: string) => s.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, REASON_MAX)

/**
 * What a blocked account sees instead of the app (live blocked_page.dart): it
 * is signed out as soon as the block is seen, then this page stays until Back
 * to sign in. A sign-in refused because the account is disabled shows it too.
 */
export function BlockedPage({ info, signedOut = false }: { info: BlockedDoc; signedOut?: boolean }) {
  const { auth, session } = useServices()
  const [uid] = useState(() => auth.user()?.uid ?? '')
  const reason = clean(info.reason)
  return (
    <main className="signin" aria-labelledby="blocked-title">
      <div className="panel-card signin__card signin__card--blocked">
        <h1 id="blocked-title" className="signin__title">Your account has been blocked</h1>
        <p>To discuss it, email <a href={supportLink(uid)}>{SUPPORT_EMAIL}</a></p>
        {reason && <p>Reason: {reason}</p>}
        <p className="muted">You can’t sign in, write support tickets or share your profile while it is blocked.</p>
        <div className="signin__actions">
          <a className="chip connect__primary" href={supportLink(uid)}>Email support</a>
          <button type="button" className="chip" onClick={() => (signedOut ? session?.dismissSuspension() : auth.signOut())}>{signedOut ? 'Back to sign in' : 'Sign out'}</button>
        </div>
      </div>
    </main>
  )
}
