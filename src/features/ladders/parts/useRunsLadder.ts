import type { LadderSettings } from '../../../core/models'
import { modBy } from '../../../core/ladders/rules'
import { useUser } from '../../../core/services/appServices'
import { YOU_ID } from '../../../core/services/ladderService'

/** You run this ladder: its organizer, a mod, or an admin. */
export function useRunsLadder(ladder: LadderSettings): boolean {
  const user = useUser()
  return !!user?.admin || modBy(ladder, YOU_ID)
}
