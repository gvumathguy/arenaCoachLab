import { useEffect, useState } from 'react'
import { useLocation } from 'react-router'
import { PageHeader } from '../../components/PageHeader'
import { useCloud, useDataSource, useLogFolder, useServices, useSettings } from '../../core/services/appServices'
import { DISPLAY_SIZES } from '../../core/settings/uiScale'
import { ordinal } from '../../core/settings/season'
import { ImportOldApp } from '../sync/ImportOldApp'
import { ConnectLog } from '../sync/ConnectLog'
import { SyncedFromPanel } from '../sync/SyncedFromPanel'
import { InviteSection } from '../account/InviteSection'
import { SupportChat } from './SupportChat'
import { SupportIssueLinks } from '../support/IssueParts'
import { enableDraftNotifications } from '../draftPrompt/DraftPrompt'
import { KeepTrackerSwitch } from '../overlay/GameTracker'
import { SharePanel } from '../social/SharePanel'
import '../account/account.css'
import { Link } from 'react-router'
import { usePlan } from '../../core/services/appServices'
import { useTheme } from '../../hooks/useTheme'
import { NotInLab } from '../shell/NotInLab'
import { PRODUCTION } from '../../core/build'
import { AboutSection, AppearanceSettings, DiscordSetting, SeasonSetting } from './sections'
import { COMPLIMENTARY_NOTE } from '../../core/services/complimentary'
import '../../components/chip.css'
import '../formats.css'
import './settings.css'

const MODE_LABEL = { dark: 'Dark', light: 'Light', system: 'System theme' } as const

/** The page says its state before its boxes: theme, display size, season, the log, the data shown and the plan. */
function SettingsGlance() {
  const { mode } = useTheme()
  const settings = useSettings()
  const folder = useLogFolder()
  const source = useDataSource()
  const billing = usePlan()
  const size = DISPLAY_SIZES.find((d) => d.id === settings.displaySize)?.label ?? 'Auto'
  const log = folder.state === 'ok' ? `Log: ${folder.name || 'connected'}` : folder.state ? 'Log: needs a look' : 'Log: not connected'
  const items = [MODE_LABEL[mode], `${size} size`, `Season starts the ${ordinal(settings.seasonDay)}`, log, source === 'demo' ? 'Demo data' : 'Your games', billing.planLabel()]
  return (
    <ul className="settings-glance" aria-label="Settings at a glance">
      {items.map((t) => <li key={t}>{t}</li>)}
    </ul>
  )
}

