/**
 * What Arena Coach sells: the live app's catalogue (core/billing/products.dart),
 * same ids, prices and entitlements. The Lab's checkout is a fake.
 */
/** `pro`: full replays, every play flag, deep analysis (see tiers.ts). */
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
}

const PRO: Entitlement[] = ['pro', 'limited_overlay', 'ad_free', 'export_pack']

export const PRODUCTS: BillingProduct[] = [
  { id: 'mtgac_pro_monthly', name: 'Pro', plan: 'pro', price: '$7.99', cents: 799, period: 'month', entitlements: PRO, exportCredits: 2, summary: 'Everything that helps you win: full replays, every flag, the live overlay and deep analysis.', includes: ['Replays and play flags on every game', 'Live draft overlay on every pick', 'Matchups, mana, cards and sideboard analysis', '10 Coach questions a week', 'No ads · 2 data exports a month'] },
  { id: 'mtgac_pro_yearly', name: 'Pro', plan: 'pro', price: '$69', cents: 6900, period: 'year', entitlements: PRO, exportCredits: 24, summary: 'Pro for a year: about 4 months free.', includes: ['Everything in Pro', '24 data exports a year'] },
  { id: 'mtgac_procoach_monthly', name: 'Pro + Coach', plan: 'pro_coach', price: '$19.99', cents: 1999, period: 'month', entitlements: [...PRO, 'coach'], exportCredits: 2, summary: 'Pro, plus the AI Coach on your own games, decks and matchups.', includes: ['Everything in Pro', '50 Coach questions a week', 'Answers built on your decks, matchups and results'] },
  { id: 'mtgac_procoach_yearly', name: 'Pro + Coach', plan: 'pro_coach', price: '$179', cents: 17900, period: 'year', entitlements: [...PRO, 'coach'], exportCredits: 24, summary: 'Pro + Coach for a year: about 3 months free.', includes: ['Everything in Pro + Coach', '24 data exports a year'] },
  // Older plans: honored for those who have them; Coach, Overlay and All access include Pro.
  { id: 'mtgac_adfree_monthly', name: 'Ad-free', price: '$1.99', cents: 199, period: 'month', legacy: true, entitlements: ['ad_free'], exportCredits: 0, summary: 'Every page without ads.', includes: ['No ads on any page', 'Cancel any time'] },
  { id: 'mtgac_coach_monthly', name: 'AI Coach', price: '$19.99', cents: 1999, period: 'month', legacy: true, entitlements: ['coach', 'pro'], exportCredits: 0, summary: 'Coaching from your own games, decks and matchups, to win more.', includes: ['20 Coach questions a week', 'Answers built on your decks, matchups and results', 'Concrete next steps to climb'] },
  { id: 'mtgac_all_yearly', name: 'All access yearly', price: '$149', cents: 14900, period: 'year', legacy: true, entitlements: ['ad_free', 'coach', 'export_pack', 'pro', 'limited_overlay'], exportCredits: 50, summary: 'Ad-free, 50 Coach questions a week and 50 data exports a year.', includes: ['50 Coach questions a week', 'No ads', '50 data exports per subscription year (resets when it renews)'] },
  { id: 'mtgac_data_export', name: 'Data export', price: '$1.99', cents: 199, period: 'once', entitlements: [], exportCredits: 1, summary: 'All your data in one package, ready for your own tools.', includes: ['One export of everything synced so far', 'CSV and JSON: games, decks and lists, opponents', 'Opens in Excel, Google Sheets, Python or R'] },
  { id: 'mtgac_limited_overlay_monthly', name: 'Limited Overlay', price: '$9.99', cents: 999, period: 'month', legacy: true, entitlements: ['limited_overlay', 'pro'], exportCredits: 0, summary: 'Live draft and deck-building help while you play Limited.', includes: ['Pick ratings and card stats while you draft', 'Your own Limited history alongside'] },
]

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id)
export const periodLabel = (p: BillingPeriod) => (p === 'month' ? 'per month' : p === 'year' ? 'per year' : 'per export')

/** The one-time free trial. */
export const TRIAL = { days: 3, coachQuestionsPerDay: 20, exports: 1 } as const

export { COACH_WEEKLY } from './tiers'
