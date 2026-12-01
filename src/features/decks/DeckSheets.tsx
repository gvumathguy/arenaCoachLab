import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Sheet } from '../../components/Sheet'
import { CardName } from '../../components/CardName'
import { cardType, spellKind } from '../../core/cards/cardInfo'
import { arenaDeckText, deckFileName, parseDeckText } from '../../core/deckText'
import { copyText, downloadText } from '../../core/download'
import { deckColors } from '../../core/log/toLab'
import { MANA_ORDER, type CardEntry, type Deck, type Format, type ManaColor } from '../../core/models'
import { useCards, useServices } from '../../core/services/appServices'
import type { CardService } from '../../core/services/cardService'
import '../../components/chip.css'

const FORMATS: Format[] = ['Standard', 'Historic', 'Pioneer', 'Limited', 'Brawl']
const COLOR_NAMES: Record<ManaColor, string> = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' }
export const MAX_DECK_NAME = 40

/** A deck name problem, or null: required, at most 40 characters. */
export function deckNameError(name: string): string | null {
  const n = name.trim()
  if (!n) return 'Give the deck a name.'
  if (n.length > MAX_DECK_NAME) return `Keep it under ${MAX_DECK_NAME} characters.`
  return null
}

function toEntries(list: { name: string; count: number }[], cards: CardService): CardEntry[] {
  return list.map(({ name, count }) => {
    const c = cards.byName(name)
    return c ? { name: c.name, count, colors: c.colors, type: cardType(c.typeLine), kind: spellKind(c.typeLine), grpId: c.grpId, manaValue: c.manaValue, manaCost: c.manaCost } : { name, count, colors: [], type: 'other' as const }
  })
}

function ColorPicker({ value, onChange }: { value: ManaColor[] | null; onChange: (v: ManaColor[] | null) => void }) {
  return (
    <fieldset className="field color-pick">
      <legend>Colors</legend>
      <div className="settings__row">
        <button type="button" className={`chip chip--sm ${value === null ? 'is-on' : ''}`} aria-pressed={value === null} onClick={() => onChange(null)}>Auto from cards</button>
        {MANA_ORDER.map((c) => {
          const on = !!value?.includes(c)
          return (
            <button key={c} type="button" className={`chip chip--sm ${on ? 'is-on' : ''}`} aria-pressed={on}
              onClick={() => { const cur = value ?? []; const next = on ? cur.filter((x) => x !== c) : MANA_ORDER.filter((x) => cur.includes(x) || x === c); onChange(next) }}>
              <span className={`dot dot--${c}`} aria-hidden="true" />{COLOR_NAMES[c]}
            </button>
          )
        })}
      </div>
    </fieldset>
  )
}

/** "+ New deck": name, format, colors and an optional pasted list (Arena's export works). */
export function NewDeckSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { decks } = useServices()
  const cards = useCards()
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [format, setFormat] = useState<Format>('Standard')
  const [colors, setColors] = useState<ManaColor[] | null>(null)
  const [list, setList] = useState('')
  const [err, setErr] = useState<string | null>(null)

  function save() {
    const e = deckNameError(name)
    if (e) return setErr(e)
    const parsed = parseDeckText(list)
    const main = toEntries(parsed.commander ? [{ name: parsed.commander, count: 1 }, ...parsed.main] : parsed.main, cards)
    const deck: Deck = {
      id: `deck-${Date.now().toString(36)}`,
      name: name.trim(),
      format: parsed.commander ? 'Brawl' : format,
      colors: colors ?? deckColors(main),
      cards: main,
      sideboard: toEntries(parsed.side, cards),
      source: 'manual',
      updatedAt: new Date().toISOString(),
    }
    decks.saveDeck(deck)
    onClose()
    setName('')
    setList('')
    setErr(null)
    navigate(`/app/decks/${deck.id}`)
  }

  return (
    <Sheet open={open} title="New deck" onClose={onClose}>
      <label className="field"><span>Name</span>
        <input value={name} maxLength={MAX_DECK_NAME + 10} onChange={(e) => { setName(e.target.value); setErr(null) }} aria-invalid={!!err} aria-describedby={err ? 'new-deck-err' : undefined} />
      </label>
      {err && <p id="new-deck-err" className="field__err" role="alert">{err}</p>}
      <label className="field"><span>Format</span>
        <select value={format} onChange={(e) => setFormat(e.target.value as Format)}>{FORMATS.map((f) => <option key={f}>{f}</option>)}</select>
      </label>
      <ColorPicker value={colors} onChange={setColors} />
      <label className="field"><span>Deck list (optional): paste Arena’s export or lines like “4 Lightning Strike”</span>
        <textarea value={list} onChange={(e) => setList(e.target.value)} placeholder={'Deck\n4 Lightning Strike\n20 Mountain\n\nSideboard\n2 Abrade'} />
      </label>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>Decks you play in Arena appear on their own after a Sync; this is for lists you’re planning.</p>
      <div className="sheet__actions">
        <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="chip chip--sm connect__primary" onClick={save}>Create deck</button>
      </div>
    </Sheet>
  )
}

