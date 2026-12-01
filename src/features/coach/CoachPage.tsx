import { useSearchParams } from 'react-router'
import { useServices } from '../../core/services/appServices'

export function CoachPage() {
  const [params] = useSearchParams()
  const deck = useServices().decks.getDeck(params.get('deck') ?? '')
  return <section className="container"><h1>Ask the Coach{deck && <span> · {deck.name}</span>}</h1></section>
}
