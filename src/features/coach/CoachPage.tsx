import { AnimatePresence, motion } from 'motion/react'
import { PageHeader } from '../../components/PageHeader'
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { deckAccent, deckWash } from '../../core/mana'
import type { Deck, MatchResult } from '../../core/models'
import { useDecks, useMatches, usePlan, useServices, useUser } from '../../core/services/appServices'
import { formatPercent, visibleDecks } from '../../core/stats'
import { flaggedMatchups } from '../../core/analysis/advice'
import { CoachArt } from '../../components/HeaderArt'
import { AllDecks } from '../decks/AllDecks'
import '../decks/decks.css'
import { CoachUsage, coachAllowance, safetyCheck, sanitize } from '../../core/coachQuota'
import { AdSlot } from '../account/AdSlot'
import { Message, type ChatMessage } from './Message'
import { Icon, iconPath } from '../shell/Icon'
import '../../components/button.css'
import '../../components/chip.css'
import './coach.css'


/**
 * Ask the Coach anything; a deck is optional. "Ask about a deck" opens the same
 * searchable, format-grouped picker as the Decks page (only decks shown there),
 * so the answers can use that deck's list and record.
 *
 * The header's back link depends on how the deck got here: from a deck page's
 * "Ask the coach about this deck" (`?deck=<id>&from=deck`) it goes back to that
 * deck; a deck picked inside the Coach goes back to the general chat. Picking
 * pushes a history entry, so the browser's Back also returns to the general chat.
 */
export function CoachPage() {
  const [params, setParams] = useSearchParams()
  const { decks } = useServices()
  useDecks()
  const found = decks.getDeck(params.get('deck') ?? '')
  const deck = found && !found.deletedInArena ? found : undefined
  const fromDeckPage = params.get('from') === 'deck'
  const matches = useMatches()
  const shown = visibleDecks(decks.listDecks())
  const games = deck ? matches.filter((m) => m.deckId === deck.id) : matches
  const last = games.reduce<string>((a, m) => (m.playedAt > a ? m.playedAt : a), '')
  // What the Coach is looking at: every game or one deck's, with the counts, and the deck picker as the last pill.
  const picker = (
    <div className="coach-glance" role="group" aria-label="What the Coach can see">
      <span className="coach-glance__lead">Looking at</span>
      {deck ? (
        <span className="coach-glance__pill coach-glance__pill--deck"><span className="coach-glance__dot" aria-hidden="true" />{deck.name}
          <button type="button" className="coach-glance__x" aria-label="No deck" onClick={() => setParams({})}><svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg></button>
        </span>
      ) : <span className="coach-glance__pill"><span className="coach-glance__dot" aria-hidden="true" />All your games</span>}
      {games.length > 0 && <span className="coach-glance__pill"><b className="num">{games.length.toLocaleString('en')}</b> {games.length === 1 ? 'game' : 'games'}</span>}
      {!deck && shown.length > 0 && <span className="coach-glance__pill"><b className="num">{shown.length}</b> {shown.length === 1 ? 'deck' : 'decks'}</span>}
      {last && <span className="coach-glance__pill">last match <b className="num">{DAY.format(new Date(last))}</b></span>}
      <span className="coach-glance__pick">
        <AllDecks decks={shown} currentId={deck?.id ?? ''} trigger="button" label={deck ? 'Change deck' : 'Ask about a deck'} title="Ask about a deck" onPick={(d) => setParams({ deck: d.id })} />
      </span>
    </div>
  )
  // Each deck, and the general chat, keeps its own conversation.
  return <Conversation key={deck?.id ?? 'general'} deck={deck} picker={picker} starters={starterGroups(games)} backTo={deck && fromDeckPage ? 'deck' : 'coach'} />
}

const DAY = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' })

interface Starter { q: string; note?: ReactNode }
interface StarterGroup { title: string; icon: 'analysis' | 'limited' | 'decks'; starters: Starter[] }

/**
 * The empty chat's starters, by topic. "From your games" asks about the player's clearest needs-work
 * and standout matchups, only when they pass the stat-highlight rule (left out with neither).
 */
