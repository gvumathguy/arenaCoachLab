import { useEffect, useState, useSyncExternalStore } from 'react'
import { COMP_PLANS, compPlanLabel, safe, type CompPlan } from '../../core/admin/model'
import { fmtMountain, useAdminCtx } from './parts'

/** Complimentary plans (re-renders when they change; read once). */
export function useComp() {
  const { comp } = useAdminCtx()
  useSyncExternalStore(comp.subscribe, () => comp.version)
  useEffect(() => { void comp.ensureLoaded() }, [comp])
  return comp
}

/**
 * Plan: Free / Pro (complimentary) / Pro + Coach (complimentary), no purchase (users/{uid}.compPlan).
 * A change asks first; a granted plan says who granted it and when.
 */
export function PlanControl({ uid, who }: { uid: string; who: string }) {
  const { me, notify } = useAdminCtx()
  const comp = useComp()
  const [asking, setAsking] = useState<CompPlan | '' | null>(null)
  const [busy, setBusy] = useState(false)
  if (!uid) return null
  const cur = comp.get(uid)
  const name = safe(who, 60) || uid
  const label = (p: CompPlan | '') => COMP_PLANS.find((x) => x.id === p)!.label
  async function go(p: CompPlan | '') {
    setBusy(true)
    try {
      await comp.set(uid, p || null)
      notify(p ? `${name}: ${label(p)}` : `${name}: back to Free`)
      setAsking(null)
    } catch (e) {
      notify(`Couldn’t change the plan: ${e instanceof Error ? e.message : String(e)}`, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <span className="admin-plan">
      <label className="field admin-inline">
        <span>Plan</span>
        <select aria-label={`Plan for ${name}`} value={cur?.plan ?? ''} disabled={!comp.loaded || busy} onChange={(e) => setAsking(e.target.value as CompPlan | '')}>
          {COMP_PLANS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>
      <span className="admin-muted">No export credits: those come only with a purchase.</span>
      {cur && <span className="admin-muted">{compPlanLabel(cur.plan)} granted by {cur.by === me.uid ? 'you' : safe(cur.by, 128) || 'an admin'}{cur.at ? ` · ${fmtMountain(cur.at)}` : ''}</span>}
      {asking !== null && asking !== (cur?.plan ?? '') && (
        <span className="admin-confirm" role="group" aria-label={`Change ${name}'s plan?`}>
          <strong>{asking ? `Give ${name} ${label(asking)}?` : `Take ${name} back to Free?`}</strong>
          <span className="admin-muted">{asking ? 'No purchase: the plan’s features unlock on their next sign-in, until you set Free again. Coach allowance as the plan (Pro 10 a week, Pro + Coach 50; the higher of this and a bought plan). No export credits.' : 'The complimentary plan ends; anything they bought themselves stays.'}</span>
          <span className="admin-row">
            <button type="button" className="chip chip--sm" onClick={() => setAsking(null)}>Cancel</button>
            <button type="button" className="chip chip--sm connect__primary" disabled={busy} onClick={() => void go(asking)}>Confirm</button>
          </span>
        </span>
      )}
    </span>
  )
}
