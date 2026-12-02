import { useCallback, useEffect, useMemo } from 'react'
import type { DraftState } from '../../core/log/draftLog'
import { cardType } from '../../core/cards/cardInfo'
import { useCards, useDraftMarks, useRatings, useServices, useSettings } from '../../core/services/appServices'
import { cardQuality } from '../../core/services/ratingsService'
import { DEFAULT_LANDS, clampLands, mainColors, type PoolCard } from '../../core/draft/landPlan'
import {
  DEFAULT_PACK_SIZE,
  classifyPicks,
  defaultCounted,
  draftKey,
  gradeOf,
  gradeScale,
  packLists,
  pickPosition,
  ratingFor,
  yourColours,
  type Grade,
  type PickStatus,
} from '../../core/draft/draftPicks'
import type { CardRating } from '../../core/draft/ratingsAggregate'

/** Builds a card for the draft from its grpId, as the page and the pop-up both do. */
export function usePoolCard() {
  const cards = useCards()
  return useCallback((grpId: number): PoolCard => {
    const c = cards.byId(grpId)
    return { grpId, name: c?.name ?? `Card #${grpId}`, colors: c?.colors ?? [], manaValue: c?.manaValue, manaCost: c?.manaCost, type: cardType(c?.typeLine) }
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
 * your colours, the two lists, and the set-aside toggle.
 */
export function useDraftModel(s: DraftState | null) {
  const cards = useCards()
  const { draftMarks } = useServices()
  const info = usePoolCard()
  const ratings = useRatings(s?.setCode)
  const lands = clampLands(useSettings().limitedLands ?? DEFAULT_LANDS)
  const scale = useMemo(() => gradeScale(ratings), [ratings])
  const key = s ? draftKey(s) : null
  const record = useDraftMarks(key)

  // Cards the bundled list doesn't know yet (the newest set): look them up so names and costs show.
  const unknownKey = s ? [...new Set([...s.pack, ...s.picked].filter((id) => !cards.byId(id)))].join(',') : ''
  useEffect(() => {
    if (unknownKey) void cards.resolve(unknownKey.split(',').map(Number))
  }, [unknownKey, cards])

  // The pack size: in pack 1, the cards left plus the picks made (seen on any pick with a pack on screen).
  const seenSize = s && !s.sealed && s.packNumber === 1 && s.pack.length ? s.pack.length + s.pickNumber - 1 : null
  useEffect(() => {
    if (key && seenSize) draftMarks.setPackSize(key, seenSize)
  }, [key, seenSize, draftMarks])

  const rating = useCallback((c: PoolCard): CardRating | undefined => ratingFor(ratings, c.name), [ratings])
  const quality = useCallback((c: PoolCard) => cardQuality(rating(c), ratings?.baseline), [rating, ratings])
  const grade = useCallback((c: PoolCard): Grade | null => gradeOf(rating(c), scale), [rating, scale])

  const packSize = record?.packSize ?? seenSize ?? DEFAULT_PACK_SIZE
  const picks = (s?.picked ?? []).map(info)
  const statuses = classifyPicks(picks, { marks: record?.marks ?? {}, packSize }, rating, scale, !!s?.sealed)
  const rows: PickRow[] = picks.map((card, index) => ({ index, card, status: statuses[index], pos: s?.sealed ? null : pickPosition(index, packSize) }))
  const colours = yourColours(rows, quality)
  const counted = rows.filter((r) => r.status === 'counted').map((r) => r.card)
  const pack = (s?.pack ?? []).map(info)
  const lists = packLists(pack, colours.colours, quality, lands, { rated: !!ratings, counted })
  /** Colours for the build: the counted picks' main colours (the whole pool's when nothing counts). */
  const buildColours = mainColors(counted)

  /** Set aside a counted pick, or count a set-aside or late one (back to the default deletes the mark). */
  const toggle = (index: number) => {
    const row = rows[index]
    if (!key || !row || s?.sealed) return
    const byDefault = defaultCounted(row.pos, rating(row.card), scale)
    if (row.status === 'counted') draftMarks.setMark(key, index, row.card.grpId, 'aside')
    else draftMarks.setMark(key, index, row.card.grpId, byDefault ? null : 'count')
  }

  return { ratings, scale, lands, rating, quality, grade, picks, rows, colours, counted, pack, lists, buildColours, toggle, packSize }
}

export type DraftModel = ReturnType<typeof useDraftModel>
