import type { IconName } from './nav'

// Simple line icons drawn for the Lab (24px grid, 1.6 stroke).
const PATHS: Record<IconName, string> = {
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  dash: 'M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z',
  decks: 'M6 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6zM9 3v18M20 6v14',
  analysis: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  // A head in profile with a question inside, like the live app's Coach icon, drawn in the Lab's line style.
  coach: 'M9 21v-3H8a2 2 0 0 1-2-2v-2.5H4.3L6 10a7 7 0 1 1 10 6.3V21M11.2 8.6a1.9 1.9 0 1 1 2.7 1.7c-.6.3-.9.7-.9 1.2v.4M13 14.2h.01',
  constructed: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12L4 7.5',
  limited: 'M5 4h9l5 5v11H5zM14 4v5h5M8 13h8M8 17h5',
  brawl: 'M12 3l3 6 6 .9-4.5 4.3 1 6.3L12 17.5 6.5 20.5l1-6.3L3 9.9 9 9z',
  ladders: 'M7 3v18M17 3v18M7 7h10M7 12h10M7 17h10',
  export: 'M12 3v12M7 10l5 5 5-5M4 19h16',
  overlay: 'M3 5h18v12H3zM8 21h8M12 17v4',
  settings: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12a7 7 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.6a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.6a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z',
  tutorial: 'M4 6l8-3 8 3-8 3zM8 8v5c0 1.7 1.8 3 4 3s4-1.3 4-3V8M20 6v6',
  brain: 'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a3 3 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1',
}

/** An icon's path, for drawings built from it (the Coach page's traced contours). */
export const iconPath = (name: IconName) => PATHS[name]

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  )
}
