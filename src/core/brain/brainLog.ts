import { BRAIN_COMMIT, BRAIN_FOOTER, type BrainEntry, type BrainKind, type Verdict } from './entries.ts'

export interface Range { low: number; high: number }
export interface BrainTotals {
  saved: Range
  lost: Range
  /** saved − lost, widest honest range: low = saved.low − lost.high, high = saved.high − lost.low. */
  net: Range
  byVerdict: Record<Verdict, number>
  byKind: Record<BrainKind, number>
}

const sum = (xs: BrainEntry[]): Range => xs.reduce((a, x) => ({ low: a.low + x.minutes.low, high: a.high + x.minutes.high }), { low: 0, high: 0 })

export function totals(entries: BrainEntry[]): BrainTotals {
  const saved = sum(entries.filter((e) => e.verdict === 'helped'))
  const lost = sum(entries.filter((e) => e.verdict === 'conflicted' || e.verdict === 'missing'))
  const byVerdict: Record<Verdict, number> = { helped: 0, conflicted: 0, missing: 0, 'n/a': 0 }
  const byKind: Record<BrainKind, number> = { standards: 0, skill: 0, lesson: 0, template: 0, script: 0, workflow: 0 }
  for (const e of entries) { byVerdict[e.verdict]++; byKind[e.kind]++ }
  return { saved, lost, net: { low: saved.low - lost.high, high: saved.high - lost.low }, byVerdict, byKind }
}

export const fmtRange = (r: Range) => (r.low === r.high ? `${r.low} min` : `${r.low}–${r.high} min`)
const cell = (s: string) => s.replace(/\|/g, '\\|')

/** docs/BRAIN_LOG.md, generated. */
export function renderMarkdown(entries: BrainEntry[]): string {
  const t = totals(entries)
  const sign = (e: BrainEntry) => (e.verdict === 'helped' ? 'saved' : e.verdict === 'n/a' ? '' : 'lost')
  const rows = entries.map((e) =>
    `| ${e.n} | ${cell(e.when)} | ${cell(e.part)} | ${cell(e.what)} | ${e.verdict} | ${cell(e.change)} | ${e.verdict === 'n/a' ? '—' : `${fmtRange(e.minutes)} ${sign(e)}`} | ${cell(e.basis)} |`)
  return [
    '# sssBrain log',
    '',
    '<!-- Generated from src/core/brain/entries.ts by `npm run brain-log`. Edit the entries, not this file. -->',
    '',
    `Every point where the SSS brain (sssBrain @ ${BRAIN_COMMIT}) came into play while`,
    'building the Lab. Verdicts: **helped**, **conflicted**, **missing**, **n/a**.',
    '',
    '**Time figures are estimates, not measurements.** Nothing timed the work; each',
    'figure is a judgment, explained in its Basis column.',
    '',
    `Estimated: **${fmtRange(t.saved)} saved**, **${fmtRange(t.lost)} lost**, net **${fmtRange(t.net)}** across ${entries.length} entries`,
    `(${t.byVerdict.helped} helped, ${t.byVerdict.conflicted} conflicted, ${t.byVerdict.missing} missing).`,
    '',
    '| # | When | Brain part | What happened | Verdict | Proposed change | Estimate | Basis |',
    '|---|---|---|---|---|---|---|---|',
    ...rows,
    '',
    BRAIN_FOOTER,
    '',
  ].join('\n')
}
