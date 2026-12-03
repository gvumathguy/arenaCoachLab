import { useEffect, useId, useState } from 'react'
import { useLadders } from '../../core/services/appServices'
import { SAMPLE_RATES, validAlertEmail, validWebhook, type ErrorAlertTargets, type ErrorMonitoring } from '../../core/admin/model'
import { ladderOver, newLadderPreview, resultsPreview, type DiscordPreview } from '../../core/admin/ladderPost'
import { Card, Chip, useAdminCtx } from './parts'

const WEBHOOK_HINT = 'https://discord.com/api/webhooks/…'

/** A labelled input with its hint (or error) under it, read with the field. */
function HintField({ label, value, onChange, ok, hint, bad, type = 'url', placeholder }: { label: string; value: string; onChange: (v: string) => void; ok: boolean; hint: string; bad: string; type?: string; placeholder?: string }) {
  const id = useId()
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} type={type} value={value} placeholder={placeholder} aria-invalid={!ok} aria-describedby={`${id}-hint`} onChange={(e) => onChange(e.target.value)} />
      <small id={`${id}-hint`} className={ok ? 'admin-muted' : 'admin-error'}>{ok ? hint : bad}</small>
    </div>
  )
}
const BAD_WEBHOOK = 'Paste a Discord webhook URL (https://discord.com/api/webhooks/…)'

