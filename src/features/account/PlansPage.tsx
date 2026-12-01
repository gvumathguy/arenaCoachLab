import { useState } from 'react'
import { Link } from 'react-router'
import { PRODUCTS, TRIAL, periodLabel, type BillingProduct } from '../../core/billing/products'
import { FREE_FEATURES, PRO_FEATURES } from '../../core/billing/tiers'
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
  const [period, setPeriod] = useState<'month' | 'year'>('month')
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
              <div><h2 className="panel-card__h">Try everything free for {TRIAL.days} days</h2><p className="muted">Pro and the live overlay, {TRIAL.coachQuestionsPerDay} Coach questions a day and {TRIAL.exports} data export. Once per account, no card needed.</p></div>
              <button type="button" className="chip connect__primary" onClick={() => { billing.startTrial(); setMsg('Trial started.') }}>Start free trial</button>
            </div>
          )}
          <div className="seg plans__period" role="radiogroup" aria-label="Billing period">
            {(['month', 'year'] as const).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={period === p} className={period === p ? 'is-on' : ''} onClick={() => setPeriod(p)}>{p === 'month' ? 'Monthly' : 'Yearly'}</button>
            ))}
          </div>
          <ul className="plans__grid">
            <li className="panel-card plans__card">
              <h2 className="panel-card__h">Free</h2>
              <p className="plans__price"><span className="num">$0</span></p>
              <p className="muted">Your own record, complete and accurate.</p>
              <ul className="plans__inc">{FREE_FEATURES.map((i) => <li key={i}>{i}</li>)}</ul>
            </li>
            {(['pro', 'pro_coach'] as const).map((plan) => {
              const p = PRODUCTS.find((x) => x.plan === plan && x.period === period)!
              return <PlanCard key={p.id} p={p} has={owned.has(p.id)} extra={plan === 'pro' ? PRO_FEATURES : undefined} buy={async () => { await billing.purchase(p.id); setMsg(`${p.name}: test purchase done, no charge.`) }} cancel={() => { billing.cancel(p.id); setMsg(`${p.name} cancelled.`) }} />
            })}
          </ul>
          {(() => {
            const exp = PRODUCTS.find((x) => x.period === 'once')!
            return (
              <div className="panel-card plans__once">
                <div><h2 className="panel-card__h">{exp.name}</h2><p className="muted">{exp.summary} Included with Pro.</p></div>
                <button type="button" className="chip chip--sm" onClick={async () => { await billing.purchase(exp.id); setMsg('Data export: test purchase done, no charge.') }}>Buy for {exp.price}</button>
              </div>
            )
          })()}
          {PRODUCTS.some((p) => p.legacy && owned.has(p.id)) && (
            <div className="panel-card">
              <h2 className="panel-card__h">Your earlier plans</h2>
              <ul className="plans__legacy">
                {PRODUCTS.filter((p) => p.legacy && owned.has(p.id)).map((p) => (
                  <li key={p.id}><span>{p.name} · <span className="num">{p.price}</span> {periodLabel(p.period)}{p.entitlements.includes('pro') ? ' · includes Pro' : ''}</span><button type="button" className="chip chip--sm" onClick={() => { billing.cancel(p.id); setMsg(`${p.name} cancelled.`) }}>Cancel</button></li>
                ))}
              </ul>
            </div>
          )}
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

function PlanCard({ p, has, extra, buy, cancel }: { p: BillingProduct; has: boolean; extra?: readonly string[]; buy: () => void; cancel: () => void }) {
  return (
    <li className={`panel-card plans__card ${p.plan === 'pro' ? 'plans__card--main' : ''}`}>
      <h2 className="panel-card__h">{p.name}</h2>
      <p className="plans__price"><span className="num">{p.price}</span> <span className="muted">{periodLabel(p.period)}</span></p>
      <p className="muted">{p.summary}</p>
      <ul className="plans__inc">{(extra ?? p.includes).map((i) => <li key={i}>{i}</li>)}</ul>
      {has ? (
        <div className="settings__row"><span className="plans__owned">Active</span><button type="button" className="chip chip--sm" onClick={cancel}>Cancel</button></div>
      ) : (
        <button type="button" className="chip chip--sm connect__primary" onClick={buy}>Subscribe {p.price}</button>
      )}
    </li>
  )
}
