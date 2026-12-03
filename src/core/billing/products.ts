/**
 * What Arena Coach sells. On sale: Pro, Pro + Coach, Remove ads and the data
 * export (owner's decision, 2026-12-03; tiers.ts says what's free). The live
 * app's older products (core/billing/products.dart) keep their ids and
 * entitlements and stay honored. The Lab's checkout is a fake.
 */
/**
 * `limited_overlay`: the overlay on every pick and the deck tracker in every game.
 * `pro`: the Pro plan family; it unlocks nothing outside the AI tools now (everything
 * else is free) and sets the Coach allowance (coachQuota.ts). Kept as an id for the
 * products that grant it.
 */
export type Entitlement = 'ad_free' | 'limited_overlay' | 'coach' | 'export_pack' | 'pro'

export const ENTITLEMENT_LABEL: Record<Entitlement, string> = {
  ad_free: 'Ad-free',
  limited_overlay: 'Limited Overlay',
  coach: 'AI Coach',
  export_pack: 'Export pack',
  pro: 'Pro',
}

export type BillingPeriod = 'month' | 'year' | 'once'

export interface BillingProduct {
  id: string
  name: string
  price: string
  cents: number
  period: BillingPeriod
  entitlements: Entitlement[]
  /** Export credits granted: per purchase (consumable) or per subscription year. */
  exportCredits: number
  summary: string
  includes: string[]
  /** An older plan: still honored for those who have it, no longer offered. */
  legacy?: boolean
  /** The plan family on the Plans page (monthly and yearly side by side). */
  plan?: 'pro' | 'pro_coach'
  /** A one-time purchase that is used up (a data export); other one-time purchases are kept for good. */
  consumable?: boolean
}

/** The plans' names and prices: placeholders the owner can change here (product ids stay). */
export const PLAN_NAMES = { pro: 'Pro', pro_coach: 'Pro + Coach' } as const
const PRICE = {
  pro: { month: ['$7.99', 799], year: ['$69', 6900] },
  pro_coach: { month: ['$19.99', 1999], year: ['$179', 17900] },
  remove_ads: ['$10', 1000],
} as const
const priced = (pc: readonly [string, number]) => ({ price: pc[0], cents: pc[1] })

const PRO: Entitlement[] = ['pro', 'limited_overlay', 'ad_free', 'export_pack']

export const PRODUCTS: BillingProduct[] = [
  { id: 'mtgac_pro_monthly', name: PLAN_NAMES.pro, plan: 'pro', ...priced(PRICE.pro.month), period: 'month', entitlements: PRO, exportCredits: 2, summary: 'The live overlay, the deck tracker and data exports, with no ads.', includes: ['Live draft overlay on every pick', 'Deck tracker in every game', '10 Coach questions a week', 'No ads · 2 data exports a month'] },
  { id: 'mtgac_pro_yearly', name: PLAN_NAMES.pro, plan: 'pro', ...priced(PRICE.pro.year), period: 'year', entitlements: PRO, exportCredits: 24, summary: `${PLAN_NAMES.pro} for a year: about 4 months free.`, includes: [`Everything in ${PLAN_NAMES.pro}`, '24 data exports a year'] },
  { id: 'mtgac_procoach_monthly', name: PLAN_NAMES.pro_coach, plan: 'pro_coach', ...priced(PRICE.pro_coach.month), period: 'month', entitlements: [...PRO, 'coach'], exportCredits: 2, summary: `${PLAN_NAMES.pro}, plus the AI Coach on your own games, decks and matchups.`, includes: [`Everything in ${PLAN_NAMES.pro}`, '50 Coach questions a week', 'Answers built on your decks, matchups and results'] },
  { id: 'mtgac_procoach_yearly', name: PLAN_NAMES.pro_coach, plan: 'pro_coach', ...priced(PRICE.pro_coach.year), period: 'year', entitlements: [...PRO, 'coach'], exportCredits: 24, summary: `${PLAN_NAMES.pro_coach} for a year: about 3 months free.`, includes: [`Everything in ${PLAN_NAMES.pro_coach}`, '24 data exports a year'] },
  { id: 'mtgac_remove_ads', name: 'Remove ads', ...priced(PRICE.remove_ads), period: 'once', entitlements: ['ad_free'], exportCredits: 0, summary: 'Every page without ads, for good. Pay once.', includes: ['No ads on any page', 'One payment, no subscription'] },
  // Older plans: honored for those who have them, with the entitlements they were sold with.
  { id: 'mtgac_adfree_monthly', name: 'Ad-free', price: '$1.99', cents: 199, period: 'month', legacy: true, entitlements: ['ad_free'], exportCredits: 0, summary: 'Every page without ads.', includes: ['No ads on any page', 'Cancel any time'] },
  { id: 'mtgac_coach_monthly', name: 'AI Coach', price: '$19.99', cents: 1999, period: 'month', legacy: true, entitlements: ['coach', 'pro'], exportCredits: 0, summary: 'Coaching from your own games, decks and matchups, to win more.', includes: ['20 Coach questions a week', 'Answers built on your decks, matchups and results', 'Concrete next steps to climb'] },
  { id: 'mtgac_all_yearly', name: 'All access yearly', price: '$149', cents: 14900, period: 'year', legacy: true, entitlements: ['ad_free', 'coach', 'export_pack', 'pro', 'limited_overlay'], exportCredits: 50, summary: 'Ad-free, 50 Coach questions a week and 50 data exports a year.', includes: ['50 Coach questions a week', 'No ads', '50 data exports per subscription year (resets when it renews)'] },
  { id: 'mtgac_data_export', name: 'Data export', price: '$1.99', cents: 199, period: 'once', consumable: true, entitlements: [], exportCredits: 1, summary: 'All your data in one package, ready for your own tools.', includes: ['One export of everything synced so far', 'CSV and JSON: games, decks and lists, opponents', 'Opens in Excel, Google Sheets, Python or R'] },
  { id: 'mtgac_limited_overlay_monthly', name: 'Limited Overlay', price: '$9.99', cents: 999, period: 'month', legacy: true, entitlements: ['limited_overlay', 'pro'], exportCredits: 0, summary: 'Live draft and deck-building help while you play Limited.', includes: ['Pick ratings and card stats while you draft', 'Your own Limited history alongside'] },
]

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id)
/** "per month", "per year"; a one-time purchase reads "per export" when it is used up, else "one time". */
export const periodLabel = (p: Pick<BillingProduct, 'period' | 'consumable'>) =>
  p.period === 'month' ? 'per month' : p.period === 'year' ? 'per year' : p.consumable ? 'per export' : 'one time'

/** The one-time free trial. */
export const TRIAL = { days: 3, coachQuestionsPerDay: 20, exports: 1 } as const

export { COACH_WEEKLY } from './tiers'

/** What a complimentary plan (users/{uid}.compPlan, granted by an admin) unlocks: the plan's entitlements; nothing for any other value (fail closed). */
export function compEntitlements(compPlan: unknown): Entitlement[] {
  if (compPlan !== 'pro' && compPlan !== 'pro_coach') return []
  return PRODUCTS.find((p) => p.plan === compPlan && !p.legacy)?.entitlements ?? []
}
