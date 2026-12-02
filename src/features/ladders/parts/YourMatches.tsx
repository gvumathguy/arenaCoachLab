import type { Ladder } from '../../../core/models'
import { Matches } from './Matches'

/** The ladder's matches panel (kept under its first name for the page shell). */
export function YourMatches({ ladder }: { ladder: Ladder }) {
  return <Matches ladder={ladder} />
}
