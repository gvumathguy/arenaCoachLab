import { useState } from 'react'
import { Sheet } from '../../../components/Sheet'
import { nowMs } from '../../../core/clock'
import { sanitize } from '../../../core/coachQuota'
import {
  commanderCount, decklistFormatAt, decklistProblems, decklistSizeRule, decklistSummary, isBrawlFormat, mainCount, MAX_DECKLIST_TEXT, mayChangeDecklist,
  mayReadDecklists, parseArenaDecklist, sectionCount, sideCount, type DecklistCard,
} from '../../../core/ladders/decklist'
import { started, takesEntries } from '../../../core/ladders/rules'
import type { Ladder, LadderDecklist } from '../../../core/models'
import { useServices, useUser } from '../../../core/services/appServices'
import { YOU_ID } from '../../../core/services/ladderService'
import { problem, useLadderStatus } from './ladderStatus'

/** The Lab reads no card data for this: the live app's own words for when legality can't be looked up. */
const UNCHECKED = 'Card legality couldn’t be checked here; the organizer can review it.'
const SENT = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/**
 * Paste a decklist as Arena exports it; its shape is checked against the
 * format as you type (the live app's DecklistSubmitDialog). `onSend` saves it
 * (or joins with it) and resolves; a refusal shows in the sheet.
 */
export function DecklistSheet({ open, onClose, ladder, format, current, action, onSend }: {
  open: boolean
  onClose: () => void
  ladder: Ladder
  format: string
  current?: LadderDecklist
  /** The button: "Check and save", "Check and join" or "Check and ask to join". */
  action: string
  onSend: (text: string) => Promise<void>
}) {
  return (
    <Sheet open={open} title={current ? `Update your ${format} decklist` : `Your ${format} decklist`} onClose={onClose} wide>
      <DecklistForm ladder={ladder} format={format} current={current} action={action} onClose={onClose} onSend={onSend} />
    </Sheet>
  )
}

function DecklistForm({ ladder, format, current, action, onClose, onSend }: {
  ladder: Ladder; format: string; current?: LadderDecklist; action: string; onClose: () => void; onSend: (text: string) => Promise<void>
}) {
  const [text, setText] = useState(current?.text ?? '')
  const [touched, setTouched] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const parsed = parseArenaDecklist(sanitize(text, MAX_DECKLIST_TEXT))
  const problems = decklistProblems(parsed, format)
  const empty = !parsed.deck.length && !parsed.commander.length && !parsed.sideboard.length
  const brawl = isBrawlFormat(format)
  const counts = empty ? '' : brawl
    ? `${mainCount(parsed) + commanderCount(parsed)} cards with the commander${parsed.commander.length ? ` (${parsed.commander.map((c) => c.name).join(' & ')})` : ''}`
    : `${mainCount(parsed)} in the deck · ${sideCount(parsed)} in the sideboard`
  const edit = (t: string) => { setText(t); setTouched(true); setErr('') }
  const canPaste = typeof navigator !== 'undefined' && !!navigator.clipboard?.readText

  async function send() {
    setTouched(true)
    if (problems.length) return
    setBusy(true)
    try {
      await onSend(text)
    } catch (e) {
      setErr(problem(e))
      setBusy(false)
    }
  }

  return (
    <>
      <p className="ldeck__lede">{sanitize(ladder.name, 60)} needs a decklist to enter. In Arena, open the deck, press Export (it copies the list), then paste it here.</p>
      <p className="lform__help">{decklistSizeRule(format)}</p>
      <label className="field"><span>Decklist</span>
        <textarea
          className="ldeck__text" rows={10} maxLength={MAX_DECKLIST_TEXT} value={text} spellCheck={false} onChange={(e) => edit(e.target.value)}
          placeholder={brawl ? 'Commander\n1 Card Name (SET) 123\n\nDeck\n1 Card Name (SET) 45\n…' : 'Deck\n4 Card Name (SET) 123\n…\n\nSideboard\n2 Card Name (SET) 45'}
        />
      </label>
      <div className="ldeck__bar">
        {canPaste && (
          <button type="button" className="chip chip--sm" disabled={busy} onClick={() => void navigator.clipboard.readText().then((t) => { if (t.trim()) edit(t) }, () => setErr('Couldn’t read the clipboard. Paste into the box instead.'))}>Paste from Arena</button>
        )}
        {counts && <span className="ldeck__counts num">{counts}</span>}
      </div>
      {touched && problems.length > 0 && (
        <ul className="ldeck__problems" aria-label="Problems with this list">{problems.map((p) => <li key={p}>{p}</li>)}</ul>
      )}
      {touched && !problems.length && !empty && <p className="ldeck__ok">The deck’s shape fits {format}.</p>}
      <p className="lform__help">{ladder.decklistsPublic ? 'Everyone on this ladder can see your list.' : 'Only the organizer and the ladder’s mods see your list.'}</p>
      {err && <p className="field__err" role="alert">{err}</p>}
      <div className="sheet__actions">
        <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="chip chip--sm connect__primary" disabled={busy || (touched && problems.length > 0)} onClick={() => void send()}>{action}</button>
      </div>
    </>
  )
}

