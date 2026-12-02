import { colorLabel } from '../mana'
import { formatPercent, winRate } from '../stats'
import type { DeckRepository } from './deckRepository'
import type { CardService } from './cardService'
import type { CardEntry } from '../models'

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

/**
 * The cards a question is about: [[Card Name]] brackets, quoted names, and names
 * from the deck's list (longest first). Live: functions/src/cardText.ts, which
 * then reads each card's rules text from Scryfall.
 */
export function cardsInQuestion(question: string, deckCards: readonly CardEntry[], max = 6): string[] {
  const out: string[] = []
  const add = (n: string) => {
    const t = n.trim()
    if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t)
  }
  for (const m of question.matchAll(/\[\[([^\]]+)\]\]/g)) add(m[1])
  for (const m of question.matchAll(/["“]([^"”]{3,60})["”]/g)) add(m[1])
  const q = question.toLowerCase()
  for (const c of [...deckCards].sort((a, b) => b.name.length - a.name.length)) {
    if (c.type !== 'land' && c.name.length > 3 && q.includes(c.name.toLowerCase())) add(c.name)
  }
  return out.slice(0, max)
}

export class FakeCoachService implements CoachService {
  private readonly delayMs: number
  private readonly repo: DeckRepository
  private readonly cards?: CardService

  constructor(repo: DeckRepository, opts: { delayMs?: number; cards?: CardService } = {}) {
    this.repo = repo
    this.delayMs = opts.delayMs ?? 900
    this.cards = opts.cards
  }

  async ask(question: string, deckId: string | null): Promise<string> {
    await new Promise((r) => setTimeout(r, this.delayMs))
    const deck = deckId ? this.repo.getDeck(deckId) : undefined
    const name = deck ? deck.name : 'your deck'
    const named = cardsInQuestion(question, deck?.cards ?? [])
    if (named.length) {
      const facts = named.map((n) => {
        const c = this.cards?.byName(n)
        const inDeck = deck?.cards.find((x) => x.name.toLowerCase() === n.toLowerCase())
        const what = c ? `${c.name}${c.manaCost ? ` (${c.manaCost})` : ''}${c.typeLine ? `, ${c.typeLine}` : ''}` : n
        return `${what}${inDeck ? `: you run ${inDeck.count}` : ': not in this list'}`
      })
      return `Reading the cards you named. ${facts.join('; ')}. ${deck ? `In ${name}, judge each by how often it's live on curve: if a card sits in hand past turn four in most games, trim one copy for interaction.` : 'Pick a deck and I can say how they fit.'}`
    }
    const topic = TOPICS.find((t) => t.keys.test(question))
    // Answers can open with the deck's name; without a deck that's "your deck", capitalized.
    if (topic) return upperFirst(topic.answer(name))
    if (!deck) return 'Pick a deck and I can be specific. In general: track why you lose, not just how often, and change one thing at a time.'
    const rate = formatPercent(winRate(this.repo.matchesFor(deck.id)))
    return `${deck.name} (${colorLabel(deck.colors)}, ${deck.format}) is winning ${rate} of its matches. The biggest lever is usually your opening hands, so ask me about mulligans next.`
  }
}

const upperFirst = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
