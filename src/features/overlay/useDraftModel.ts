import { useCallback, useEffect, useMemo } from 'react'
import type { DraftState } from '../../core/log/draftLog'
import { cardType } from '../../core/cards/cardInfo'
import { useCardFacts, useCards, useDraftMarks, useRatings, useServices, useSettings } from '../../core/services/appServices'
import { DEFAULT_LANDS, clampLands, mainColors, type PoolCard } from '../../core/draft/landPlan'
import {
  DEFAULT_PACK_SIZE,
  classifyPicks,
  defaultCounted,
  draftKey,
  gradeOf,
  gradeScale,
  packLists,
  packSizeFrom,
  pickPosition,
  ratingFor,
  yourColours,
  type Grade,
  type PickStatus,
} from '../../core/draft/draftPicks'
import type { CardRating } from '../../core/draft/ratingsAggregate'
import type { CardFacts } from '../../core/draft/cardFacts'
import { baseScore, pickContext, rankPicks, ratingsMean, type PickRank } from '../../core/draft/pickScore'
import { buildDecks } from '../../core/draft/deckBuilder'
import { CUBE_PREFIX } from '../../core/draft/setConfidence'

/** Builds a card for the draft from its grpId, as the page and the pop-up both do. */
export function usePoolCard() {
  const cards = useCards()
  return useCallback((grpId: number): PoolCard => {
    const c = cards.byId(grpId)
    return { grpId, name: c?.name ?? `Card #${grpId}`, colors: c?.colors ?? [], manaValue: c?.manaValue, manaCost: c?.manaCost, type: cardType(c?.typeLine), typeLine: c?.typeLine }
  }, [cards])
}

export interface PickRow {
  index: number
  card: PoolCard
  status: PickStatus
  /** Pack and pick (null in Sealed). */
  pos: { pack: number; pick: number } | null
}

/**
 * Everything the overlay shows about a draft, worked out once so the page and
 * the pop-up never disagree: cards, ratings and grades, which picks count,
 * your colours, the two lists, each card's pick score, the suggested decks (once complete),
 * and the set-aside toggle.
 */
