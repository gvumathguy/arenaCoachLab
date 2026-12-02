import './opponentName.css'

/**
 * An opponent's deck: the MTGTop8 archetype name with its generic deck type
 * under it in smaller text ("The Rock (Golgari Control)" / "Green-Black
 * Midrange"). A fallback label already is the generic type: no second line.
 */
export function OpponentName({ name, type }: { name: string; type?: string }) {
  if (!type || type === name) return <>{name}</>
  return (
    <span className="opp-name">
      <span className="opp-name__title">{name}</span>
      <span className="opp-name__type">{type}</span>
    </span>
  )
}
