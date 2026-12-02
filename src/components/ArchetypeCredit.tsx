/** The visible credit wherever opponents' decks carry MTGTop8 archetype names. */
export const MTGTOP8_URL = 'https://www.mtgtop8.com/'

export function ArchetypeCredit({ className = 'muted' }: { className?: string }) {
  return <p className={`archetype-credit ${className}`}>Archetype names from <a href={MTGTOP8_URL} target="_blank" rel="noreferrer noopener">MTGTop8</a></p>
}
