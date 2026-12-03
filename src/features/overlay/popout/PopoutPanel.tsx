/**
 * The draft pop-up's content (option A with C's tracker on top): picks one
 * state from the shared LiveDraft, the plan and the view. Rendered into the
 * Document Picture-in-Picture window by PopoutProvider, or directly in tests.
 * CSS motion only (Motion's frame loop stops when the Lab tab is hidden).
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useNavigate } from 'react-router'
import { PLAN_NAMES } from '../../../core/billing/products'
import { useLogFolder, usePlan, useServices } from '../../../core/services/appServices'
import { detectOs } from '../../../core/services/logSource'
import { overlayNotice } from '../../../core/draft/overlayNotice'
import type { SuggestedDeck } from '../../../core/draft/deckBuilder'
import { FREE } from '../../../core/billing/tiers'
import { BASIC_NAME, DEFAULT_LANDS, MAX_LANDS, MIN_LANDS, buildToArena, clampLands, suggestBuild, type Build } from '../../../core/draft/landPlan'
import { LATE_FROM_PICK, colourLetters, reasonFor, type Ranked } from '../../../core/draft/draftPicks'
import { MANA_ORDER } from '../../../core/models'
import { copyText } from '../../../core/download'
import type { DraftState } from '../../../core/log/draftLog'
import { CLOSES_AT_MATCH, GAME_UNKNOWN, GameTracker, gameLabel, useTracksGames, waitingForGameNote } from '../GameTracker'
import { RatingsCredit } from '../RatingsCredit'
import { useDraftModel, type DraftModel } from '../useDraftModel'
import { useHostWindow, useLiveDraft, useOverlayFlow } from './PopoutProvider'
import { Chevron, PopAnnouncer, PopColours, PopCurve, PopHeader, PopHero, PopLane, PopLive, PopRow, PopTracker, YoursLine, type LiveKind } from './PopParts'

type View = 'pack' | 'picks' | 'all'
const CHIP_MS = 6000
const ANNOUNCE_DELAY_MS = 400

const spokenGrade = (letter?: string) => (letter ? `, ${letter.replace('+', ' plus').replace('-', ' minus')}` : '')

export function PopoutPanel() {
  const live = useLiveDraft()
  useSyncExternalStore(live.subscribe, live.snapshot)
  const s = live.state()
  const model = useDraftModel(s)
  const host = useHostWindow()
  const navigate = useNavigate()
  const entitled = usePlan().has('limited_overlay')
  const flow = useOverlayFlow()
  const tracks = useTracksGames(flow.freeGameUsed)
  const tracked = flow.stage === 'tracking' ? flow.game : null
  const [view, setView] = useState<View>('pack')
  const [fresh, setFresh] = useState<string | null>(null)
  const [spoken, setSpoken] = useState('')
  const picksBtn = useRef<HTMLButtonElement>(null)
  const allBtn = useRef<HTMLButtonElement>(null)
  const backBtn = useRef<HTMLButtonElement>(null)
  const returnTo = useRef<'picks' | 'all' | null>(null)

  const pair = s && !s.complete && s.pack.length ? `${s.packNumber}-${s.pickNumber}` : null
  const locked = !!s && !s.sealed && !s.complete && !entitled && !FREE.overlayPicks.includes(s.pickNumber) && s.pack.length > 0

  // A new pick: the sweep and chip for 6s, rows fade in once, the view goes back to the pack.
  // Not on the window's first sight of a draft (opening mid-pick isn't news).
  const prevPair = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    const prev = prevPair.current
    if (prev === undefined && !pair) return
    prevPair.current = pair
    if (!pair) {
      setFresh(null)
      return
    }
    if (prev === undefined || pair === prev) return
    setFresh(pair)
    // The Pack view lists cards that are gone now; Your picks stays open (it is still true).
    setView((v) => (v === 'all' ? 'pack' : v))
    const t = host.setTimeout(() => setFresh((f) => (f === pair ? null : f)), CHIP_MS)
    return () => host.clearTimeout(t)
  }, [pair, host])

  // One polite announcement per new pick, 400ms after it shows (a quick second update replaces it).
  const message = announcement(s, model, locked)
  const latest = useRef(message)
  useEffect(() => {
    latest.current = message
  })
  const trigger = s?.complete ? 'done' : pair
  const prevTrigger = useRef<string | null | undefined>(undefined)
  useEffect(() => {
    const prev = prevTrigger.current
    if (prev === undefined && !trigger) return
    prevTrigger.current = trigger
    if (prev === undefined || !trigger || trigger === prev) return
    const t = host.setTimeout(() => setSpoken(latest.current), ANNOUNCE_DELAY_MS)
    return () => host.clearTimeout(t)
  }, [trigger, host])

  // Views: focus goes to the back button on open and back to the opener on close; Escape closes.
  useEffect(() => {
    if (view !== 'pack') backBtn.current?.focus()
    else if (returnTo.current) {
      ;(returnTo.current === 'picks' ? picksBtn : allBtn).current?.focus()
      returnTo.current = null
    }
  }, [view])
  useEffect(() => {
    if (view === 'pack') return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setView('pack')
    }
    host.document.addEventListener('keydown', onKey)
    return () => host.document.removeEventListener('keydown', onKey)
  }, [view, host])
  const openView = (v: 'picks' | 'all') => {
    returnTo.current = v
    setView(v)
  }
  const closeView = () => setView('pack')

  /** Links to the Lab: the shared router, then a best-effort nudge to bring the tab forward. */
  const toLab = (path: string) => {
    navigate(path)
    window.focus()
  }

  // 'auto': Live or Paused by how recently the log was read, checked in PopLive's own timer.
  const liveKind: LiveKind = (tracked ? tracked.over : s?.complete) ? 'done' : live.status === 'watching' ? 'auto' : 'paused'
  const where = tracked ? gameLabel(tracked) : flow.stage === 'waiting-game' ? 'Limited event' : !s ? 'Draft' : s.sealed ? 'Sealed pool' : s.complete ? 'Draft complete' : `Pack ${s.packNumber} · pick ${s.pickNumber}`

  const folder = useLogFolder()
  const notice = overlayNotice(live.status, live.detailedLogs, { folder: folder.name, mac: detectOs() === 'mac' })
  const [reconnect, setReconnect] = useState<'' | 'asking' | 'refused'>('')

  let body: React.ReactNode
  if (notice && live.status !== 'watching') {
    // The log can't be followed: say why, and what fixes it.
    body = (
      <>
        <PopHeader where={where} fresh={false} live="paused" />
        <div className="pop-wait" role="alert">
          <h1 className="pop-title">Not reading the log</h1>
          <p className="pop-meta"><strong>{notice.title}.</strong> {notice.body}</p>
          {notice.fix === 'reconnect' && (
            <button type="button" className="pop-btn-line" disabled={reconnect === 'asking'} onClick={async () => { setReconnect('asking'); setReconnect((await live.reconnect()) ? '' : 'refused') }}>Reconnect log folder</button>
          )}
          {reconnect === 'refused' && <p className="pop-meta">Chrome didn’t give access from this window. Use Reconnect log folder on the Overlay page.</p>}
          <button type="button" className="pop-link" onClick={() => toLab('/app/overlay')}>Back to the Lab</button>
        </div>
      </>
    )
  } else if (tracked) {
    // A game of the event: the deck tracker (it starts again every game).
    body = (
      <>
        <PopHeader where={where} fresh={false} live={liveKind} />
        <GameTracker game={tracked} free={!entitled} />
      </>
    )
  } else if (flow.stage === 'game-unknown') {
    body = (
      <>
        <PopHeader where="Limited event" fresh={false} live={liveKind} />
        <div className="pop-wait">
          <h1 className="pop-title">{GAME_UNKNOWN.title}</h1>
          <p className="pop-meta">{GAME_UNKNOWN.body}</p>
        </div>
      </>
    )
  } else if (flow.stage === 'waiting-game') {
    body = (
      <>
        <PopHeader where={where} fresh={false} live={liveKind} />
        <div className="pop-wait">
          <h1 className="pop-title">Waiting for your next game</h1>
          <p className="pop-meta">{waitingForGameNote(tracks, !entitled && flow.freeGameUsed)}</p>
        </div>
      </>
    )
  } else if (!s) {
    body = (
      <>
        <PopHeader where={where} fresh={false} live={liveKind} />
        <div className="pop-wait">
          <h1 className="pop-title">Waiting for a draft</h1>
          <p className="pop-meta">Start a Draft or Sealed event in Arena; the pack appears here.</p>
        </div>
      </>
    )
  } else if (s.sealed || s.complete) {
    body = <PopDone s={s} model={model} entitled={entitled} live={liveKind} where={where} toLab={toLab} onComplete={flow.complete.bind(flow)} tracks={tracks} />
  } else if (view === 'picks') {
    body = <PopPicksView model={model} where={where} live={liveKind} backRef={backBtn} onBack={closeView} />
  } else if (view === 'all') {
    body = <PopPackView model={model} where={where} live={liveKind} backRef={backBtn} onBack={closeView} />
  } else if (locked) {
    const last = s.packNumber >= 3
    body = (
      <>
        <PopHeader where={where} fresh={!!fresh} live={liveKind} />
        <PopTracker ref={picksBtn} model={model} onPicks={() => openView('picks')} />
        <div className="pop-lock">
          <h1 className="pop-lock-title"><LockIcon />Pick {s.pickNumber}: live pick help is part of {PLAN_NAMES.pro}</h1>
          <p>{last ? 'Free ranks the first pick of each pack; that was the last one this draft.' : `Free ranks the first pick of each pack. Pack ${s.packNumber + 1} pick 1 is free again.`}</p>
          <p className="pop-reg">{PLAN_NAMES.pro} ranks every pick in two lists and suggests your 40.</p>
          <button type="button" className="pop-link" onClick={() => toLab('/app/plans')}>See {PLAN_NAMES.pro}</button>
        </div>
      </>
    )
  } else if (!s.pack.length) {
    const next = model.rows.length ? (model.rows.length % model.packSize) + 1 : 1
    const lastPick = model.picks[model.picks.length - 1]
    body = (
      <>
        <PopHeader where={where} fresh={false} live={liveKind} />
        <PopTracker ref={picksBtn} model={model} onPicks={() => openView('picks')} />
        <div className="pop-wait">
          <h1 className="pop-title">{lastPick ? 'Waiting for the next pack' : 'Waiting for pack 1'}</h1>
          <p className="pop-meta">{lastPick ? `You took ${lastPick.name}. ` : ''}Pick {next} shows here as soon as it reaches the log.</p>
        </div>
      </>
    )
  } else {
    body = (
      <>
        <PopHeader where={where} fresh={!!fresh} live={liveKind} />
        <PopTracker ref={picksBtn} model={model} onPicks={() => openView('picks')} />
        <PopLists model={model} enter={!!fresh} allRef={allBtn} onAll={() => openView('all')} />
        {s.pickNumber >= LATE_FROM_PICK && (
          <p className="pop-hint">
            <span className="pop-reg">Late pick: it won’t count toward your colours unless you count it. Sideboard throwaways in Arena.</span>
            <span className="pop-cmp">Late pick: it won’t count. Sideboard throwaways.</span>
          </p>
        )}
      </>
    )
  }

  return (
    <main className="pop-root" aria-label="Draft pop-up">
      {fresh && <div key={fresh} className="pop-sweep" aria-hidden="true" />}
      <div className="pop-main">
        {notice && live.status === 'watching' && !tracked && (
          <div className="pop-notice" role="alert"><strong>{notice.title}.</strong> {notice.body}</div>
        )}
        {body}
      </div>
      {/* The ratings credit goes with the pick ranking; the tracker shows no ratings. */}
      {flow.stage === 'draft' && (
        <footer className="pop-foot">
          <RatingsCredit compact ratings={model.ratings} set={s?.setCode} />
        </footer>
      )}
      <PopAnnouncer message={spoken} />
    </main>
  )
}