/** A player's list grouped by section, with a copy button that puts it on the clipboard in Arena's format. */
export function DecklistView({ decklist, player, onClose }: { decklist: LadderDecklist | null; player: string; onClose: () => void }) {
  const [copied, setCopied] = useState('')
  const who = sanitize(player, 40)
  const p = decklist ? parseArenaDecklist(decklist.text) : null
  const section = (title: string, cards: DecklistCard[]) => (
    <section className="ldeck__section">
      <h3 className="ldeck__h">{title} ({sectionCount(cards)})</h3>
      <ul className="ldeck__cards">
        {cards.map((c) => <li key={c.name}><span className="num ldeck__n">{c.count}</span><span className="ldeck__card">{sanitize(c.name, 80)}</span>{c.set && <span className="ldeck__set">{c.set}</span>}</li>)}
      </ul>
    </section>
  )
  const copy = () => {
    if (!decklist) return
    const done = () => setCopied('Decklist copied. In Arena, Import pastes it as a deck.')
    const failed = () => setCopied('Couldn’t copy it here. Select the list and copy it by hand.')
    if (!navigator.clipboard?.writeText) return failed()
    void navigator.clipboard.writeText(decklist.text).then(done, failed)
  }
  return (
    <Sheet open={!!decklist} title={`${who}’s decklist`} onClose={() => { setCopied(''); onClose() }}>
      {decklist && p && (
        <>
          <p className="lform__help">{decklist.format} · {sanitize(decklistSummary(decklist), 120)} · sent {SENT.format(new Date(decklist.submittedAt))}</p>
          {p.commander.length > 0 && section('Commander', p.commander)}
          {p.companion.length > 0 && section('Companion', p.companion)}
          {section('Deck', p.deck)}
          {p.sideboard.length > 0 && section('Sideboard', p.sideboard)}
          <p role="status" className="lform__help">{copied}</p>
          <div className="sheet__actions">
            <button type="button" className="chip chip--sm" onClick={copy}>Copy for Arena</button>
            <button type="button" className="chip chip--sm connect__primary" aria-label="Close decklist" onClick={() => { setCopied(''); onClose() }}>Close</button>
          </div>
        </>
      )}
    </Sheet>
  )
}

/**
 * The ladder page's Decklists section (ladders that require one): your own
 * list (send, view, replace while allowed) and, for whoever runs the ladder
 * (everyone when lists are public), each player's list. Someone not on the
 * ladder enters here, with their list.
 */
