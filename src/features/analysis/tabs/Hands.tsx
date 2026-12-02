import { hands } from '../../../core/analysis/hands'
import { hasHand } from '../../../core/analysis/util'
import type { MatchResult } from '../../../core/models'
import { Kpis, pct, Rate, Section, Table } from '../parts'

const MANA = { normal: 'Normal', screw: 'Screw: missed 2+ land drops by turn 4', flood: 'Flood: lands piled up late', both: 'Screw and flood' }

export function Hands({ games }: { games: MatchResult[] }) {
  const h = hands(games)
  const kept7 = h.byKept.find((k) => k.kept === 7 && k.onPlay === null)
  // Games with a kept hand (one conceded at the mulligan prompt has none).
  const withHand = games.filter(hasHand)
  const mull = withHand.filter((g) => (g.keptCards ?? 7) < 7)
  const avgLands = withHand.length ? withHand.reduce((n, g) => n + (g.landsInOpener ?? 0), 0) / withHand.length : null
  const sf = (k: 'screw' | 'flood') => h.screwFlood.find((x) => x.kind === k)!.share
  return (
    <>
      <Kpis items={[
        { lbl: 'Keep rate', val: pct(withHand.length ? (kept7?.games ?? 0) / withHand.length : null), sub: 'kept 7' },
        { lbl: 'After a mulligan', val: pct(mull.length ? mull.filter((g) => g.won).length / mull.length : null), sub: `${mull.length} games` },
        { lbl: 'Lands in opener', val: avgLands == null ? '—' : avgLands.toFixed(1), sub: 'on average' },
        { lbl: 'Screw / flood', val: `${pct(sf('screw'))} / ${pct(sf('flood'))}`, sub: 'of games' },
      ]} />
      <Section title="Opening hands" sub="Win rate by lands in the hand you kept.">
        <Table label="Opening hands" head={['Lands in hand', 'Games', 'Win %']} rows={h.byLands.map((x) => [x.lands, <span className="num">{x.games}</span>, <Rate r={x.winRate} />])} />
      </Section>
      <Section title="Mulligans">
        <Table label="Mulligans" head={['Hand', 'When', 'Games', 'Win %']}
          rows={h.byKept.map((k) => [k.kept === 5 ? 'Kept 5 or fewer' : `Kept ${k.kept}`, k.onPlay === null ? 'All' : k.onPlay ? 'On the play' : 'On the draw', <span className="num">{k.games}</span>, <Rate r={k.winRate} />])} />
      </Section>
      <Section title="Mana screw and flood">
        <Table label="Mana screw and flood" head={['Mana', 'Games', 'Share', 'Win %']}
          rows={h.screwFlood.map((x) => [MANA[x.kind], <span className="num">{x.games}</span>, <span className="num">{pct(x.share)}</span>, <Rate r={x.winRate} />])} />
      </Section>
    </>
  )
}
