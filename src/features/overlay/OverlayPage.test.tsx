import { act, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

it('the overlay is free on first picks (Pro on every pick) and asks for the log', async () => {
  const { services } = renderApp('/app/overlay')
  expect(await screen.findByText('Free: the overlay ranks the first pick of each pack')).toBeInTheDocument()
  expect(screen.getByText(/Connect the MTGA folder so the overlay can follow the log/)).toBeInTheDocument()
  await act(async () => {
    services.auth.continueAsGuest()
    await services.billing.purchase('mtgac_limited_overlay_monthly')
  })
  expect(await screen.findByText(/Connect the MTGA folder so the overlay can follow the log/)).toBeInTheDocument()
})

it('the land count starts at 17, changes the build, and is remembered', async () => {
  const { InMemoryLogSource } = await import('../../core/services/logSource')
  const { InMemoryCardService } = await import('../../core/services/cardService')
  const { createFakeServices } = await import('../../core/services/appServices')
  const userEvent = (await import('@testing-library/user-event')).default
  const line = (o: unknown) => `[UnityCrossThreadLogger]==> Event ${JSON.stringify(o)}`
  const text = [
    line({ EventName: 'QuickDraft_DSK_1', DraftPack: [3, 4], PackNumber: 0, PickNumber: 2, PickedCards: [1, 2] }),
  ].join('\n') + '\n'
  const services = {
    ...createFakeServices(),
    logs: new InMemoryLogSource([{ name: 'Player.log', text }]),
    cards: new InMemoryCardService([
      { grpId: 1, name: 'Shock', colors: ['R'], typeLine: 'Instant', manaValue: 1, manaCost: '{R}' },
      { grpId: 2, name: 'Grizzly Bears', colors: ['G'], typeLine: 'Creature — Bear', manaValue: 2, manaCost: '{1}{G}' },
      { grpId: 3, name: 'Hill Giant', colors: ['R'], typeLine: 'Creature — Giant', manaValue: 4, manaCost: '{3}{R}' },
      { grpId: 4, name: 'Llanowar Elves', colors: ['G'], typeLine: 'Creature — Elf', manaValue: 1, manaCost: '{G}' },
    ]),
  }
  renderApp('/app/overlay', services)
  await act(async () => {
    services.auth.continueAsGuest()
    await services.billing.purchase('mtgac_limited_overlay_monthly')
  })
  const out = await screen.findByText((_, el) => el?.tagName === 'OUTPUT')
  expect(out).toHaveTextContent('17 lands · 23 spells')
  expect(screen.getByText((_, el) => el?.tagName === 'P' && /2 playables for 23 slots · 21 short/.test(el.textContent ?? ''))).toHaveTextContent(/In (Red-Green|Green-Red)/)
  expect(screen.getByRole('list', { name: 'Suggested spells' })).toHaveTextContent('Shock')
  await userEvent.click(screen.getByRole('button', { name: 'More lands' }))
  expect(out).toHaveTextContent('18 lands · 22 spells')
  expect(services.settings.get().limitedLands).toBe(18)
  await userEvent.click(screen.getByRole('button', { name: 'Back to 17' }))
  expect(out).toHaveTextContent('17 lands · 23 spells')
})

it('ranks the pack by 17Lands win rate when drawn and credits 17Lands at the top', async () => {
  const { InMemoryLogSource } = await import('../../core/services/logSource')
  const { InMemoryCardService } = await import('../../core/services/cardService')
  const { InMemoryRatingsService } = await import('../../core/services/ratingsService')
  const { createFakeServices } = await import('../../core/services/appServices')
  const line = (o: unknown) => `[UnityCrossThreadLogger]==> Event ${JSON.stringify(o)}`
  const services = {
    ...createFakeServices(),
    logs: new InMemoryLogSource([{ name: 'Player.log', text: line({ EventName: 'PremierDraft_FRA_20260901', DraftPack: [1, 2], PackNumber: 0, PickNumber: 0 }) + '\n' }]),
    cards: new InMemoryCardService([
      { grpId: 1, name: 'Filler Bear', colors: ['G'], typeLine: 'Creature — Bear', manaValue: 3, manaCost: '{2}{G}' },
      { grpId: 2, name: 'Ajani Unrelenting', colors: ['W'], typeLine: 'Legendary Planeswalker — Ajani', manaValue: 5, manaCost: '{3}{W}{W}' },
    ]),
    ratings: new InMemoryRatingsService([{ set: 'FRA', event: 'PremierDraft', source: '17Lands', sourceUrl: 'https://www.17lands.com/public_datasets', license: 'CC BY 4.0', datasetUpdated: '2026-10-17', builtAt: '2026-12-01', games: 431627, baseline: 0.551, cards: { 'Ajani Unrelenting': { gih: 0.734, gihGames: 5000 }, 'Filler Bear': { gih: 0.52, gihGames: 9000 } } }]),
  }
  renderApp('/app/overlay', services)
  await act(async () => {
    services.auth.continueAsGuest()
    await services.billing.purchase('mtgac_limited_overlay_monthly')
  })
  const list = await screen.findByRole('list', { name: 'Pack, best first' })
  const rows = list.querySelectorAll('li')
  expect(rows[0]).toHaveTextContent('Ajani Unrelenting')
  expect(rows[0]).toHaveTextContent('73.4% when drawn')
  expect(screen.getByRole('link', { name: '17Lands' })).toHaveAttribute('href', 'https://www.17lands.com/public_datasets')
  expect(screen.getByText(/431,627 games/)).toBeInTheDocument()
})

it('the page counts colours like the pop-up: a set-aside pick leaves the picks line and the build', async () => {
  const { packLine, popServices, EVENT } = await import('./popout/popTestKit')
  // Picks: Ridgeline Charger (R), Sunlance Recruit (W); the red pick is set aside.
  const services = popServices([packLine([2, 5], 1, 3, [1, 3])])
  services.draftMarks.setMark(`${EVENT}#1`, 0, 1, 'aside')
  renderApp('/app/overlay', services)
  expect(await screen.findByText('Your colours: W 1 · not counted 1')).toBeInTheDocument()
  expect(screen.getByText((_, el) => el?.tagName === 'P' && /^In White:/.test(el.textContent ?? ''))).toBeInTheDocument()
  await act(async () => services.draftMarks.setMark(`${EVENT}#1`, 0, 1, null))
  expect(await screen.findByText('Your colours: R 1 · W 1')).toBeInTheDocument()
})
