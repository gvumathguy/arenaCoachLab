import { useState } from 'react'
import { copyText } from '../../core/download'
import { usePlan, useUser } from '../../core/services/appServices'

/** Settings › Invite friends: your link, friends who joined, Ad-free earned (a week per friend who syncs). */
export function InviteSection() {
  const user = useUser()
  const billing = usePlan()
  const [msg, setMsg] = useState('')
  if (!user || user.anonymous) return <p className="muted" style={{ margin: 0 }}>Create an account to get your invite link.</p>
  const s = billing.state()
  const link = `${location.origin}${location.pathname.replace(/app\.html.*$/, '')}?ref=${s.referralCode}`
  return (
    <div className="account__form">
      {/* The reward is Ad-free time: not offered to Free Users (live invite_section.dart). */}
      {!billing.complimentary?.() && <p style={{ margin: 0 }}>Each friend who signs up through your link and syncs their first games earns you a week of Ad-free.</p>}
      <code className="invite__link">{link}</code>
      <div className="settings__row">
        <button type="button" className="chip chip--sm" onClick={async () => setMsg((await copyText(link)) ? 'Link copied.' : 'Copy was blocked; select the link instead.')}>Copy invite link</button>
        <span className="muted">Friends joined: <span className="num">{s.friendsJoined}</span>{s.adFreeUntil && !billing.complimentary?.() ? ` · Ad-free until ${new Date(s.adFreeUntil).toLocaleDateString()}` : ''}</span>
      </div>
      <p role="status" className="muted" style={{ margin: 0 }}>{msg}</p>
    </div>
  )
}
