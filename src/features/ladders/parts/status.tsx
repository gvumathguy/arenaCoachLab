import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { LadderStatusContext, problem, useLadderStatus } from './ladderStatus'

/** One status line per ladder page: every part reports through it. */
export function LadderStatusProvider({ children }: { children: ReactNode }) {
  const [msg, say] = useState('')
  const run = useCallback((f: () => Promise<void>, done: string) => f().then(() => say(done), (e: unknown) => say(problem(e))), [])
  const value = useMemo(() => ({ msg, say, run }), [msg, run])
  return <LadderStatusContext.Provider value={value}>{children}</LadderStatusContext.Provider>
}

/** The page's one status line (results, refusals). */
export function StatusLine() {
  return <p role="status" className="muted" style={{ margin: 0 }}>{useLadderStatus().msg}</p>
}
