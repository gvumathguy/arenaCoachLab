export interface NavItem { id: string; label: string; path: string; icon: IconName; phone: 'bar' | 'more' }
export type IconName = 'more' | 'dash' | 'decks' | 'analysis' | 'coach' | 'constructed' | 'limited' | 'brawl' | 'ladders' | 'export' | 'overlay' | 'settings' | 'tutorial' | 'brain'

/** The real app's sections (app/lib/features/home/sections*.dart), minus Admin, plus the Lab's Brain page. */
export const NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', path: '/app', icon: 'dash', phone: 'bar' },
  { id: 'decks', label: 'Decks', path: '/app/decks/ember-rush', icon: 'decks', phone: 'bar' },
  { id: 'analysis', label: 'Analysis', path: '/app/analysis', icon: 'analysis', phone: 'bar' },
  { id: 'coach', label: 'Coach', path: '/app/coach', icon: 'coach', phone: 'bar' },
  { id: 'constructed', label: 'Constructed', path: '/app/constructed', icon: 'constructed', phone: 'more' },
  { id: 'limited', label: 'Limited', path: '/app/limited', icon: 'limited', phone: 'more' },
  { id: 'brawl', label: 'Brawl', path: '/app/brawl', icon: 'brawl', phone: 'more' },
  { id: 'ladders', label: 'Ladders', path: '/app/ladders', icon: 'ladders', phone: 'more' },
  { id: 'export', label: 'Export', path: '/app/export', icon: 'export', phone: 'more' },
  { id: 'overlay', label: 'Overlay', path: '/app/overlay', icon: 'overlay', phone: 'more' },
  { id: 'settings', label: 'Settings', path: '/app/settings', icon: 'settings', phone: 'more' },
  { id: 'tutorial', label: 'Tutorial', path: '/app/tutorial', icon: 'tutorial', phone: 'more' },
  { id: 'brain', label: 'Brain', path: '/app/brain', icon: 'brain', phone: 'more' },
]

/** Which section a path belongs to (for aria-current and the transition key). */
export function sectionOf(pathname: string): string {
  const seg = pathname.split('/')[2] ?? ''
  if (seg === '') return 'dashboard'
  if (seg === 'matches') return 'analysis'
  return seg
}
