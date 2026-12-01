import { useCallback, useEffect, useSyncExternalStore } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'acl-theme'

// Storage can be missing or throw (sandboxed frames such as the artifact viewer, private modes).
// The theme is a convenience, so failures fall back to dark and are otherwise ignored.
function read(): Theme {
  try {
    return localStorage.getItem(KEY) === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}
function write(theme: Theme) {
  try {
    localStorage.setItem(KEY, theme)
  } catch {
    /* not remembered; fine */
  }
}

// One theme for the whole app: the top bar and Settings read and change the same value.
let current: Theme | null = null
const listeners = new Set<() => void>()
const get = () => (current ??= read())
const subscribe = (fn: () => void) => { listeners.add(fn); return () => listeners.delete(fn) }
export function setTheme(t: Theme) {
  current = t
  write(t)
  listeners.forEach((fn) => fn())
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, get)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])
  const toggle = useCallback(() => setTheme(get() === 'dark' ? 'light' : 'dark'), [])
  return { theme, toggle, set: setTheme }
}

/** For tests: forget the cached theme so the next read comes from storage. */
export function resetThemeCache() { current = null }
