import { createContext, useContext } from 'react'
import { LadderError } from '../../../core/services/ladderService'

/** A refused action's message (the live app's words), or a generic one. */
export const problem = (e: unknown) => (e instanceof LadderError ? e.message : 'Couldn’t do that. Try again.')

export interface LadderStatus {
  msg: string
  say: (msg: string) => void
  /** Runs a ladder action: `done` on success, the refusal's message otherwise. */
  run: (f: () => Promise<void>, done: string) => Promise<void>
}

export const LadderStatusContext = createContext<LadderStatus | null>(null)

/** The ladder page's status line: every part reports through it. */
export function useLadderStatus(): LadderStatus {
  const s = useContext(LadderStatusContext)
  if (!s) throw new Error('useLadderStatus needs a LadderStatusProvider')
  return s
}

/** The status line when there is one (a part that also renders outside the provider). */
export const useOptionalLadderStatus = (): LadderStatus | null => useContext(LadderStatusContext)
