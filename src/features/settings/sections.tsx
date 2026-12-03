import { useState, type FormEvent } from 'react'
import { nowMs } from '../../core/clock'
import { useServices, useSettings } from '../../core/services/appServices'
import { cleanDiscordName } from '../../core/settings/discordName'
import { ordinal, seasonRange } from '../../core/settings/season'
import { DISPLAY_SIZES, parseDisplaySize } from '../../core/settings/uiScale'
import { versionLabel } from '../../core/settings/version'
import { useTheme, type ThemeMode } from '../../hooks/useTheme'
import { useUiScale } from '../../hooks/useUiScale'

const THEMES: readonly [ThemeMode, string][] = [['dark', 'Dark'], ['light', 'Light'], ['system', 'System']]

/** Settings › Appearance: theme (dark, light or the device's), display size, highlight clickable items. */
export function AppearanceSettings() {
  const { mode, set } = useTheme()
  const settings = useSettings()
  const { settings: store } = useServices()
  const percent = Math.round(useUiScale(settings.displaySize) * 100)
  return (
    <>
      <div className="seg" role="radiogroup" aria-label="Theme">
        {THEMES.map(([t, label]) => (
          <button key={t} type="button" role="radio" aria-checked={mode === t} className={mode === t ? 'is-on' : ''} onClick={() => set(t)}>{label}</button>
        ))}
      </div>
      <label className="sel">
        <span>Display size</span>
        <select value={settings.displaySize} onChange={(e) => store.set({ displaySize: parseDisplaySize(e.target.value) })}>
          {DISPLAY_SIZES.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
        </select>
      </label>
      <p className="muted settings__hint">{settings.displaySize === 'auto' ? `Auto: larger on big monitors. Now ${percent}%.` : `Everything at ${percent}% on this device.`}</p>
      <label className="settings__check">
        <input type="checkbox" checked={settings.highlightClickable} onChange={(e) => store.set({ highlightClickable: e.target.checked })} />
        <span>Highlight clickable items <span className="muted">(a soft outline, pulsing briefly, on cards and tiles you can open)</span></span>
      </label>
    </>
  )
}

const DAYS = Array.from({ length: 28 }, (_, i) => i + 1)
const shortDate = (d: Date) => d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })

/** Settings › Seasons: the day of the month my season starts on. */
export function SeasonSetting() {
  const { seasonDay } = useSettings()
  const { settings: store } = useServices()
  const { start, end } = seasonRange(new Date(nowMs()), seasonDay)
  const last = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 1)
  return (
    <>
      <label className="sel">
        <span>My season starts on</span>
        <select value={seasonDay} onChange={(e) => store.set({ seasonDay: Number(e.target.value) })}>
          {DAYS.map((d) => <option key={d} value={d}>the {ordinal(d)}</option>)}
        </select>
      </label>
      <p className="muted settings__hint">Arena’s ranked seasons start on the 1st of each month.</p>
      <p className="muted settings__hint" data-testid="season-now">This season: {shortDate(start)} to {shortDate(last)}.</p>
    </>
  )
}

/** Settings › Discord: my Discord name, so ladder opponents can find me. Saved to the account with the backend on, else on this device. */
export function DiscordSetting() {
  const { discordName } = useSettings()
  const { settings: store, accountSettings } = useServices()
  const where = accountSettings ? 'Saved to your account.' : 'Kept on this device for now.'
  const [text, setText] = useState(discordName)
  const [error, setError] = useState('')
  const [note, setNote] = useState('')

  function save(e: FormEvent) {
    e.preventDefault()
    const raw = text.trim()
    const name = raw ? cleanDiscordName(raw) : ''
    setNote('')
    if (name === null) {
      setError('That is not a Discord name. Use your username, like arena.player or arena_player.')
      return
    }
    setError('')
    store.set({ discordName: name })
    setText(name)
    setNote(name ? `Discord name saved ${accountSettings ? 'to your account' : 'on this device'}.` : 'Discord name removed.')
  }

  return (
    <form className="settings__discord" onSubmit={save} noValidate>
      <p className="muted" data-testid="discord-status">
        {discordName ? `Connected as ${discordName}. ${where}` : `Add your Discord name so ladder opponents can find you. ${where}`}
      </p>
      <div className="settings__row">
        <label className="sel settings__discord-field">
          <span>Discord username</span>
          <input className="settings__input" value={text} onChange={(e) => setText(e.target.value)} maxLength={37} placeholder="arena.player" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} aria-invalid={error ? true : undefined} />
        </label>
        <button type="submit" className="chip chip--sm settings__discord-save">{discordName ? 'Update' : 'Connect'}</button>
      </div>
      {error && <p role="alert" className="settings__error">{error}</p>}
      <p role="status" aria-label="Discord" className="muted settings__hint">{note}</p>
    </form>
  )
}

/** Settings › About: the running version and the site's legal pages (the Fan Content notice is in the footer under every page). */
export function AboutSection() {
  return (
    <>
      <p style={{ margin: 0 }}>Arena Coach <span className="muted" data-testid="app-version">Version {versionLabel(typeof __BUILD_ID__ === 'undefined' ? undefined : __BUILD_ID__)}</span></p>
      <div className="settings__row">
        {/* Static pages beside app.html; a new tab, so a sync or a chat here keeps going. */}
        <a className="chip chip--sm" href="privacy.html" target="_blank" rel="noopener">Privacy Policy</a>
        <a className="chip chip--sm" href="privacy-choices.html" target="_blank" rel="noopener" title="Do Not Sell or Share My Personal Information (personalized ads)">Privacy choices</a>
        <a className="chip chip--sm" href="terms.html" target="_blank" rel="noopener">Terms of Use</a>
        <a className="chip chip--sm" href="support.html" target="_blank" rel="noopener">Support</a>
      </div>
    </>
  )
}