function announcement(s: DraftState | null, model: DraftModel, locked: boolean): string {
  if (!s) return ''
  if (s.complete) return s.sealed ? 'Sealed pool ready.' : 'Draft complete.'
  if (!s.pack.length) return ''
  const head = `Pack ${s.packNumber}, pick ${s.pickNumber}.`
  if (locked) return `${head} Pick help is part of ${PLAN_NAMES.pro}.`
  const { mode, overall, inColours } = model.lists
  const say = (c: Ranked | undefined) => (c ? `${c.name}${spokenGrade(model.grade(c)?.letter)}.` : 'nothing.')
  if (mode === 'single') return `${head} Best card: ${say(overall[0])}`
  return `${head} Best overall: ${say(overall[0])} Best in your colours: ${say(inColours[0])}`
}

const LockIcon = () => (
  <svg className="pop-lock-icon" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" /><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" /></svg>
)

/** One list (P1P1) or two (Best overall, Best in your colours). */
function PopLists({ model, enter, allRef, onAll }: { model: DraftModel; enter: boolean; allRef: React.Ref<HTMLButtonElement>; onAll: () => void }) {
  const { mode, overall, inColours } = model.lists
  const yours = model.colours.colours
  const letters = colourLetters(yours)
  const n = model.pack.length
  const top = overall[0]
  if (mode === 'single') {
    return (
      <section className="pop-list" aria-labelledby="pop-lh-best">
        <h2 className="pop-lh" id="pop-lh-best">Best cards <span className="pop-lh-side">on card quality</span></h2>
        {top && <PopHero card={top} model={model} showFit={false} reason={reasonFor({ list: 'single', rating: model.rating(top) })} enter={enter} />}
        <ol className="pop-rows">
          {overall.slice(1, 3).map((c, i) => <PopRow key={`${c.grpId}-${i}`} card={c} rank={i + 2} model={model} right="pct" enterStep={enter ? i + 1 : undefined} />)}
        </ol>
        <button ref={allRef} type="button" className="pop-more" onClick={onAll}>All {n} <Chevron /></button>
      </section>
    )
  }
  const yTop = inColours[0]
  return (
    <>
      <section className="pop-list" aria-labelledby="pop-lh-overall">
        <h2 className="pop-lh" id="pop-lh-overall">
          Best overall
          <button ref={allRef} type="button" className="pop-all" onClick={onAll}>All {n} <Chevron /></button>
        </h2>
        {top && <PopHero card={top} model={model} showFit reason={reasonFor({ list: 'overall', rating: model.rating(top) })} enter={enter} />}
        <ol className="pop-rows">
          {overall.slice(1, 3).map((c, i) => <PopRow key={`${c.grpId}-${i}`} card={c} rank={i + 2} model={model} right="fit" className={i === 1 ? 'pop-reg' : ''} enterStep={enter ? i + 1 : undefined} />)}
        </ol>
      </section>
      <section className="pop-list pop-list--yours" aria-labelledby="pop-lh-yours">
        <h2 className="pop-lh" id="pop-lh-yours">Best in your colours <span className="pop-lh-side">{letters}</span></h2>
        {yTop ? (
          <>
            <PopHero card={yTop} model={model} showFit={false} reason={reasonFor({ list: 'yours', alsoBestOverall: yTop.grpId === top?.grpId, yours })} enter={enter} />
            <ol className="pop-rows">
              {inColours.slice(1, 3).map((c, i) => <PopRow key={`${c.grpId}-${i}`} card={c} rank={i + 2} model={model} right="pct" className={i === 1 ? 'pop-reg' : ''} enterStep={enter ? i + 1 : undefined} />)}
            </ol>
          </>
        ) : <p className="pop-hint">Nothing in {letters} in this pack.</p>}
      </section>
    </>
  )
}

