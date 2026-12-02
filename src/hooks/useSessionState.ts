import { useCallback, useState } from 'react'

// Storage can be missing or throw (sandboxed frames such as the artifact viewer, private modes).
// A remembered choice is a convenience, so failures fall back to the default and are otherwise ignored.
function read<T>(key: string, fallback: T, valid?: (v: unknown) => v is T): T {
  try {
    const raw = sessionStorage.getItem(key)
    if (raw === null) return fallback
    const v: unknown = JSON.parse(raw)
    return valid ? (valid(v) ? v : fallback) : (v as T)
  } catch {
    return fallback
  }
}
function write(key: string, value: unknown) {
  try {
    sessionStorage.setItem(key, JSON.stringify(value))
  } catch {
    /* not remembered; fine */
  }
}

/**
 * useState that lasts for the browser session: leave the page and come back and the value is still there;
 * close the tab and it starts at `fallback` again. For view choices such as filters. Pass `valid` to reject
 * stored values from an older build.
 */
export function useSessionState<T>(key: string, fallback: T, valid?: (v: unknown) => v is T): [T, (next: T) => void] {
  const [value, setValue] = useState<T>(() => read(key, fallback, valid))
  const set = useCallback((next: T) => {
    setValue(next)
    write(key, next)
  }, [key])
  return [value, set]
}
