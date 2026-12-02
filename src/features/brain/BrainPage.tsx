import type { ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useSessionState } from '../../hooks/useSessionState'
import { fmtRange, totals, type Range } from '../../core/brain/brainLog'
import { BRAIN_COMMIT, type BrainEntry, type BrainKind, type Verdict } from '../../core/brain/entries'
import { useServices } from '../../core/services/appServices'
import '../../components/chip.css'
import './brain.css'

const KIND_LABEL: Record<BrainKind, string> = { standards: 'Standards', skill: 'Skills', lesson: 'Lessons', template: 'Templates', script: 'Scripts', workflow: 'Workflows' }
const VERDICTS: Verdict[] = ['helped', 'conflicted', 'missing']
const isVerdictFilter = (v: unknown): v is Verdict | 'all' => v === 'all' || VERDICTS.includes(v as Verdict)

const sumBy = (xs: BrainEntry[], pred: (e: BrainEntry) => boolean): Range =>
  xs.filter(pred).reduce((a, e) => ({ low: a.low + e.minutes.low, high: a.high + e.minutes.high }), { low: 0, high: 0 })

export function BrainPage() {
  const entries = useServices().brain.entries()
  const t = totals(entries)
  const [verdict, setVerdict] = useSessionState<Verdict | 'all'>('acl-brain-verdict', 'all', isVerdictFilter)
  const shown = verdict === 'all' ? entries : entries.filter((e) => e.verdict === verdict)

  const kinds = (Object.keys(KIND_LABEL) as BrainKind[]).filter((k) => t.byKind[k] > 0).map((k) => ({
    kind: k,
    saved: sumBy(entries, (e) => e.kind === k && e.verdict === 'helped'),
    lost: sumBy(entries, (e) => e.kind === k && (e.verdict === 'conflicted' || e.verdict === 'missing')),
  }))
  const scale = Math.max(1, ...kinds.flatMap((k) => [k.saved.high, k.lost.high]))

  return (
    <section className="container brain">
      <header className="brain__head">
        <h1>Brain</h1>
        <p className="brain__sub">sssBrain @ {BRAIN_COMMIT} · {entries.length} entries</p>
        <p className="brain__lede">What the SSS team brain did while the Lab was built: what it helped with, where it got in the way, and what it was missing.</p>
        <p className="brain__notice" role="note">
          <strong>Estimates, not measurements.</strong> Nothing timed the work. Each figure is a judgment, and its reason sits beside it.
        </p>
      </header>

      <div className="brain__tiles">
        <div className="tile">
          <p className="tile__lbl">Time saved <span className="est">estimate</span></p>
          <p className="tile__num num" data-testid="brain-saved">{fmtRange(t.saved)}</p>
          <p className="tile__sub">{t.byVerdict.helped} times it helped</p>
        </div>
        <div className="tile">
          <p className="tile__lbl">Time lost <span className="est">estimate</span></p>
          <p className="tile__num num" data-testid="brain-lost">{fmtRange(t.lost)}</p>
          <p className="tile__sub">{t.byVerdict.conflicted} conflicts, {t.byVerdict.missing} gaps</p>
        </div>
        <div className="tile tile--net">
          <p className="tile__lbl">Net <span className="est">estimate</span></p>
          <p className="tile__num num" data-testid="brain-net">{fmtRange(t.net)}</p>
          <p className="tile__sub">saved minus lost, widest range</p>
        </div>
      </div>

      <div className="panel-card">
        <h2 className="panel-card__h">Time by brain part <span className="est">estimates</span></h2>
        <div className="kinds" role="table" aria-label="Estimated minutes saved and lost by brain part">
          <div className="kinds__row kinds__row--head" role="row">
            <span role="columnheader">Part</span><span role="columnheader">Saved</span><span role="columnheader">Lost</span>
          </div>
          {kinds.map((k) => (
            <div className="kinds__row" role="row" key={k.kind}>
              <span role="cell" className="kinds__name">{KIND_LABEL[k.kind]}</span>
              <RangeBar range={k.saved} scale={scale} tone="saved" />
              <RangeBar range={k.lost} scale={scale} tone="lost" />
            </div>
          ))}
        </div>
        <p className="kinds__key"><span className="key key--solid" /> low estimate <span className="key key--soft" /> up to the high estimate</p>
      </div>

      <div className="brain__filter" role="group" aria-label="Filter entries">
        {(['all', ...VERDICTS] as const).map((v) => (
          <button key={v} type="button" className={`chip ${verdict === v ? 'is-on' : ''}`} aria-pressed={verdict === v} onClick={() => setVerdict(v)}>
            {v === 'all' ? 'All' : v[0].toUpperCase() + v.slice(1)} <span className="num">{v === 'all' ? entries.length : t.byVerdict[v]}</span>
          </button>
        ))}
      </div>

      <ol className="entries" aria-label="Brain entries">
        <AnimatePresence initial={false} mode="popLayout">
          {shown.map((e) => (
            <motion.li key={e.n} layout className={`entry entry--${e.verdict.replace('/', '')}`}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
              <div className="entry__top">
                <span className="entry__n num">#{e.n}</span>
                <span className={`verdict verdict--${e.verdict.replace('/', '')}`}>{e.verdict}</span>
                <span className="entry__part">{richText(e.part)}</span>
                <span className="entry__when">{e.when}</span>
              </div>
              <p className="entry__what">{richText(e.what)}</p>
              {e.verdict !== 'n/a' && (
                <p className="entry__est">
                  <strong className="num">{fmtRange(e.minutes)} {e.verdict === 'helped' ? 'saved' : 'lost'}</strong> <span className="est">estimate</span>
                  <span className="entry__basis">{e.basis}</span>
                </p>
              )}
              {e.change !== '—' && <p className="entry__change"><span>Proposed change:</span> {richText(e.change)}</p>}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
    </section>
  )
}

/** Entry text: code ticks dropped, markdown links turned into real links (the same data feeds docs/BRAIN_LOG.md). */
function richText(s: string): ReactNode[] {
  const parts: ReactNode[] = []
  const re = /\[([^\]]+)\]\((https?:[^)\s]+)\)/g
  let last = 0
  for (let m = re.exec(s); m; m = re.exec(s)) {
    parts.push(s.slice(last, m.index).replace(/`/g, ''))
    parts.push(<a key={m.index} href={m[2]} target="_blank" rel="noopener noreferrer">{m[1]}</a>)
    last = m.index + m[0].length
  }
  parts.push(s.slice(last).replace(/`/g, ''))
  return parts
}

function RangeBar({ range, scale, tone }: { range: Range; scale: number; tone: 'saved' | 'lost' }) {
  return (
    <span role="cell" className={`rbar rbar--${tone}`} title={`${fmtRange(range)} (estimate)`}>
      <span className="rbar__track">
        <span className="rbar__soft" style={{ width: `${(range.high / scale) * 100}%` }} />
        <span className="rbar__solid" style={{ width: `${(range.low / scale) * 100}%` }} />
      </span>
      <span className="rbar__val num">{range.high === 0 ? '—' : fmtRange(range)}</span>
    </span>
  )
}
