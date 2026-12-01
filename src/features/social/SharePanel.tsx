import { useState } from 'react'
import { copyText } from '../../core/download'
import { useServices, useShare } from '../../core/services/appServices'

/** Settings › Share my profile: a public page with your record and decks, on a link you control. */
export function SharePanel() {
  const { share } = useServices()
  const s = useShare()
  const [msg, setMsg] = useState('')
  const link = s.shareId ? `${location.origin}${location.pathname}#/app/u/${s.shareId}` : ''
  return (
    <div className="account__form">
      <label className="settings__check">
        <input type="checkbox" checked={s.enabled} onChange={(e) => (e.target.checked ? share.enable() : share.stop())} />
        <span>Share my profile <span className="muted">(anyone with the link sees it; nothing else is public)</span></span>
      </label>
      {s.enabled && (
        <>
          <label className="field"><span>Name on the page</span><input value={s.displayName} maxLength={40} onChange={(e) => share.update({ displayName: e.target.value })} /></label>
          <label className="settings__check"><input type="checkbox" checked={s.showRecord} onChange={(e) => share.update({ showRecord: e.target.checked })} /><span>Show my record</span></label>
          <label className="settings__check"><input type="checkbox" checked={s.showDecks} onChange={(e) => share.update({ showDecks: e.target.checked })} /><span>Show my decks</span></label>
          <code className="invite__link">{link}</code>
          <div className="settings__row">
            <button type="button" className="chip chip--sm" onClick={async () => setMsg((await copyText(link)) ? 'Link copied.' : 'Copy was blocked; select the link instead.')}>Copy link</button>
            <a className="chip chip--sm" href={`#/app/u/${s.shareId}`}>Open my page</a>
            <button type="button" className="chip chip--sm" onClick={() => { share.resetLink(); setMsg('New link made; the old one no longer works.') }}>New link</button>
            <span className="muted">Views: <span className="num">{share.views()}</span></span>
          </div>
          <p role="status" className="muted" style={{ margin: 0 }}>{msg}</p>
        </>
      )}
    </div>
  )
}
