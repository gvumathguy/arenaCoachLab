import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { useMediaQuery } from './useMediaQuery'

export type Theme = 'dark' | 'light'
/** What the player chose: a theme, or "System" (follow the device's light or dark setting). */
export type ThemeMode = Theme | 'system'
/** Also read by the static site pages (scripts/sitePages.ts), so they open in the app's theme. */
const KEY = 'acl-theme'
const OS_LIGHT = '(prefers-color-scheme: light)'

// Storage can be missing or throw (sandboxed frames such as the artifact viewer, private modes).
// The theme is a convenience, so failures fall back to dark and are otherwise ignored.
function read(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY)
    return v === 'light' || v === 'system' ? v : 'dark'
  } catch {
    return 'dark'
  }
}
function write(mode: ThemeMode) {
  try {
    localStorage.setItem(KEY, mode)
  } catch {
    /* not remembered; fine */
  }
}

// One theme for the whole app: the top bar and Settings read and change the same value.
let current: ThemeMode | null = null
const listeners = new Set<() => void>()
const get = () => (current ??= read())
const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn) }
export function setTheme(t: ThemeMode) {
  current = t
  write(t)
  listeners.forEach((fn) => fn())
}

export function useTheme() {
  const mode = useSyncExternalStore(subscribe, get)
  const osLight = useMediaQuery(OS_LIGHT)
  const theme: Theme = mode === 'system' ? (osLight ? 'light' : 'dark') : mode
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  // The top bar's switch always lands on a fixed theme: the other one from what shows now.
  const toggle = useCallback(() => setTheme(theme === 'dark' ? 'light' : 'dark'), [theme])
  return { theme, mode, toggle, set: setTheme }
}

/** For tests: forget the cached theme so the next read comes from storage. */
export function resetThemeCache() { current = null }
