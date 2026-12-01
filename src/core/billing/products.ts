/**
 * What Arena Coach sells: the live app's catalogue (core/billing/products.dart),
 * same ids, prices and entitlements. The Lab's checkout is a fake.
 */
export type Entitlement = 'ad_free' | 'limited_overlay' | 'coach' | 'export_pack'

export const ENTITLEMENT_LABEL: Record<Entitlement, string> = {
  ad_free: 'Ad-free',
  limited_overlay: 'Limited Overlay',
  coach: 'AI Coach',
  export_pack: 'Export pack',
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
}

export const PRODUCTS: BillingProduct[] = [
  { id: 'mtgac_adfree_monthly', name: 'Ad-free', price: '$1.99', cents: 199, period: 'month', entitlements: ['ad_free'], exportCredits: 0, summary: 'Every page without ads.', includes: ['No ads on any page', 'Cancel any time'] },
  { id: 'mtgac_coach_monthly', name: 'AI Coach', price: '$19.99', cents: 1999, period: 'month', entitlements: ['coach'], exportCredits: 0, summary: 'Coaching from your own games, decks and matchups, to win more.', includes: ['20 Coach questions a week', 'Answers built on your decks, matchups and results', 'Concrete next steps to climb'] },
  { id: 'mtgac_all_yearly', name: 'All access yearly', price: '$149', cents: 14900, period: 'year', entitlements: ['ad_free', 'coach', 'export_pack'], exportCredits: 50, summary: 'Ad-free, 50 Coach questions a week and 50 data exports a year.', includes: ['50 Coach questions a week', 'No ads', '50 data exports per subscription year (resets when it renews)'] },
  { id: 'mtgac_data_export', name: 'Data export', price: '$1.99', cents: 199, period: 'once', entitlements: [], exportCredits: 1, summary: 'All your data in one package, ready for your own tools.', includes: ['One export of everything synced so far', 'CSV and JSON: games, decks and lists, opponents', 'Opens in Excel, Google Sheets, Python or R'] },
  { id: 'mtgac_limited_overlay_monthly', name: 'Limited Overlay', price: '$9.99', cents: 999, period: 'month', entitlements: ['limited_overlay'], exportCredits: 0, summary: 'Live draft and deck-building help while you play Limited.', includes: ['Pick ratings and card stats while you draft', 'Your own Limited history alongside'] },
]

export const productById = (id: string) => PRODUCTS.find((p) => p.id === id)
export const periodLabel = (p: BillingPeriod) => (p === 'month' ? 'per month' : p === 'year' ? 'per year' : 'per export')

/** The one-time free trial. */
export const TRIAL = { days: 3, coachQuestionsPerDay: 20, exports: 1 } as const

/** Coach questions a week by plan (the live app's weekly allowance). */
export const COACH_WEEKLY = { coach: 20, all: 50, free: 5 } as const
