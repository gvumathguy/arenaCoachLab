import { useCallback, useEffect, useState } from 'react'

export type Theme = 'dark' | 'light'
const KEY = 'acl-theme'

// Storage can be missing or throw (sandboxed frames such as the artifact viewer, private modes).
// The theme is a convenience, so failures fall back to dark and are otherwise ignored.
function read(): Theme {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'light' ? 'light' : 'dark'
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

export function useTheme() {
  const [theme, setTheme] = useState<Theme>(read)
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    write(theme)
  }, [theme])
  const toggle = useCallback(() => setTheme((t) => (t === 'dark' ? 'light' : 'dark')), [])
  return { theme, toggle }
}
