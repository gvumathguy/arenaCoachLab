import { PRODUCTION } from '../../core/build'
import { useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { Link } from 'react-router'
import { PLAN_NAMES, PRODUCTS, TRIAL, periodLabel, productById, type BillingProduct } from '../../core/billing/products'
import { FREE_FEATURES, PRO_FEATURES } from '../../core/billing/tiers'
import { usePlan, useSettings, useUser } from '../../core/services/appServices'
import { COMPLIMENTARY_NOTE } from '../../core/services/complimentary'
import '../../components/chip.css'
import '../formats.css'
import '../settings/settings.css'
import './account.css'

/** The paywall: every plan, the one-time trial, restore. The Lab's checkout charges nothing. */
export function PlansPage() {
  const user = useUser()
  const billing = usePlan()
  // A complimentary plan an admin granted: shown on its card instead of the purchase button.
  const comp = billing.compPlan?.()
  const owned = new Set(billing.state().products)
  const [msg, setMsg] = useState('')
  const [period, setPeriod] = useState<'month' | 'year'>('month')
  const labAllAccess = useSettings().labAllAccess
  const tester = !PRODUCTION && labAllAccess !== false && billing.planLabel().startsWith('Lab tester')
  // Free Users (live paywall_page.dart `_Complimentary`): nothing to buy, just that everything is unlocked.
  if (user && billing.complimentary?.()) {
    return (
      <section className="container fmt plans">
        <PageHeader title="Plans" tint="brass" sub={<>Your plan: <strong>{billing.planLabel()}</strong></>} />
        <div className="panel-card"><p>{COMPLIMENTARY_NOTE}</p></div>
      </section>
    )
  }
  return (
    <section className="container fmt plans">
      <PageHeader title="Plans" tint="brass" sub={<>Your plan: <strong>{billing.planLabel()}</strong>{billing.trialActive() && billing.state().trial ? ` · trial ends ${new Date(billing.state().trial!.endsAt).toLocaleDateString()}` : ''}</>} />
      {tester && <p className="not-in-lab">Lab tester mode is on: every plan is included without signing in or buying. Turn it off in Settings › Plan to test the paywalls.</p>}
      {!user && !tester ? (
        <div className="panel-card"><p>Sign in to see plans and start a free trial.</p><Link className="chip chip--sm connect__primary" to="/app/account">Sign in</Link></div>
      ) : (
        <>
          {billing.canStartTrial() && (
            <div className="panel-card plans__trial">
              <div><h2 className="panel-card__h">Try everything free for {TRIAL.days} days</h2><p className="muted">The live overlay and deck tracker, {TRIAL.coachQuestionsPerDay} Coach questions a day and {TRIAL.exports} data export. Once per account, no card needed.</p></div>
              <button type="button" className="chip connect__primary" onClick={() => { if (PRODUCTION) return setMsg('Plans aren\u2019t on sale yet: purchases open soon.'); billing.startTrial(); setMsg('Trial started.') }}>Start free trial</button>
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
              <p className="muted">Your whole record and every analysis, free.</p>
              <ul className="plans__inc">{FREE_FEATURES.map((i) => <li key={i}>{i}</li>)}</ul>
            </li>
            {(['pro', 'pro_coach'] as const).map((plan) => {
              const p = PRODUCTS.find((x) => x.plan === plan && x.period === period)!
              return <PlanCard key={p.id} p={p} has={owned.has(p.id)} comp={comp === 'pro_coach' || comp === plan ? comp : undefined} extra={plan === 'pro' ? PRO_FEATURES : undefined} buy={async () => { if (PRODUCTION) return setMsg('Plans aren\u2019t on sale yet: purchases open soon.'); await billing.purchase(p.id); setMsg(`${p.name}: test purchase done, no charge.`) }} cancel={() => { billing.cancel(p.id); setMsg(`${p.name} cancelled.`) }} />
            })}
          </ul>
          {(() => {
            const ads = productById('mtgac_remove_ads')!
            // Offered only while ads show: not to anyone with ad_free from a plan, an older plan, invites or this.
            if (billing.has('ad_free')) return owned.has(ads.id) ? <p className="muted plans__note">Ads are off for good: you bought {ads.name}.</p> : null
            return (
              <div className="panel-card plans__once">
                <div><h2 className="panel-card__h">{ads.name}</h2><p className="muted">{ads.summary} <span className="num">{ads.price}</span> {periodLabel(ads)}. Both plans include it.</p></div>
                <button type="button" className="chip chip--sm connect__primary" onClick={async () => { if (PRODUCTION) return setMsg('Plans aren\u2019t on sale yet: purchases open soon.'); await billing.purchase(ads.id); setMsg(`${ads.name}: test purchase done, no charge.`) }}>{ads.name} for {ads.price}</button>
              </div>
            )
          })()}
          {(() => {
            const exp = productById('mtgac_data_export')!
            return (
              <div className="panel-card plans__once">
                <div><h2 className="panel-card__h">{exp.name}</h2><p className="muted">{exp.summary} Included with {PLAN_NAMES.pro}.</p></div>
                <button type="button" className="chip chip--sm" onClick={async () => { if (PRODUCTION) return setMsg('Plans aren\u2019t on sale yet: purchases open soon.'); await billing.purchase(exp.id); setMsg('Data export: test purchase done, no charge.') }}>Buy for {exp.price}</button>
              </div>
            )
          })()}
          {PRODUCTS.some((p) => p.legacy && owned.has(p.id)) && (
            <div className="panel-card">
              <h2 className="panel-card__h">Your earlier plans</h2>
              <ul className="plans__legacy">
                {PRODUCTS.filter((p) => p.legacy && owned.has(p.id)).map((p) => (
                  <li key={p.id}><span>{p.name} · <span className="num">{p.price}</span> {periodLabel(p)}</span><button type="button" className="chip chip--sm" onClick={() => { billing.cancel(p.id); setMsg(`${p.name} cancelled.`) }}>Cancel</button></li>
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

function PlanCard({ p, has, comp, extra, buy, cancel }: { p: BillingProduct; has: boolean; comp?: 'pro' | 'pro_coach'; extra?: readonly string[]; buy: () => void; cancel: () => void }) {
  return (
    <li className={`panel-card plans__card ${p.plan === 'pro' ? 'plans__card--main' : ''}`}>
      <h2 className="panel-card__h">{p.name}</h2>
      <p className="plans__price"><span className="num">{p.price}</span> <span className="muted">{periodLabel(p)}</span></p>
      <p className="muted">{p.summary}</p>
      <ul className="plans__inc">{(extra ?? p.includes).map((i) => <li key={i}>{i}</li>)}</ul>
      {comp ? (
        <p className="plans__owned">Complimentary {comp === 'pro' ? 'Pro' : 'Pro + Coach'} (granted by an admin)</p>
      ) : has ? (
        <div className="settings__row"><span className="plans__owned">Active</span><button type="button" className="chip chip--sm" onClick={cancel}>Cancel</button></div>
      ) : (
        <button type="button" className="chip chip--sm connect__primary" onClick={buy}>Subscribe {p.price}</button>
      )}
    </li>
  )
}
