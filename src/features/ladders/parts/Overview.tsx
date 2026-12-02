import { sanitize } from '../../../core/coachQuota'
import { houseRules } from '../../../core/ladders/form'
import type { Ladder } from '../../../core/models'

/** What the organizer wrote about the ladder, and its house rules in words (the live app's overview card). */
export function Overview({ ladder }: { ladder: Ladder }) {
  const about = sanitize(ladder.description, 500).trim()
  const rules = houseRules(ladder)
  if (!about && !rules.length) return null
  return (
    <div className="panel-card loverview">
      {about && <p className="loverview__about">{about}</p>}
      {rules.length > 0 && (
        <>
          <h2 className="loverview__h" id={`rules-${ladder.id}`}>House rules</h2>
          <ul className="loverview__rules" aria-labelledby={`rules-${ladder.id}`}>{rules.map((r) => <li key={r}>{r}</li>)}</ul>
        </>
      )}
    </div>
  )
}