export function SettingsPage() {
  const { set } = useTheme()
  const settings = useSettings()
  const svc = useServices()
  const source = useDataSource()
  const cloud = useCloud()
  // A link to a section (`/app/settings#arena-log`) opens at that section.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' })
  }, [hash])
  const billing = usePlan()
  const [outward, setOutward] = useState<string | null>(null)
  const [notif, setNotif] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [done, setDone] = useState(false)

  function reset() {
    svc.decks.reset()
    if (svc.decks.source?.() === 'player') svc.decks.setSource?.('demo')
    svc.ladders.reset()
    svc.deckPrefs.clear()
    // The demo's made-up tickets back as they were (the player's own are support's, not Lab data).
    svc.tickets.resetDemo()
    svc.sync.reset()
    svc.settings.reset()
    set('dark')
    setConfirm(false)
    setDone(true)
  }

  return (
    <section className="container fmt settings">
      <PageHeader title="Settings">
        <SettingsGlance />
        <nav className="jump" aria-label="Settings sections">
          {[['appearance', 'Appearance'], ['arena-log', 'Arena log'], ['plan', 'Plan'], ['sharing', 'Sharing'], ['help', 'Help'], ['about', 'About'], ['reset', 'Reset data']].map(([id, label]) => <a key={id} href={`#${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>{label}</a>)}
        </nav>
      </PageHeader>

      <div className="panel-card" id="appearance">
        <h2 className="panel-card__h">Appearance</h2>
        <AppearanceSettings />
      </div>

      <div className="panel-card" id="seasons">
        <h2 className="panel-card__h">Seasons</h2>
        <SeasonSetting />
      </div>

      <div className="panel-card" id="arena-log">
        <h2 className="panel-card__h">Arena log</h2>
        <ConnectLog />
        <ImportOldApp />
        <label className="settings__check">
          <input type="checkbox" checked={settings.autoSync} onChange={(e) => svc.settings.set({ autoSync: e.target.checked })} />
          <span>Sync automatically while this page is open: when a match ends, and every 30 minutes <span className="muted">(only reads when the log changed)</span></span>
        </label>
        <label className="settings__check">
          <input type="checkbox" checked={settings.draftPrompt !== false} onChange={(e) => svc.settings.set({ draftPrompt: e.target.checked })} />
          <span>Tell me when a draft starts <span className="muted">(and offer the overlay)</span></span>
        </label>
        <div className="settings__row">
          <button type="button" className="chip chip--sm" onClick={async () => setNotif((await enableDraftNotifications()) ? 'Desktop notifications are on.' : 'Your browser didn’t allow notifications.')}>Also notify me when this tab is in the background</button>
          <span role="status" className="muted">{notif}</span>
        </div>
        <KeepTrackerSwitch />
        {svc.decks.setSource && (
          <div className="settings__row">
            <span className="muted">Showing:</span>
            <div className="seg" role="radiogroup" aria-label="Games shown">
              {(['player', 'demo'] as const).map((src) => (
                <button key={src} type="button" role="radio" aria-checked={source === src} className={source === src ? 'is-on' : ''} onClick={() => svc.decks.setSource?.(src)}>{src === 'player' ? 'My games' : 'Demo games'}</button>
              ))}
            </div>
          </div>
        )}
      </div>

      <SyncedFromPanel />

      <div className="panel-card" id="plan">
        <h2 className="panel-card__h">Plan</h2>
        <p style={{ margin: 0 }}>{billing.planLabel()}</p>
        {billing.complimentary?.() && <p className="muted" style={{ margin: 0 }}>{COMPLIMENTARY_NOTE}</p>}
        {!PRODUCTION && (
          <label className="settings__check">
            <input type="checkbox" checked={settings.labAllAccess !== false} onChange={(e) => svc.settings.set({ labAllAccess: e.target.checked })} />
            <span>Lab tester: everything included <span className="muted">(every paid feature unlocked for testing; turn off to see the free experience)</span></span>
          </label>
        )}
        <div className="settings__row">
          <Link className="chip chip--sm" to="/app/plans">See plans</Link>
          <Link className="chip chip--sm" to="/app/account">Account</Link>
        </div>
      </div>

      <div className="panel-card" id="sharing">
        <h2 className="panel-card__h">Share my profile</h2>
        <SharePanel />
      </div>

      <div className="panel-card">
        <h2 className="panel-card__h">Invite friends</h2>
        <InviteSection />
      </div>

      <div className="panel-card" id="help">
        <h2 className="panel-card__h">Support and community</h2>
        <SupportIssueLinks />
        <SupportChat />
        <DiscordSetting />
        <div className="settings__row">
          <Link className="chip chip--sm" to="/app/tutorial">Show setup tutorial</Link>
          <button type="button" className="chip chip--sm" onClick={() => setOutward('open your email app to write to support')}>Email support</button>
          <button type="button" className="chip chip--sm" onClick={() => setOutward('open the Arena Coach Discord')}>Join the Discord</button>
        </div>
        {outward && <NotInLab action={outward} />}
      </div>

      <div className="panel-card" id="about">
        <h2 className="panel-card__h">About</h2>
        <AboutSection />
      </div>

      <div className="panel-card settings__danger" id="reset">
        <h2 className="panel-card__h">Reset data</h2>
        <p className="muted">{source === 'player' && cloud.state !== 'off' ? 'Deletes every deck and game synced to your account, on every device, including what the old Arena Coach app synced. Your account stays. This can’t be undone.' : source === 'player' ? 'Deletes the decks and games synced from your Arena log (kept only in this browser) and clears Syncs and settings.' : 'Puts back the made-up decks and games and clears your notes, Syncs and settings.'}</p>
        {!confirm ? (
          <button type="button" className="chip chip--sm" onClick={() => { setConfirm(true); setDone(false) }}>{source === 'player' ? 'Delete my synced data' : 'Reset Lab data'}</button>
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
