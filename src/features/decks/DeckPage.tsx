import { useServices } from '../../core/services/appServices'

export function DeckPage({ deckId }: { deckId: string }) {
  const deck = useServices().decks.getDeck(deckId)
  return <section className="container"><h1>{deck?.name}</h1></section>
}
