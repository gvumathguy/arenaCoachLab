import { useMemo, useState } from 'react'
import { useCardFacts, useMatches, useRatings, useServices, useSettings } from '../../core/services/appServices'
import { nowMs } from '../../core/clock'
import { WEIGHTS, setChoices, setConfidence, yourGamesIn, type SetChoice, type SetConfidence } from '../../core/draft/setConfidence'

/**
 * "Choose your set": before a draft, how sure the overlay can be about a set
 * (live app: set_picker.dart). The set also stands in when Arena's log doesn't
 * say which set an event drafts. Free for everyone.
 */
export function SetPicker({ logSet }: { logSet?: string }) {
  const { decks, settings } = useServices()
  const s = useSettings()
  const facts = useCardFacts()
  useMatches() // re-renders after a Sync, before the runs are read
  const runs = decks.listRuns()
  const now = new Date(nowMs())
  const day = now.toDateString()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const choices = useMemo(() => setChoices(facts.sets(), runs, now), [facts, facts.version(), runs, day])
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const sealed = s.overlaySealed === true
  const picked = choices.all.find((c) => c.code === s.overlaySet) ?? choices.featured[0] ?? choices.all[0]
  if (!picked) {
    return (
      <section className="panel-card ovl-set" aria-labelledby="ovl-set-h">
        <h2 className="panel-card__h" id="ovl-set-h">Choose your set</h2>
        <p className="muted">The set list isn’t loaded. The overlay still picks up the set from Arena when your draft starts.</p>
      </section>
    )
  }
  const tiles = [...choices.featured, ...(choices.featured.some((c) => c.code === picked.code) ? [] : [picked])]
  const q = query.trim().toLowerCase()
  const shown = choices.all.filter((c) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
  const choose = (code: string) => settings.set({ overlaySet: code })
  const toggleAll = () => {
    setOpen((o) => !o)
    setQuery('')
  }
  return (
    <section className="panel-card ovl-set" aria-labelledby="ovl-set-h">
      <h2 className="panel-card__h" id="ovl-set-h">Choose your set</h2>
      <p className="muted ovl-set__sub">How sure the overlay is before you draft or build.</p>
      <div className="ovl-set__bar">
        <div className="ovl-seg" role="group" aria-label="Format">
          <button type="button" className="ovl-seg__b" aria-pressed={!sealed} onClick={() => settings.set({ overlaySealed: false })}>Draft</button>
          <button type="button" className="ovl-seg__b" aria-pressed={sealed} onClick={() => settings.set({ overlaySealed: true })}>Sealed</button>
        </div>
        <button type="button" className="chip chip--sm" aria-expanded={open} aria-controls="ovl-all" onClick={toggleAll}>Any set or cube</button>
      </div>
      {open && (
        <div className="ovl-all" id="ovl-all">
          <label className="visually-hidden" htmlFor="ovl-all-q">Search sets by name or code</label>
          <input id="ovl-all-q" className="ovl-all__q" type="search" placeholder="Search by name or code" value={query} autoFocus onChange={(e) => setQuery(e.target.value)} />
          <ul className="ovl-all__list" aria-label="Every set and cube">
            {shown.map((c) => (
              <li key={c.code}>
                <button type="button" className="ovl-all__row" aria-current={c.code === picked.code ? 'true' : undefined} onClick={() => { choose(c.code); setOpen(false) }}>
                  <span>{c.name}</span>
                  <span className="ovl-code">{c.cube ? 'Cube' : c.code}</span>
                </button>
              </li>
            ))}
            {!shown.length && <li className="muted ovl-all__none">No set matches.</li>}
          </ul>
        </div>
      )}
      <ul className="ovl-set__tiles" aria-label="Sets">
        {tiles.map((c) => <SetTile key={c.code} choice={c} sealed={sealed} selected={c.code === picked.code} onPick={() => choose(c.code)} />)}
      </ul>
      <SetDetail choice={picked} sealed={sealed} />
      <p className="muted ovl-set__foot">
        {logSet ? `Arena’s log says you’re drafting ${logSet}: the overlay follows that.` : 'The overlay follows the set Arena’s log names. When the log doesn’t name one, it uses the set picked here.'}
      </p>
    </section>
  )
}

/** A set's confidence from the bundled ratings, the release date, the card facts and your own runs. */
function useConfidence(choice: SetChoice, sealed: boolean): SetConfidence {
  const { decks } = useServices()
  const facts = useCardFacts()
  const ratings = useRatings(choice.cube ? undefined : choice.code)
  return setConfidence({ set: choice.code, ratings, released: choice.released, factsBuiltAt: facts.builtAt(), yourGames: yourGamesIn(choice.code, decks.listRuns()), now: new Date(nowMs()), cube: choice.cube, sealed })
}

const Meter = ({ value, level }: { value: number; level?: string }) => (
  <span className={`ovl-meter ${level ? `ovl-meter--${level}` : ''}`} aria-hidden="true"><i style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%` }} /></span>
)

function SetTile({ choice, sealed, selected, onPick }: { choice: SetChoice; sealed: boolean; selected: boolean; onPick: () => void }) {
  const c = useConfidence(choice, sealed)
  return (
    <li>
      <button type="button" className="ovl-tile" aria-pressed={selected} onClick={onPick}>
        <span className="ovl-tile__name">{choice.name}</span>
        <span className="ovl-code">{choice.cube ? 'Cube' : choice.code}</span>
        <span className="ovl-tile__level"><span>{c.level}</span><span className="num">{c.score}</span></span>
        <Meter value={c.score / 100} level={c.level} />
      </button>
    </li>
  )
}

function SetDetail({ choice, sealed }: { choice: SetChoice; sealed: boolean }) {
  const c = useConfidence(choice, sealed)
  const factors: [string, number, string, number][] = [
    ['Game results', c.results, c.resultsLine, WEIGHTS.results],
    ['How well the format is understood', c.age, c.formatLine, WEIGHTS.age],
    ['Card details', c.cardData, c.cardDataLine, WEIGHTS.cardData],
    ['Your games', c.yours, c.yoursLine, WEIGHTS.yours],
  ]
  return (
    <div className="ovl-detail" aria-live="polite">
      <div className="ovl-detail__head">
        <h3 className="ovl-detail__name">{choice.name}</h3>
        <p className="ovl-detail__level"><strong>{c.level} confidence</strong> · <span className="num">{c.score}</span> of 100</p>
      </div>
      <Meter value={c.score / 100} level={c.level} />
      <p className="ovl-detail__verdict">{c.verdict}</p>
      <dl className="ovl-factors">
        {factors.map(([label, v, line, weight]) => (
          <div key={label}>
            <dt><span>{label}</span><span className="num muted">{Math.round(v * weight)} of {weight}</span></dt>
            <dd><Meter value={v} /><span className="muted">{line}</span></dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