function starterGroups(games: readonly MatchResult[]): StarterGroup[] {
  const { best, worst } = flaggedMatchups(games)
  const own: Starter[] = []
  if (worst) own.push({ q: `Why do I lose to ${worst.archetype}?`, note: <><span className="starter__warn">Needs work</span> · {formatPercent(worst.winRate)} over {worst.games} games</> })
  if (best) own.push({ q: `What’s working against ${best.archetype}?`, note: <>{formatPercent(best.winRate)} over {best.games} games</> })
  return [
    ...(own.length ? [{ title: 'From your games', icon: 'analysis' as const, starters: own }] : []),
    { title: 'Mulligans and mana', icon: 'limited', starters: [{ q: 'When should I mulligan?' }, { q: 'How many lands should I run?' }] },
    { title: 'Sideboarding', icon: 'decks', starters: [{ q: 'What should I sideboard?' }, { q: 'Why am I worse after sideboarding?' }] },
  ]
}

const usage = new CoachUsage()
const threadKey = (uid: string, deckId: string) => `acl-coach-thread-${uid}-${deckId}`
function loadThread(uid: string | undefined, deckId: string): ChatMessage[] {
  if (!uid) return []
  try {
    const raw = localStorage.getItem(threadKey(uid, deckId))
    return raw ? (JSON.parse(raw) as ChatMessage[]) : []
  } catch {
    return []
  }
}
function saveThread(uid: string, deckId: string, messages: ChatMessage[]) {
  try {
    localStorage.setItem(threadKey(uid, deckId), JSON.stringify(messages.slice(-60)))
  } catch {
    /* kept for this visit */
  }
}