/** Deck settings: rename, format, colors, hide from Decks, delete. */
export function DeckSettingsSheet({ deck, open, onClose }: { deck: Deck; open: boolean; onClose: () => void }) {
  const { decks } = useServices()
  const navigate = useNavigate()
  const [name, setName] = useState(deck.name)
  const [format, setFormat] = useState<Format>(deck.format)
  const [colors, setColors] = useState<ManaColor[] | null>(deck.colors.join() === deckColors(deck.cards).join() ? null : deck.colors)
  const [hidden, setHidden] = useState(!!deck.hidden)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const fromArena = deck.source === 'arena'

  function save() {
    const e = deckNameError(name)
    if (e) return setErr(e)
    decks.saveDeck({
      ...deck,
      name: name.trim(),
      renamed: deck.renamed || name.trim() !== deck.name || undefined,
      format,
      formatSet: deck.formatSet || format !== deck.format || undefined,
      colors: colors ?? deckColors(deck.cards),
      hidden: hidden || undefined,
    })
    onClose()
    if (hidden) navigate('/app/decks', { replace: true })
  }

  function remove() {
    decks.removeDeck(deck.id)
    onClose()
    navigate('/app/decks', { replace: true })
  }

  return (
    <Sheet open={open} title="Deck settings" onClose={onClose}>
      <label className="field"><span>Name</span>
        <input value={name} onChange={(e) => { setName(e.target.value); setErr(null) }} aria-invalid={!!err} />
      </label>
      {err && <p className="field__err" role="alert">{err}</p>}
      {fromArena && name.trim() !== deck.name && <p className="muted" style={{ margin: 0, fontSize: 14 }}>Your name stays after a Sync, even if you rename the deck in Arena.</p>}
      <label className="field"><span>Format</span>
        <select value={format} onChange={(e) => setFormat(e.target.value as Format)}>{FORMATS.map((f) => <option key={f}>{f}</option>)}</select>
      </label>
      <ColorPicker value={colors} onChange={setColors} />
      <label className="settings__check">
        <input type="checkbox" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
        <span>Hide from Decks <span className="muted">(games still count; track it again from Settings)</span></span>
      </label>
      <div className="sheet__actions">
        {!confirm ? (
          <button type="button" className="chip chip--sm grow" onClick={() => setConfirm(true)}>Delete deck…</button>
        ) : (
          <span className="grow settings__row">
            <button type="button" className="chip chip--sm settings__yes" onClick={remove}>Delete it and its games</button>
            <button type="button" className="chip chip--sm" onClick={() => setConfirm(false)}>Keep</button>
          </span>
        )}
        <button type="button" className="chip chip--sm" onClick={onClose}>Cancel</button>
        <button type="button" className="chip chip--sm connect__primary" onClick={save}>Save</button>
      </div>
      {confirm && fromArena && <p className="muted" style={{ margin: 0, fontSize: 14 }}>A deck from Arena comes back on the next Sync while it’s still in your log; hiding it keeps it away.</p>}
    </Sheet>
  )
}

/** Export: Arena's import format, to copy or download. */
export function ExportDeckSheet({ deck, open, onClose }: { deck: Deck; open: boolean; onClose: () => void }) {
  const commander = deck.format === 'Brawl' ? deck.cards.find((c) => c.type === 'creature' && c.count === 1)?.name : undefined
  const text = arenaDeckText(deck, commander)
  const [copied, setCopied] = useState<'yes' | 'no' | null>(null)
  return (
    <Sheet open={open} title={`Export ${deck.name}`} onClose={onClose} wide>
      <p className="muted" style={{ margin: 0 }}>In Arena’s import format: copy it, then in Arena open Decks › Import.</p>
      <pre className="export-text" tabIndex={0} aria-label="Deck list in Arena format">{text}</pre>
      <div className="sheet__actions">
        <span className="grow muted" role="status">{copied === 'yes' ? 'Copied.' : copied === 'no' ? 'Your browser blocked copying; select the text instead.' : ''}</span>
        <button type="button" className="chip chip--sm" onClick={() => downloadText(deckFileName(deck.name), text)}>Download .txt</button>
        <button type="button" className="chip chip--sm connect__primary" onClick={async () => setCopied((await copyText(text)) ? 'yes' : 'no')}>Copy for Arena</button>
      </div>
    </Sheet>
  )
}

/** What changed in the list between Syncs, newest first. */
export function DeckChanges({ deck }: { deck: Deck }) {
  if (!deck.history?.length) return null
  const fmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' })
  return (
    <div className="panel-card">
      <h2 className="panel-card__h">Recent changes</h2>
      <ul className="deck-changes">
        {deck.history.slice(0, 5).map((h, i) => (
          <li key={`${h.at}-${i}`}>
            <span className="muted">{fmt.format(new Date(h.at))}</span>
            <span>
              {h.added.map((c) => <span key={`+${c.name}`} className="deck-changes__add">+{c.count} <CardName name={c.name} /> </span>)}
              {h.removed.map((c) => <span key={`-${c.name}`} className="deck-changes__cut">−{c.count} <CardName name={c.name} /> </span>)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Settings › Hidden decks: decks kept out of Decks, with Track to bring one back. */
export function HiddenDecks() {
  const { decks } = useServices()
  const hidden = decks.listDecks().filter((d) => d.hidden)
  if (!hidden.length) return <p className="muted" style={{ margin: 0 }}>No hidden decks.</p>
  const count = (id: string) => decks.matchesFor(id).length
  return (
    <ul className="plans-list">
      {hidden.map((d) => (
        <li key={d.id}>
          <span>{d.name} <span className="muted">· {d.format} · {count(d.id)} {count(d.id) === 1 ? 'game' : 'games'}</span></span>
          <button type="button" className="chip chip--sm" onClick={() => decks.saveDeck({ ...d, hidden: undefined })}>Track</button>
        </li>
      ))}
    </ul>
  )
}
