import { useState } from 'react'
import { useServices, useSettings } from '../../core/services/appServices'
import { useTheme } from '../../hooks/useTheme'
import { NotInLab } from '../shell/NotInLab'
import '../../components/chip.css'
import '../formats.css'
import './settings.css'

const PLANS = [['Ad-free', '$1.99 / month'], ['AI Coach', '$19.99 / month'], ['All access', '$149 / year'], ['Data export', '$1.99 once']]

export function SettingsPage() {
  const { theme, set } = useTheme()
  const settings = useSettings()
  const svc = useServices()
  const [outward, setOutward] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const [done, setDone] = useState(false)

  function reset() {
    svc.decks.reset()
    svc.ladders.reset()
    svc.sync.reset()
    svc.settings.reset()
    set('dark')
    setConfirm(false)
    setDone(true)
  }

  return (
    <section className="container fmt settings">
      <header className="fmt__head"><p className="eyebrow">Settings</p><h1>Settings</h1></header>

      <div className="panel-card">
        <h2 className="panel-card__h">Appearance</h2>
        <div className="seg" role="radiogroup" aria-label="Theme">
          {(['dark', 'light'] as const).map((t) => (
            <button key={t} type="button" role="radio" aria-checked={theme === t} className={theme === t ? 'is-on' : ''} onClick={() => set(t)}>{t === 'dark' ? 'Dark' : 'Light'}</button>
          ))}
        </div>
      </div>

      <div className="panel-card">
        <h2 className="panel-card__h">Arena log</h2>
        <label className="sel" style={{ maxWidth: 560 }}><span>Folder that holds Player.log</span>
          <input className="settings__input" value={settings.syncFolder} onChange={(e) => svc.settings.set({ syncFolder: e.target.value })} />
        </label>
        <p className="muted settings__hint">The Lab never reads files; this is kept only so the screen behaves like the live app.</p>
      </div>

      <div className="panel-card">
        <h2 className="panel-card__h">Plan</h2>
        <ul className="plans-list">{PLANS.map(([n, p]) => <li key={n}><span>{n}</span><span className="num muted">{p}</span></li>)}</ul>
        <button type="button" className="chip chip--sm" onClick={() => setOutward('open RevenueCat checkout to manage your plan')}>Manage plan</button>
        {outward?.startsWith('open RevenueCat') && <NotInLab action={outward} />}
      </div>

      <div className="panel-card">
        <h2 className="panel-card__h">Support and community</h2>
        <div className="settings__row">
          <button type="button" className="chip chip--sm" onClick={() => setOutward('open your email app to write to support')}>Email support</button>
          <button type="button" className="chip chip--sm" onClick={() => setOutward('open the Arena Coach Discord')}>Join the Discord</button>
          <button type="button" className="chip chip--sm" onClick={() => setOutward('copy your invite link')}>Invite a friend</button>
        </div>
        {outward && !outward.startsWith('open RevenueCat') && <NotInLab action={outward} />}
      </div>

      <div className="panel-card settings__danger">
        <h2 className="panel-card__h">Reset Lab data</h2>
        <p className="muted">Puts back the made-up decks and games and clears your notes, Syncs and settings.</p>
        {!confirm ? (
          <button type="button" className="chip chip--sm" onClick={() => { setConfirm(true); setDone(false) }}>Reset Lab data</button>
        ) : (
          <div className="settings__row">
            <button type="button" className="chip chip--sm settings__yes" onClick={reset}>Yes, reset</button>
            <button type="button" className="chip chip--sm" onClick={() => setConfirm(false)}>Keep my changes</button>
          </div>
        )}
        <p role="status" className="muted">{done ? 'Lab data reset.' : ''}</p>
      </div>
    </section>
  )
}
