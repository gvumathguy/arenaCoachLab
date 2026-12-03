import { useMemo, useState } from 'react'
import { useCardFacts, useMatches, useRatings, useServices, useSettings } from '../../core/services/appServices'
import { nowMs } from '../../core/clock'
import { setChoices, setConfidence, yourGamesIn, type SetChoice, type SetConfidence } from '../../core/draft/setConfidence'

/**
 * The set the overlay falls back on when Arena's log doesn't name one (live app: set_picker.dart),
 * as one line: the set, how sure the overlay can be about it, and Change. Hidden while a draft is
 * followed, since the log names the set then. Free for everyone.
 */
export function SetPicker() {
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
  const picked = choices.all.find((c) => c.code === s.overlaySet) ?? choices.featured[0] ?? choices.all[0]
  if (!picked) return null
  const q = query.trim().toLowerCase()
  const listed = q ? choices.all : [...choices.featured, ...choices.all.filter((c) => !choices.featured.some((f) => f.code === c.code))]
  const shown = listed.filter((c) => !q || c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q))
  const choose = (code: string) => { settings.set({ overlaySet: code }); setOpen(false); setQuery('') }
  return (
    <section className="ovl-set" aria-label="Set">
      <p className="ovl-set__line">
        <span className="muted">Set</span>
        <strong className="ovl-set__name">{picked.name}</strong>
        <PickedConfidence choice={picked} />
        <button type="button" className="chip chip--sm" aria-expanded={open} aria-controls="ovl-all" onClick={() => { setOpen((o) => !o); setQuery('') }}>{open ? 'Done' : 'Change'}</button>
      </p>
      {open && (
        <div className="ovl-all" id="ovl-all">
          <p className="muted ovl-set__foot">Used when Arena’s log doesn’t name the set. Most drafts name it, and the overlay follows the log.</p>
          <label className="visually-hidden" htmlFor="ovl-all-q">Search sets by name or code</label>
          <input id="ovl-all-q" className="ovl-all__q" type="search" placeholder="Search by name or code" value={query} autoFocus onChange={(e) => setQuery(e.target.value)} />
          <ul className="ovl-all__list" aria-label="Every set and cube">
            {shown.map((c) => (
              <li key={c.code}>
                <button type="button" className="ovl-all__row" aria-current={c.code === picked.code ? 'true' : undefined} onClick={() => choose(c.code)}>
                  <span>{c.name}</span>
                  <span className="ovl-code">{c.cube ? 'Cube' : c.code}</span>
                </button>
              </li>
            ))}
            {!shown.length && <li className="muted ovl-all__none">No set matches.</li>}
          </ul>
        </div>
      )}
    </section>
  )
}

/** The picked set's confidence, with the verdict on hover. */
function PickedConfidence({ choice }: { choice: SetChoice }) {
  const c = useConfidence(choice)
  return <span className={`ovl-set__level ovl-set__level--${c.level}`} title={c.verdict}>{c.level} confidence · <span className="num">{c.score}</span></span>
}

/** A set's confidence from the bundled ratings, the release date, the card facts and your own runs. */
function useConfidence(choice: SetChoice): SetConfidence {
  const { decks } = useServices()
  const facts = useCardFacts()
  const ratings = useRatings(choice.cube ? undefined : choice.code)
  return setConfidence({ set: choice.code, ratings, released: choice.released, factsBuiltAt: facts.builtAt(), yourGames: yourGamesIn(choice.code, decks.listRuns()), now: new Date(nowMs()), cube: choice.cube })
}
