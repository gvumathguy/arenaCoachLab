import { useState } from 'react'
import { Link } from 'react-router'
import { ENTITLEMENT_LABEL, PRODUCTS, TRIAL, periodLabel } from '../../core/billing/products'
import { usePlan, useSettings, useUser } from '../../core/services/appServices'
import '../../components/chip.css'
import '../formats.css'
import '../settings/settings.css'
import './account.css'

/** The paywall: every plan, the one-time trial, restore. The Lab's checkout charges nothing. */
export function PlansPage() {
  const user = useUser()
  const billing = usePlan()
  const owned = new Set(billing.state().products)
  const [msg, setMsg] = useState('')
  const tester = useSettings().labAllAccess !== false && billing.planLabel().startsWith('Lab tester')
  return (
    <section className="container fmt plans">
      <header className="fmt__head">
        <p className="eyebrow">Plans</p>
        <h1>Plans</h1>
        <p className="fmt__lede">Your plan: <strong>{billing.planLabel()}</strong>{billing.trialActive() && billing.state().trial ? ` · trial ends ${new Date(billing.state().trial!.endsAt).toLocaleDateString()}` : ''}</p>
      </header>
      {tester && <p className="not-in-lab">Lab tester mode is on: every plan is included without signing in or buying. Turn it off in Settings › Plan to test the paywalls.</p>}
      {!user && !tester ? (
        <div className="panel-card"><p>Sign in to see plans and start a free trial.</p><Link className="chip chip--sm connect__primary" to="/app/account">Sign in</Link></div>
      ) : (
        <>
          {billing.canStartTrial() && (
            <div className="panel-card plans__trial">
              <div><h2 className="panel-card__h">Try everything free for {TRIAL.days} days</h2><p className="muted">{TRIAL.coachQuestionsPerDay} Coach questions a day and {TRIAL.exports} data export. Once per account, no card needed.</p></div>
              <button type="button" className="chip connect__primary" onClick={() => { billing.startTrial(); setMsg('Trial started.') }}>Start free trial</button>
            </div>
          )}
          <ul className="plans__grid">
            {PRODUCTS.map((p) => {
              const has = owned.has(p.id)
              return (
                <li key={p.id} className="panel-card plans__card">
                  <h2 className="panel-card__h">{p.name}</h2>
                  <p className="plans__price"><span className="num">{p.price}</span> <span className="muted">{periodLabel(p.period)}</span></p>
                  <p className="muted">{p.summary}</p>
                  <ul className="plans__inc">{p.includes.map((i) => <li key={i}>{i}</li>)}</ul>
                  {p.entitlements.length > 0 && <p className="muted plans__ents">Unlocks: {p.entitlements.map((e) => ENTITLEMENT_LABEL[e]).join(', ')}</p>}
                  {has ? (
                    <div className="settings__row"><span className="plans__owned">Active</span><button type="button" className="chip chip--sm" onClick={() => { billing.cancel(p.id); setMsg(`${p.name} cancelled.`) }}>Cancel</button></div>
                  ) : (
                    <button type="button" className="chip chip--sm connect__primary" onClick={async () => { await billing.purchase(p.id); setMsg(`${p.name}: test purchase done, no charge.`) }}>{p.period === 'once' ? `Buy for ${p.price}` : `Subscribe ${p.price}`}</button>
                  )}
                </li>
              )
            })}
          </ul>
          <div className="settings__row">
            <button type="button" className="chip chip--sm" onClick={async () => setMsg(`Restored ${await billing.restore()} purchases.`)}>Restore purchases</button>
            <span className="muted">Data exports left: <span className="num">{billing.state().exportCredits}</span></span>
          </div>
        </>
      )}
      <p className="not-in-lab" role="status">{msg ? `${msg} ` : ''}The live app opens RevenueCat checkout (Stripe); the Lab grants the plan at once and charges nothing.</p>
    </section>
  )
}