export function useDraftModel(s: DraftState | null) {
  const cards = useCards()
  const { draftMarks } = useServices()
  const info = usePoolCard()
  const settings = useSettings()
  // The log didn't say which set (a cube, an event Arena names its own way): the one picked under "Choose your set".
  const chosen = settings.overlaySet && !settings.overlaySet.startsWith(CUBE_PREFIX) ? settings.overlaySet : undefined
  const setCode = s ? (s.setCode ?? chosen) : undefined
  const ratings = useRatings(setCode)
  // Card facts download only while there is a draft to judge (this runs on every page, for the usage count).
  const factsService = useCardFacts(!!s)
  const lands = clampLands(settings.limitedLands ?? DEFAULT_LANDS)
  const scale = useMemo(() => gradeScale(ratings), [ratings])
  const key = s ? draftKey(s) : null
  const record = useDraftMarks(key)

  // Cards the bundled list doesn't know yet (the newest set): look them up so names and costs show.
  const unknownKey = s ? [...new Set([...s.pack, ...s.picked].filter((id) => !cards.byId(id)))].join(',') : ''
  useEffect(() => {
    if (unknownKey) void cards.resolve(unknownKey.split(',').map(Number))
  }, [unknownKey, cards])

  // The pack size from what's on screen (pack 1, or worked out from later packs); saved with the marks.
  const seenSize = s ? packSizeFrom(s) : null
  useEffect(() => {
    if (key && seenSize) draftMarks.setPackSize(key, seenSize)
  }, [key, seenSize, draftMarks])

  const rating = useCallback((c: PoolCard): CardRating | undefined => ratingFor(ratings, c.name), [ratings])
  const factsOf = useCallback((c: PoolCard): CardFacts | undefined => factsService.facts(c.name), [factsService])
  // A card's own quality on the win-rate scale: its 17Lands win rate, or an estimate from card facts.
  const base = useMemo(() => {
    const seen = new Map<string, { score: number; estimate: boolean }>()
    return (c: PoolCard) => {
      const k = `${c.grpId}|${c.name}|${c.manaValue}|${c.type}|${c.colors.join('')}`
      let b = seen.get(k)
      if (!b) seen.set(k, (b = baseScore(c, ratings, factsOf(c))))
      return b
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ratings, factsOf, factsService.version()])
  /** Score points for the lists (one per percentage point of win rate). */
  const quality = useCallback((c: PoolCard) => (base(c).score - 0.55) * 100, [base])
  const grade = useCallback((c: PoolCard): Grade | null => gradeOf(rating(c), scale), [rating, scale])
  /** The set has win rates: the ranking rests on real games. Otherwise it is an estimate. */
  const hasWinRates = scale != null || (!!ratings && Object.values(ratings.cards).some((r) => r.gih != null))

  const packSize = record?.packSize ?? seenSize ?? DEFAULT_PACK_SIZE
  const picks = (s?.picked ?? []).map(info)
  const statuses = classifyPicks(picks, { marks: record?.marks ?? {}, packSize }, rating, scale, !!s?.sealed)
  const rows: PickRow[] = picks.map((card, index) => ({ index, card, status: statuses[index], pos: s?.sealed ? null : pickPosition(index, packSize) }))
  const colours = yourColours(rows, quality)
  const counted = rows.filter((r) => r.status === 'counted').map((r) => r.card)
  const pack = (s?.pack ?? []).map(info)

  // The pick score: card quality and what the counted picks need (curve, creatures, removal, synergy).
  const rankInputs = { base: (c: PoolCard) => base(c).score, estimate: (c: PoolCard) => base(c).estimate, facts: factsOf, colours: colours.colours, taken: picks.length }
  const ranked: PickRank[] = rankPicks(pack, counted, rankInputs)
  const byId = new Map(ranked.map((r) => [r.card.grpId, r]))
  const rank = (c: Pick<PoolCard, 'grpId'>): PickRank | undefined => byId.get(c.grpId)
  const context = pickContext(counted, factsOf, { colours: colours.colours, taken: picks.length })

  // Best overall: card quality alone. Best in your colours: the pick score among the cards your colours can play.
  const byQuality = packLists(pack, colours.colours, quality, lands, { rated: true, counted })
  const lists = { ...byQuality, inColours: [...byQuality.inColours].sort((a, b) => (rank(b)?.score ?? 0) - (rank(a)?.score ?? 0)) }
  /** Colours for the build: the counted picks' main colours (the whole pool's when nothing counts). */
  const buildColours = mainColors(counted)

  // Up to three suggested decks once the draft is done (or the Sealed pool is in), as live: mid-draft a
  // pool spread over every colour makes no castable deck, so the plain build in your counted colours shows.
  const pickedKey = (s?.picked ?? []).join(',')
  const complete = !!s?.complete
  const decks = useMemo(
    () => (complete ? buildDecks(picks, { rated: (c) => base(c).score, mean: ratingsMean(ratings), facts: factsOf, lands }) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [complete, pickedKey, base, ratings, factsOf, lands, cards.version()],
  )

  /** Set aside a counted pick, or count a set-aside or late one (back to the default deletes the mark). */
  const toggle = (index: number) => {
    const row = rows[index]
    if (!key || !row || s?.sealed) return
    const byDefault = defaultCounted(row.pos, rating(row.card), scale)
    if (row.status === 'counted') draftMarks.setMark(key, index, row.card.grpId, 'aside')
    else draftMarks.setMark(key, index, row.card.grpId, byDefault ? null : 'count')
  }

  return { setCode, ratings, scale, lands, rating, quality, grade, picks, rows, colours, counted, pack, lists, buildColours, toggle, packSize, ranked, rank, context, decks, hasWinRates, estimated: !hasWinRates, factsOf, key }
}

export type DraftModel = ReturnType<typeof useDraftModel>
