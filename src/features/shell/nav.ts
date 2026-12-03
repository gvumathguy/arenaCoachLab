import { PRODUCTION } from '../../core/build'

export type NavGroupId = 'games' | 'formats' | 'ai' | 'account' | 'lab'
export interface NavItem { id: string; label: string; path: string; icon: IconName; phone: 'bar' | 'more'; group: NavGroupId; adminOnly?: boolean }
export type IconName = 'more' | 'dash' | 'decks' | 'analysis' | 'coach' | 'constructed' | 'limited' | 'brawl' | 'ladders' | 'export' | 'overlay' | 'settings' | 'tutorial' | 'brain'

const ALL_GROUPS: { id: NavGroupId; label: string }[] = [
  { id: 'games', label: 'Your games' },
  { id: 'formats', label: 'Formats' },
  { id: 'ai', label: 'AI tools' },
  { id: 'account', label: 'Account' },
  { id: 'lab', label: 'Lab' },
]

/** The nav groups a build shows: the production build has no Lab group (no Brain page). */
export function navGroupsFor(production = PRODUCTION): { id: NavGroupId; label: string }[] {
  return production ? ALL_GROUPS.filter((g) => g.id !== 'lab') : ALL_GROUPS
}

/** The real app's nav groups (app/lib/features/home/nav_groups.dart), plus the Lab's own in the test build. */
export const NAV_GROUPS = navGroupsFor()

/** The real app's sections in its nav order, minus Admin, plus Analysis, Tutorial and the Lab's Brain page. */
export const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', path: '/app', icon: 'dash', phone: 'bar', group: 'games' },
  { id: 'decks', label: 'Decks', path: '/app/decks', icon: 'decks', phone: 'bar', group: 'games' },
  { id: 'ladders', label: 'Ladders', path: '/app/ladders', icon: 'ladders', phone: 'more', group: 'games' },
  { id: 'analysis', label: 'Analysis', path: '/app/analysis', icon: 'analysis', phone: 'bar', group: 'games' },
  { id: 'constructed', label: 'Constructed', path: '/app/constructed', icon: 'constructed', phone: 'more', group: 'formats' },
  { id: 'brawl', label: 'Brawl', path: '/app/brawl', icon: 'brawl', phone: 'more', group: 'formats' },
  { id: 'limited', label: 'Limited', path: '/app/limited', icon: 'limited', phone: 'more', group: 'formats' },
  { id: 'coach', label: 'Coach', path: '/app/coach', icon: 'coach', phone: 'bar', group: 'ai' },
  { id: 'overlay', label: 'Overlay', path: '/app/overlay', icon: 'overlay', phone: 'more', group: 'ai' },
  { id: 'export', label: 'Export', path: '/app/export', icon: 'export', phone: 'more', group: 'ai' },
  { id: 'settings', label: 'Settings', path: '/app/settings', icon: 'settings', phone: 'more', group: 'account' },
  { id: 'tutorial', label: 'Tutorial', path: '/app/tutorial', icon: 'tutorial', phone: 'more', group: 'account' },
  { id: 'admin', label: 'Admin', path: '/app/admin', icon: 'settings', phone: 'more', group: 'account', adminOnly: true },
  { id: 'brain', label: 'Brain', path: '/app/brain', icon: 'brain', phone: 'more', group: 'lab' },
]

/** The group a section belongs to ('games' for anything unknown). */
export function groupOf(sectionId: string): NavGroupId {
  return NAV.find((n) => n.id === sectionId)?.group ?? 'games'
}

/** Which section a path belongs to (for aria-current and the transition key). */
export function sectionOf(pathname: string): string {
  const seg = pathname.split('/')[2] ?? ''
  if (seg === '') return 'dashboard'
  if (seg === 'matches') return 'analysis'
  return seg
}

/** The sections a user sees: Admin only for admins; the Lab's own (Brain) only in the test build. */
export function navFor(admin: boolean, production = PRODUCTION): NavItem[] {
  return NAV.filter((n) => (!n.adminOnly || admin) && !(production && n.group === 'lab'))
}

/** Where Settings opens while support's reply is unread: at Your issues. */
export const SETTINGS_UNREAD_PATH = '/app/settings#your-issues'
/** Whether a nav item carries the support dot. */
export const badged = (id: string, unread: boolean) => unread && id === 'settings'