/** Admin › Error monitoring (live ErrorMonitoringCard). The Lab stores the settings; it never posts to Discord or sends email (live's errorAlert function does, on its own server). */
export function ErrorMonitoringCard() {
  const { admin, notify, me } = useAdminCtx()
  const [s, setS] = useState<ErrorMonitoring | null>(null)
  const [t, setT] = useState<ErrorAlertTargets>({ discordWebhook: '', email: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    let live = true
    admin.errorMonitoring().then((r) => { if (!live) return; setS(r.settings); setT({ discordWebhook: r.targets.discordWebhook, email: r.targets.email || me.email }) }, (e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)) })
    return () => { live = false }
  }, [admin, me.email])
  const valid = validWebhook(t.discordWebhook) && validAlertEmail(t.email)
  async function save() {
    if (!s) return
    setBusy(true)
    try {
      await admin.saveErrorMonitoring(s, t)
      notify('Error monitoring saved')
    } catch (e) {
      notify(`Couldn’t save: ${e instanceof Error ? e.message : String(e)}`, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card id="admin-errors" title="Error monitoring" sub="Crash reports from players’ browsers, and alerts when a new kind of crash appears">
      {!s ? <p className={error ? 'admin-error' : 'admin-muted'}>{error ? `Couldn’t load the settings: ${error}` : 'Loading…'}</p> : (
        <div className="admin-form">
          <label className="settings__check"><input type="checkbox" checked={s.enabled} onChange={(e) => setS({ ...s, enabled: e.target.checked })} /><span><strong>Capture crash reports</strong><br /><span className="admin-muted">{s.enabled ? 'On: crashes show under Health and crashes below' : 'Off: no new crash reports are sent (the ones already in stay)'}</span></span></label>
          <p>Sessions reported: {s.sampleRate}%</p>
          <div className="admin-chips" role="group" aria-label="Sessions reported">
            {SAMPLE_RATES.map((r) => <Chip key={r} on={s.sampleRate === r} disabled={!s.enabled} onClick={() => setS({ ...s, sampleRate: r })}>{r}%</Chip>)}
          </div>
          <p className="admin-muted">Lower it if a busy day sends too many reports. Each player still sends at most 5 a visit, each crash once.</p>
          <h3 className="admin-sub">Alerts for a new kind of crash</h3>
          <label className="settings__check"><input type="checkbox" checked={s.alertDiscord} onChange={(e) => setS({ ...s, alertDiscord: e.target.checked })} /><span>Post to Discord</span></label>
          {s.alertDiscord && (
            <HintField label="Discord webhook URL" value={t.discordWebhook} placeholder={WEBHOOK_HINT} ok={validWebhook(t.discordWebhook)} onChange={(v) => setT({ ...t, discordWebhook: v })} hint="Discord: channel settings › Integrations › Webhooks › Copy URL. Admins only see it." bad={BAD_WEBHOOK} />
          )}
          <label className="settings__check"><input type="checkbox" checked={s.alertEmail} onChange={(e) => setS({ ...s, alertEmail: e.target.checked })} /><span>Email</span></label>
          {s.alertEmail && (
            <HintField label="Send alerts to" type="email" value={t.email} ok={validAlertEmail(t.email)} onChange={(v) => setT({ ...t, email: v })} hint="Where alert emails go." bad="Enter an email address" />
          )}
          <p className="admin-muted">Each new kind of crash alerts once, at most 20 a day, with the message, section and build (never who it happened to). Alerts start after the next server update. The Lab only saves these settings: it never posts or emails itself.</p>
          <div className="admin-row admin-row--end"><button type="button" className="chip chip--sm connect__primary" disabled={busy || !valid} onClick={() => void save()}>Save</button></div>
        </div>
      )}
    </Card>
  )
}

function Preview({ p }: { p: DiscordPreview }) {
  return (
    <div className="admin-discord" aria-label="Discord post preview">
      <p>{p.content}</p>
      <div className="admin-discord__embed"><strong>{p.title}</strong>{p.lines.map((l) => <span key={l}>{l}</span>)}</div>
    </div>
  )
}

/** Admin › Ladders on Discord (live LadderResultsCard): the webhooks, saved; a preview of each post. Posting waits for the owner's go-ahead. */
export function LaddersDiscordCard() {
  const { admin, notify, now } = useAdminCtx()
  const ladders = useLadders()
  const [h, setH] = useState<{ results: string; created: string } | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<{ id: string; kind: 'results' | 'created' } | null>(null)
  useEffect(() => {
    let live = true
    admin.ladderWebhooks().then((x) => { if (live) setH(x) }, (e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)) })
    return () => { live = false }
  }, [admin])
  async function save() {
    if (!h) return
    setBusy(true)
    try {
      await admin.saveLadderWebhooks(h)
      notify('Ladder webhooks saved')
    } catch (e) {
      notify(`Couldn’t save: ${e instanceof Error ? e.message : String(e)}`, true)
    } finally {
      setBusy(false)
    }
  }
  const chosen = preview && ladders.find((l) => l.id === preview.id)
  return (
    <Card id="admin-ladders" title="Ladders on Discord" sub="New ladders post to the ladders channel; when a season ends, its final standings and a short recap post to Ladder Results">
      {!h ? <p className={error ? 'admin-error' : 'admin-muted'}>{error ? `Couldn’t load the settings: ${error}` : 'Loading…'}</p> : (
        <div className="admin-form">
          <HintField label="Ladder Results channel webhook URL" value={h.results} placeholder={WEBHOOK_HINT} ok={validWebhook(h.results)} onChange={(v) => setH({ ...h, results: v })} hint="Discord: the channel’s settings › Integrations › Webhooks › Copy URL. Empty: no posts." bad={BAD_WEBHOOK} />
          <HintField label="ladders channel webhook URL (new ladders)" value={h.created} placeholder={WEBHOOK_HINT} ok={validWebhook(h.created)} onChange={(v) => setH({ ...h, created: v })} hint="Each new ladder posts here with its details and join link. Empty: no posts." bad={BAD_WEBHOOK} />
          <div className="admin-row admin-row--end"><button type="button" className="chip chip--sm connect__primary" disabled={busy || !validWebhook(h.results) || !validWebhook(h.created)} onClick={() => void save()}>Save</button></div>
          <h3 className="admin-sub">Post a ladder now</h3>
          <p className="admin-muted">Not in the Lab yet: posting to Discord waits for the owner’s go-ahead. Preview what each ladder would post.</p>
          {ladders.length === 0 ? <p className="admin-muted">No ladders yet.</p> : (
            <ul className="admin-list" aria-label="Ladders">
              {ladders.map((l) => {
                const over = ladderOver(l, now())
                return (
                  <li key={l.id} className="admin-list__row">
                    <span className="admin-list__main"><span className="admin-list__title">{over ? `${l.name} (finished)` : l.name}</span></span>
                    <span className="admin-list__actions">
                      <button type="button" className="chip chip--sm" disabled={over} onClick={() => setPreview({ id: l.id, kind: 'created' })}>Preview ladders channel post</button>
                      <button type="button" className="chip chip--sm" disabled={!over} onClick={() => setPreview({ id: l.id, kind: 'results' })}>Preview results</button>
                    </span>
                  </li>
                )
              })}
            </ul>
          )}
          {chosen && preview && <Preview p={preview.kind === 'results' ? resultsPreview(chosen) : newLadderPreview(chosen)} />}
        </div>
      )}
    </Card>
  )
}