function BackHeader({ where, live, backRef, onBack }: { where: string; live: LiveKind; backRef: React.Ref<HTMLButtonElement>; onBack: () => void }) {
  return (
    <header className="pop-hd pop-pv-hd">
      <button ref={backRef} type="button" className="pop-back" onClick={onBack}><Chevron left /> {where}</button>
      <PopLive kind={live} />
    </header>
  )
}

/** Your picks, newest first, each with its Set aside / Count it toggle. */
function PopPicksView({ model, where, live, backRef, onBack }: { model: DraftModel; where: string; live: LiveKind; backRef: React.Ref<HTMLButtonElement>; onBack: () => void }) {
  const rows = [...model.rows].reverse()
  return (
    <>
      <BackHeader where={where} live={live} backRef={backRef} onBack={onBack} />
      <YoursLine model={model} />
      <PopLane model={model} />
      <h2 className="pop-lh">Your picks <span className="pop-lh-side">{model.rows.length}</span></h2>
      <ul className="pop-plist">
        {rows.map((r) => (
          <li key={r.index} className={`pop-prow ${r.status === 'counted' ? '' : `pop-prow--${r.status}`}`}>
            <div className="pop-prow-body">
              <p className="pop-pn-line"><span className="pop-pn" title={r.card.name}>{r.card.name}</span> <PopColours colours={r.card.colors} /></p>
              <p className="pop-meta">
                <span className="pop-mono">{r.pos ? `P${r.pos.pack} p${r.pos.pick}` : ''}</span>
                {r.status === 'aside' && <span className="pop-ptag"> · Set aside</span>}
                {r.status === 'late' && <span className="pop-ptag"> · Late · not counted</span>}
              </p>
            </div>
            {r.status === 'late' ? (
              <button type="button" className="pop-tog" aria-label={`Count it: ${r.card.name}`} onClick={() => model.toggle(r.index)}>Count it</button>
            ) : (
              <button type="button" className="pop-tog" aria-pressed={r.status === 'aside'} aria-label={`Set aside: ${r.card.name}`} onClick={() => model.toggle(r.index)}>
                {r.status === 'aside' && <svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.5 5 9l4.5-6" /></svg>}
                Set aside
              </button>
            )}
          </li>
        ))}
      </ul>
      <p className="pop-hint">
        Throwaway picks? Put them in your sideboard in Arena, and set them aside here so they don’t steer your colours.
        <span className="pop-reg"> Late picks graded C or lower start uncounted; Count it brings one back.</span>
      </p>
    </>
  )
}

/** Every card in the pack by pick score, each with what made its score (may scroll). */
function PopPackView({ model, where, live, backRef, onBack }: { model: DraftModel; where: string; live: LiveKind; backRef: React.Ref<HTMLButtonElement>; onBack: () => void }) {
  const counted = model.colours.colours.length > 0
  const byScore = [...model.lists.overall].sort((a, b) => (model.rank(b)?.score ?? 0) - (model.rank(a)?.score ?? 0))
  return (
    <>
      <BackHeader where={where} live={live} backRef={backRef} onBack={onBack} />
      <h2 className="pop-lh">The pack <span className="pop-lh-side">{model.pack.length} cards · pick score</span></h2>
      <p className="pop-hint">Pick score, 0 to 100: the card’s own quality, plus or minus what your picks need.</p>
      <ol className="pop-rows pop-rows--all" aria-label="Every card in the pack">
        {byScore.map((c, i) => <PopRow key={`${c.grpId}-${i}`} card={c} rank={i + 1} model={model} right={counted ? 'both' : 'pct'} why />)}
      </ol>
    </>
  )
}

/** The finished draft (or a Sealed pool): the land plan for the counted colours. */
function PopDone({ s, model, entitled, live, where, toLab, onComplete, tracks }: { s: DraftState; model: DraftModel; entitled: boolean; live: LiveKind; where: string; toLab: (p: string) => void; onComplete: () => void; tracks: boolean }) {
  const { settings } = useServices()
  const host = useHostWindow()
  const [msg, setMsg] = useState<'' | 'ok' | 'blocked'>('')
  const lands = model.lands
  // Up to three suggested decks once the draft is done; before that (or with too few spells) the plain build in the counted colours.
  const decks = model.decks
  const [tab, setTab] = useState(0)
  const deck: SuggestedDeck | undefined = decks[Math.min(tab, decks.length - 1)]
  const b: Build = deck ?? suggestBuild(model.picks, lands, model.quality, model.buildColours)
  const onLands = (n: number) => settings.set({ limitedLands: clampLands(n) })
  const title = s.sealed ? `Sealed pool: ${model.picks.length} cards` : `Draft complete: ${model.picks.length} cards`
  const basics = MANA_ORDER.filter((c) => b.basics[c]).sort((a, z) => b.basics[z]! - b.basics[a]!)
  const total = basics.reduce((a, c) => a + b.basics[c]!, 0)
  return (
    <>
      <PopHeader where={where} fresh={false} live={live} />
      <div className="pop-done">
        <h1 className="pop-title">{title}</h1>
        {!entitled ? (
          <div className="pop-lock">
            <h2 className="pop-lock-title"><LockIcon />{s.sealed ? `Sealed pool help is part of ${PLAN_NAMES.pro}` : `Your suggested 40 is part of ${PLAN_NAMES.pro}`}</h2>
            <p>{s.sealed ? `${PLAN_NAMES.pro} ranks your pool and suggests the 40.` : 'Land count, the basics split and Copy for Arena.'}</p>
            <button type="button" className="pop-link" onClick={() => toLab('/app/plans')}>See {PLAN_NAMES.pro}</button>
          </div>
        ) : (
          <>
            {decks.length > 1 && (
              <div className="pop-tabs" role="tablist" aria-label="Suggested decks">
                {decks.map((d, i) => (
                  <button key={d.title} type="button" role="tab" id={`pop-deck-tab-${i}`} aria-selected={deck === d} className="pop-tab" onClick={() => setTab(i)}>{i === 0 ? 'Best' : `Option ${i + 1}`} · {d.title}</button>
                ))}
              </div>
            )}
            {deck ? (
              <p className="pop-meta"><strong className="pop-deck-name">{deck.name}</strong> · {deck.why.replace(/^[WUBRG]+: /, '')}</p>
            ) : (
              <p className="pop-meta">
                {colourLetters(b.colors)}{b.colors.length ? ' ' : ''}{s.sealed ? 'from your pool' : `from ${model.colours.counted} counted picks`} · {b.playables} playables for {b.needed} slots{b.short ? ` · ${b.short} short` : ''}
              </p>
            )}
            <div className="pop-landctl" role="group" aria-label="Lands in your build">
              <button type="button" aria-label="Fewer lands" disabled={lands <= MIN_LANDS} onClick={() => onLands(lands - 1)}>−</button>
              <output aria-live="polite"><span className="pop-mono">{lands}</span> lands · <span className="pop-mono">{b.needed}</span> spells</output>
              <button type="button" aria-label="More lands" disabled={lands >= MAX_LANDS} onClick={() => onLands(lands + 1)}>+</button>
              {lands !== DEFAULT_LANDS && <button type="button" className="pop-link" onClick={() => onLands(DEFAULT_LANDS)}>Back to 17</button>}
            </div>
            {total > 0 && (
              <div className="pop-split" role="img" aria-label={basics.map((c) => `${b.basics[c]} ${BASIC_NAME[c]}`).join(', ')}>
                {basics.map((c) => {
                  const k = b.basics[c]!
                  return <div key={c} className={`pop-split--${c}`} style={{ flexGrow: k }} aria-hidden="true">{k / total < 0.34 ? k : `${k} ${BASIC_NAME[c]}`}</div>
                })}
              </div>
            )}
            <div className="pop-reg pop-done-curve">
              <h2 className="pop-lh">Your {b.spells.length} by mana value</h2>
              <PopCurve cards={b.spells} label="Your spells by mana value" tall />
            </div>
            <div className="pop-act">
              <button type="button" className="pop-btn-brass" onClick={async () => setMsg((await copyText(buildToArena(b), host.navigator?.clipboard)) ? 'ok' : 'blocked')}>Copy for Arena</button>
              <span role="status" className="pop-meta">
                {msg === 'ok' && <><span className="pop-reg">Copied: in Arena, import it into your deck.</span><span className="pop-cmp">Copied.</span></>}
                {msg === 'blocked' && 'Copy was blocked here.'}
              </span>
            </div>
            {deck?.landHint && <p className="pop-hint">{deck.landHint}</p>}
            <button type="button" className="pop-link" onClick={() => toLab('/app/overlay')}>Open the full build in the Lab</button>
            {/* Built it in Arena: on to the event's games (live: "Complete: start tracking games"). */}
            <button type="button" className="pop-btn-line" onClick={onComplete}>{tracks ? 'Complete: start tracking games' : 'Complete'}</button>
            {!tracks && <p className="pop-hint">{CLOSES_AT_MATCH}</p>}
            {deck && (
              <>
                <dl className="pop-plan">
                  {deck.synopsis.map(([head, text]) => (
                    <div key={head}><dt>{head}</dt><dd>{text}</dd></div>
                  ))}
                </dl>
                {deck.sideboard.length > 0 && (
                  <div className="pop-side">
                    <h2 className="pop-lh">Sideboard picks</h2>
                    <p className="pop-meta">{sideboardLine(deck)}</p>
                  </div>
                )}
              </>
            )}
          </>
        )}
      </div>
    </>
  )
}


/** "2 Salt Road Packbeast · Shock": copies of one card show once, six names at most. */
export function sideboardLine(deck: SuggestedDeck): string {
  const count = new Map<string, number>()
  for (const c of deck.sideboard) count.set(c.name, (count.get(c.name) ?? 0) + 1)
  return [...count].slice(0, 6).map(([n, k]) => (k > 1 ? `${k} ${n}` : n)).join(' · ')
}