export function Decklists({ ladder }: { ladder: Ladder }) {
  const { ladders } = useServices()
  const { say } = useLadderStatus()
  const admin = !!useUser()?.admin
  const [sending, setSending] = useState(false)
  const [viewing, setViewing] = useState<{ decklist: LadderDecklist; player: string } | null>(null)
  if (!ladder.requireDecklist) return null

  const now = nowMs()
  const lists = new Map(ladders.decklists(ladder.id).map((d) => [d.playerId, d]))
  const seeAll = mayReadDecklists(ladder, YOU_ID, admin)
  const me = ladder.players.find((p) => p.id === YOU_ID)
  const mine = lists.get(YOU_ID)
  const format = decklistFormatAt(ladder, now)
  const canChange = !!me && mayChangeDecklist(ladder, mine, now)
  const others = ladder.players.filter((p) => p.id !== YOU_ID)
  const sent = ladder.players.filter((p) => lists.has(p.id)).length
  const full = ladder.players.filter((p) => p.status === 'active').length >= ladder.maxPlayers
  const canEnter = !me && takesEntries(ladder, now) && !full
  const asks = ladder.access === 'approve' && ladder.ownerId !== YOU_ID

  async function send(text: string) {
    if (me) {
      await ladders.submitDecklist(ladder.id, text)
      say(`Decklist saved. ${UNCHECKED}`)
    } else {
      await ladders.join(ladder.id, { decklist: text })
      say(`${asks ? 'Request sent to the organizer.' : 'You’re on the ladder.'} ${UNCHECKED}`)
    }
    setSending(false)
  }

  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Decklists</h2>
      <p className="muted ldeck__sub">{seeAll ? `${sent} of ${ladder.players.length} players sent one · Arena export format` : 'Required to enter · only the organizer and mods see them'}</p>
      {me && (
        <div className="lmatch ldeck__mine">
          <div className="lmatch__top">
            <span className="ldeck__who">
              <strong className={mine ? '' : 'ldeck__missing'}>{mine ? 'Your decklist' : 'You haven’t sent a decklist yet'}</strong>
              <span className="muted">{!mine ? `Send your ${format} list to play on this ladder.`
                : mine.format !== format && started(ladder, now) ? `The ladder plays ${format} now: send your ${format} list.`
                : `${mine.format} · ${sanitize(decklistSummary(mine), 120)}`}</span>
            </span>
            <span className="ladder-req__actions">
              {mine && <button type="button" className="chip chip--sm" aria-label="View your decklist" onClick={() => setViewing({ decklist: mine, player: me.name })}>View</button>}
              {canChange && <button type="button" className="chip chip--sm connect__primary" onClick={() => setSending(true)}>{mine ? 'Update' : 'Send decklist'}</button>}
            </span>
          </div>
        </div>
      )}
      {seeAll && others.length > 0 && (
        <ul className="lmatches" aria-label="Players’ decklists">
          {others.map((p) => {
            const d = lists.get(p.id)
            const pname = sanitize(p.name, 40)
            return (
              <li key={p.id} className="lmatch">
                <div className="lmatch__top">
                  <span className="ldeck__who">
                    <span>{pname}</span>
                    <span className={d ? 'muted' : 'ldeck__missing'}>{d ? `${d.format} · ${sanitize(decklistSummary(d), 120)}` : 'No decklist yet'}</span>
                  </span>
                  {d && <span className="ladder-req__actions"><button type="button" className="chip chip--sm" aria-label={`View ${pname}’s decklist`} onClick={() => setViewing({ decklist: d, player: p.name })}>View</button></span>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
      {!me && (
        <div className="settings__row ldeck__enter">
          <span>Players send their decklist when they join.</span>
          {canEnter && <button type="button" className="chip chip--sm connect__primary" onClick={() => setSending(true)}>{asks ? 'Send decklist and ask to join' : 'Send decklist and join'}</button>}
        </div>
      )}
      <DecklistSheet
        open={sending} onClose={() => setSending(false)} ladder={ladder} format={format} current={me ? mine : undefined}
        action={me ? 'Check and save' : asks ? 'Check and ask to join' : 'Check and join'} onSend={send}
      />
      <DecklistView decklist={viewing?.decklist ?? null} player={viewing?.player ?? ''} onClose={() => setViewing(null)} />
    </div>
  )
}

/** On a join request (ladders that require a list): the asker's decklist for the organizer to review, or that there is none. */
export function RequestDecklist({ ladder, playerId, name }: { ladder: Ladder; playerId: string; name: string }) {
  const { ladders } = useServices()
  const [open, setOpen] = useState(false)
  if (!ladder.requireDecklist) return null
  const d = ladders.decklists(ladder.id).find((x) => x.playerId === playerId)
  return (
    <>
      <button type="button" className="chip chip--sm" disabled={!d} onClick={() => setOpen(true)}>{d ? 'Decklist' : 'No decklist'}</button>
      <DecklistView decklist={open && d ? d : null} player={name} onClose={() => setOpen(false)} />
    </>
  )
}
