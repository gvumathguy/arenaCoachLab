/** Test helpers for the draft pop-up: a seeded draft log, its cards and a ratings file. */
import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { ReactNode } from 'react'
import { createFakeServices, ServicesProvider, type AppServices } from '../../../core/services/appServices'
import { InMemoryLogSource } from '../../../core/services/logSource'
import { InMemoryCardService } from '../../../core/services/cardService'
import { InMemoryRatingsService } from '../../../core/services/ratingsService'
import type { SetRatings } from '../../../core/draft/ratingsAggregate'
import { PopoutProvider, useAcquireLiveDraft } from './PopoutProvider'

export const EVENT = 'PremierDraft_TST_20260901'
export const line = (o: unknown) => `[UnityCrossThreadLogger]==> Event ${JSON.stringify(o)}`
/** The pack on screen: 0-based pack and pick as Arena writes them. */
export const packLine = (pack: number[], packNumber: number, pickNumber: number, picked: number[]) => line({ EventName: EVENT, DraftPack: pack, PackNumber: packNumber - 1, PickNumber: pickNumber - 1, PickedCards: picked })
export const pickLine = (cardId: number, packNumber: number, pickNumber: number) => line({ EventId: EVENT, PickInfo: { CardId: cardId, PackNumber: packNumber, PickNumber: pickNumber } })
export const doneLine = (picked: number[]) => line({ DraftStatus: 'Completed', PickedCards: picked })

export const CARDS = [
  { grpId: 1, name: 'Ridgeline Charger', colors: ['R'], typeLine: 'Creature — Giant', manaValue: 3, manaCost: '{2}{R}' },
  { grpId: 2, name: 'Gravetide Hex', colors: ['B'], typeLine: 'Instant', manaValue: 2, manaCost: '{1}{B}' },
  { grpId: 3, name: 'Sunlance Recruit', colors: ['W'], typeLine: 'Creature — Soldier', manaValue: 1, manaCost: '{W}' },
  { grpId: 4, name: 'Brightfield Squire', colors: ['W'], typeLine: 'Creature — Knight', manaValue: 2, manaCost: '{1}{W}' },
  { grpId: 5, name: 'Emberglass Wyrm', colors: ['R'], typeLine: 'Creature — Dragon', manaValue: 5, manaCost: '{4}{R}' },
  { grpId: 6, name: 'Iron Golem', colors: [], typeLine: 'Artifact Creature — Golem', manaValue: 4, manaCost: '{4}' },
  { grpId: 7, name: 'Gloomvault Thief', colors: ['B'], typeLine: 'Creature — Rogue', manaValue: 2, manaCost: '{1}{B}' },
  { grpId: 8, name: 'Deepwell Leviathan', colors: ['U'], typeLine: 'Creature — Leviathan', manaValue: 6, manaCost: '{5}{U}' },
] as const

export function ratingsFile(): SetRatings {
  const cards: SetRatings['cards'] = {}
  for (let i = 0; i < 20; i++) cards[`Other ${i}`] = { gih: 0.5 + i / 200 }
  Object.assign(cards, {
    'Deepwell Leviathan': { gih: 0.66 },
    'Gravetide Hex': { gih: 0.64 },
    'Ridgeline Charger': { gih: 0.61 },
    'Brightfield Squire': { gih: 0.586 },
    'Emberglass Wyrm': { gih: 0.569 },
    'Iron Golem': { gih: 0.55 },
    'Sunlance Recruit': { gih: 0.52 },
    'Gloomvault Thief': { gih: 0.48 },
  })
  return { set: 'TST', event: 'PremierDraft', source: '17Lands', sourceUrl: 'https://www.17lands.com/public_datasets', license: 'CC BY 4.0', datasetUpdated: '2026-11-30', builtAt: '2026-12-01', games: 184230, baseline: 0.55, cards }
}

/** Fake services reading `lines` as Player.log (none: no log connected). */
export function popServices(lines: string[] | null, opts: { pro?: boolean; ratings?: boolean } = {}) {
  const logs = new InMemoryLogSource(lines ? [{ name: 'Player.log', text: lines.join('\n') + '\n' }] : [])
  return {
    ...createFakeServices({ pro: opts.pro ?? true }),
    logs,
    cards: new InMemoryCardService(CARDS.map((c) => ({ ...c, colors: [...c.colors] }))),
    ratings: new InMemoryRatingsService(opts.ratings === false ? [] : [ratingsFile()]),
  } satisfies AppServices
}

function Acquire() {
  useAcquireLiveDraft()
  return null
}

/** Renders children inside the services, a router and the pop-out provider, with the shared draft being read. */
export function renderWithDraft(services: AppServices, children: ReactNode) {
  return render(
    <ServicesProvider services={services}>
      <MemoryRouter initialEntries={['/app/overlay']}>
        <PopoutProvider>
          <Acquire />
          {children}
        </PopoutProvider>
      </MemoryRouter>
    </ServicesProvider>,
  )
}
