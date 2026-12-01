import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { ManaPips } from '../../components/ManaPips'
import { deckAccent } from '../../core/mana'
import type { Deck } from '../../core/models'
import { useServices } from '../../core/services/appServices'
import { Message, type ChatMessage } from './Message'
import '../../components/button.css'
import '../../components/chip.css'
import './coach.css'

const SUGGESTIONS = ['When should I mulligan?', 'What should I sideboard?', 'How many lands should I run?']

export function CoachPage() {
  const [params, setParams] = useSearchParams()
  const { decks } = useServices()
  const deck = decks.getDeck(params.get('deck') ?? '')

  if (!deck) {
    return (
      <section className="container coach">
        <header className="coach__head">
          <h1>Ask the Coach</h1>
          <p className="coach__sub">Pick a deck so the answers can use its list and record.</p>
        </header>
        <div className="coach__pick">
          {decks.listDecks().map((d) => (
            <button key={d.id} type="button" className="chip" onClick={() => setParams({ deck: d.id })}>
              <ManaPips colors={d.colors} size={16} />
              {d.name}
            </button>
          ))}
        </div>
      </section>
    )
  }
  // A new deck starts a new conversation.
  return <Conversation key={deck.id} deck={deck} />
}

function Conversation({ deck }: { deck: Deck }) {
  const { coach } = useServices()
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [draft, setDraft] = useState('')
  const [waiting, setWaiting] = useState(false)
  const nextId = useRef(1)
  const logRef = useRef<HTMLOListElement>(null)
  const accent = deckAccent(deck.colors)

  useEffect(() => {
    const el = logRef.current
    el?.scrollTo?.({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages, waiting])

  async function send(text: string) {
    const question = text.trim()
    if (!question || waiting) return
    setDraft('')
    setMessages((m) => [...m, { id: nextId.current++, from: 'me', text: question }])
    setWaiting(true)
    try {
      const answer = await coach.ask(question, deck.id)
      setMessages((m) => [...m, { id: nextId.current++, from: 'coach', text: answer }])
    } finally {
      setWaiting(false)
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void send(draft)
  }

  return (
    <section className="container coach" style={{ ['--deck' as string]: accent.solid, ['--deck-g' as string]: accent.gradient }}>
      <header className="coach__head">
        <Link className="coach__back" to={`/app/decks/${deck.id}`}>
          <span aria-hidden="true">←</span> Back to {deck.name}
        </Link>
        <h1>
          <span className="coach__h1-lead">Ask the Coach</span> <span className="coach__deck">{deck.name}</span>
        </h1>
        <p className="coach__plan">Lab build: unlimited questions. The live app's AI Coach plan allows 50 a day.</p>
      </header>

      <div className="chat">
        <ol className="chat__log" role="log" aria-live="polite" aria-label="Conversation" ref={logRef}>
          {messages.length === 0 && (
            <li className="chat__empty">
              The coach knows {deck.name}'s list and its record. Ask about a hand, a matchup or the mana.
            </li>
          )}
          {messages.map((m) => (
            <Message key={m.id} message={m} />
          ))}
          <AnimatePresence>
            {waiting && (
              <motion.li
                key="typing"
                className="msg msg--coach msg--typing"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.12 } }}
                transition={{ duration: 0.2 }}
              >
                <span className="msg__av" aria-hidden="true" />
                <span className="msg__text">
                  <span className="dots" aria-hidden="true"><i /><i /><i /></span>
                  <span className="visually-hidden">Coach is typing</span>
                </span>
              </motion.li>
            )}
          </AnimatePresence>
        </ol>

        {messages.length === 0 && (
          <div className="chat__suggest">
            {SUGGESTIONS.map((q) => (
              <button key={q} type="button" className="chip" onClick={() => void send(q)}>{q}</button>
            ))}
          </div>
        )}

        <form className="chat__form" onSubmit={onSubmit}>
          <label className="visually-hidden" htmlFor="coach-input">Message</label>
          <input
            id="coach-input"
            className="chat__input"
            placeholder={`Ask about ${deck.name}`}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
          />
          <button type="submit" className="chat__send" disabled={!draft.trim() || waiting} aria-label="Send">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.5 8 3.3l4.2 4.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </form>
      </div>
    </section>
  )
}