function Conversation({ deck, picker, starters, backTo }: { deck?: Deck; picker: ReactNode; starters: StarterGroup[]; backTo: 'deck' | 'coach' }) {
  const { coach, auth } = useServices()
  const user = useUser()
  const billing = usePlan()
  const allowance = coachAllowance(billing)
  const thread = deck?.id ?? 'general'
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadThread(user?.uid, thread))
  const [, bump] = useState(0)
  const used = user ? usage.used(user.uid, allowance.period) : 0
  const left = Math.max(0, allowance.limit - used)
  const [draft, setDraft] = useState('')
  const [waiting, setWaiting] = useState(false)
  const nextId = useRef(messages.reduce((n, m) => Math.max(n, m.id), 0) + 1)
  const logRef = useRef<HTMLOListElement>(null)
  const accent = deck ? deckAccent(deck.colors) : null

  useEffect(() => {
    const el = logRef.current
    el?.scrollTo?.({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages, waiting])

  async function send(text: string) {
    const question = sanitize(text.trim(), 1000)
    if (!question || waiting) return
    // Like the live app, a visitor gets a guest account on first use.
    const u = auth.user() ?? auth.continueAsGuest()
    const a = coachAllowance(billing)
    if (usage.used(u.uid, a.period) >= a.limit) return
    setDraft('')
    const mine: ChatMessage = { id: nextId.current++, from: 'me', text: question }
    setMessages((m) => [...m, mine])
    if (safetyCheck(question) === 'refused') {
      setMessages((m) => {
        const next = [...m, { id: nextId.current++, from: 'coach' as const, text: 'I can’t help with that. Ask me about your decks, games or Magic and I’m glad to help.' }]
        saveThread(u.uid, thread, next)
        return next
      })
      return
    }
    usage.add(u.uid, a.period)
    bump((n) => n + 1)
    setWaiting(true)
    try {
      const answer = sanitize(await coach.ask(question, deck?.id ?? null))
      setMessages((m) => {
        const next = [...m, { id: nextId.current++, from: 'coach' as const, text: answer }]
        saveThread(u.uid, thread, next)
        return next
      })
    } catch {
      usage.refund(u.uid, a.period)
      setMessages((m) => [...m, { id: nextId.current++, from: 'coach', text: 'That didn’t go through, and the question wasn’t counted. Try again.' }])
    } finally {
      setWaiting(false)
    }
  }
  function newConversation() {
    setMessages([])
    if (user) saveThread(user.uid, thread, [])
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault()
    void send(draft)
  }

  return (
    <section className="container coach" style={accent ? { ['--deck' as string]: accent.solid, ['--deck-g' as string]: accent.gradient } : undefined}>
      <PageHeader
        className="coach__head"
        wash={deck ? deckWash(deck.colors) : undefined}
        tint={deck ? undefined : 'petrol'}
        nav={
          !deck ? undefined
            : backTo === 'deck' ? <Link className="coach__back" to={`/app/decks/${deck.id}`}><span aria-hidden="true">←</span> Back to {deck.name}</Link>
            : <Link className="coach__back" to="/app/coach"><span aria-hidden="true">←</span> Back to the Coach</Link>
        }
        title={deck ? <><span className="coach__h1-lead">Ask the Coach</span> <span className="coach__deck">{deck.name}</span></> : 'Ask the Coach'}
        art={<CoachArt path={iconPath('coach')} />}
      >
        {picker}
        <p className="coach__plan">
          {/* The week's questions as pips: one per question, used ones dimmed. */}
          {allowance.limit <= 60 && (
            <span className="quota" aria-label={`${left} of ${allowance.limit} questions left`}>
              {Array.from({ length: allowance.limit }, (_, i) => <i key={i} className={i < left ? 'is-left' : ''} />)}
            </span>
          )}
          <span>{allowance.label}{user ? ` · ${left} left ${allowance.period === 'day' ? 'today' : 'this week'}` : ''}</span>
          <span> · <Link to="/app/plans" className="connect__link">Plans</Link></span>
          {messages.length > 0 && <span> · <button type="button" className="connect__link" onClick={newConversation}>New conversation</button></span>}
        </p>
      </PageHeader>

      <div className="chat">
        {messages.length === 0 && (
          <div className="starters">
            <p className="starters__lede">
              {deck ? <>The coach knows {deck.name}’s list and its record. Ask about a hand, a matchup or the mana, or start here.</> : <>Ask about your games, a matchup, the mana or a card, or start here.</>}
            </p>
            <div className="starters__grid">
              {starters.map((g) => (
                <section key={g.title} className="starters__group" aria-label={g.title}>
                  <h2 className="starters__h"><Icon name={g.icon} size={18} />{g.title}</h2>
                  {g.starters.map((s) => (
                    <button key={s.q} type="button" className="starter" onClick={() => void send(s.q)}>
                      <span className="starter__q">{s.q}</span>
                      {s.note && <small className="starter__note">{s.note}</small>}
                    </button>
                  ))}
                </section>
              ))}
            </div>
          </div>
        )}
        <ol className={`chat__log ${messages.length === 0 && !waiting ? 'is-empty' : ''}`} role="log" aria-live="polite" aria-label="Conversation" ref={logRef}>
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
                <span className="msg__av" aria-hidden="true"><Icon name="coach" size={18} /></span>
                <span className="msg__text">
                  <span className="dots" aria-hidden="true"><i /><i /><i /></span>
                  <span className="visually-hidden">Coach is typing</span>
                </span>
              </motion.li>
            )}
          </AnimatePresence>
        </ol>

        {user && left === 0 && (
          <div className="sync-problem" role="alert">
            <p>You’ve used this {allowance.period === 'day' ? 'day' : 'week'}’s questions ({allowance.limit}). <Link className="connect__link" to="/app/plans">{billing.canStartTrial() ? 'Start the free trial' : 'See plans'}</Link> for more; they reset at 00:00 UTC{allowance.period === 'week' ? ' on Monday' : ''}.</p>
          </div>
        )}
        <form className="chat__form" onSubmit={onSubmit}>
          <label className="visually-hidden" htmlFor="coach-input">Message</label>
          <input
            id="coach-input"
            className="chat__input"
            placeholder={deck ? `Ask about ${deck.name}` : 'Ask the Coach'}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            autoComplete="off"
          />
          <button type="submit" className="chat__send" disabled={!draft.trim() || waiting || (!!user && left === 0)} aria-label="Send">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M8 13V3.5M3.8 7.5 8 3.3l4.2 4.2" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </form>
      </div>
      <AdSlot place="coach" />
    </section>
  )
}
