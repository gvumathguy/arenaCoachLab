import { colorLabel } from '../mana'
import { formatPercent, winRate } from '../stats'
import type { DeckRepository } from './deckRepository'

export interface CoachService {
  ask(question: string, deckId: string | null): Promise<string>
}

interface Topic {
  keys: RegExp
  answer: (deck: string) => string
}

// Canned answers. `{deck}` context is filled in when a deck is selected.
const TOPICS: Topic[] = [
  { keys: /mulligan|keep|opening hand/i, answer: (d) => `For ${d}, mulligan any seven with fewer than two lands or more than five. On the draw you can keep a two-lander if it has cheap plays; on the play, be stricter.` },
  { keys: /sideboard|side in|side out/i, answer: (d) => `Sideboard ${d} by asking what loses you games: if it's early pressure, bring in cheap interaction and cut your slowest card. Swap no more than four cards per game so the deck keeps its shape.` },
  { keys: /matchup|against|opponent|versus|vs/i, answer: (d) => `Your weakest matchup with ${d} is against fast red. Those games end by turn six, so hold removal for their second threat rather than the first.` },
  { keys: /land|mana|color|screw|flood/i, answer: (d) => `${d} wants about 40% lands for its curve. If you keep flooding, cut one land and add a card that turns extra mana into value.` },
]

export class FakeCoachService implements CoachService {
  private readonly delayMs: number
  private readonly repo: DeckRepository

  constructor(repo: DeckRepository, opts: { delayMs?: number } = {}) {
    this.repo = repo
    this.delayMs = opts.delayMs ?? 900
  }

  async ask(question: string, deckId: string | null): Promise<string> {
    await new Promise((r) => setTimeout(r, this.delayMs))
    const deck = deckId ? this.repo.getDeck(deckId) : undefined
    const name = deck ? deck.name : 'your deck'
    const topic = TOPICS.find((t) => t.keys.test(question))
    if (topic) return topic.answer(name)
    if (!deck) return 'Pick a deck and I can be specific. In general: track why you lose, not just how often, and change one thing at a time.'
    const rate = formatPercent(winRate(this.repo.matchesFor(deck.id)))
    return `${deck.name} (${colorLabel(deck.colors)}, ${deck.format}) is winning ${rate} of its games. The biggest lever is usually your opening hands, so ask me about mulligans next.`
  }
}
