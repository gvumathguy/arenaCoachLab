import { act, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

it('the overlay needs the Limited Overlay plan, then asks for the log', async () => {
  const { services } = renderApp('/app/overlay')
  expect(await screen.findByRole('link', { name: 'See plans' })).toBeInTheDocument()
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
