/**
 * The format pages on a real player's data: games synced from a Player.log in Arena's shape
 * (core/log/fixtures/realPlayer), not the demo fixtures.
 */
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { FIXTURE_COMMANDERS, FIXTURE_RUNS } from '../core/fixtures'
import { realPlayerLog } from '../core/log/fixtures/realPlayer'
import { playerServices } from '../test/playerServices'
import { renderApp } from '../test/renderApp'

afterEach(() => localStorage.clear())

const open = (path: string) => renderApp(path, playerServices(realPlayerLog().imported()))
const items = (list: HTMLElement) => within(list).getAllByRole('listitem')
/** The page header (title, subtitle with the counts). */
const head = () => document.querySelector<HTMLElement>('.phead')!

describe('Limited, on the player’s own games', () => {
  it('lists the runs worked out from the games, newest first', async () => {
    open('/app/limited')
    const runs = items(await screen.findByRole('list', { name: 'Runs' }))
    expect(runs).toHaveLength(5)
    expect(runs[0]).toHaveTextContent(/DSK/)
    expect(runs[0]).toHaveTextContent(/Premier Draft/)
    expect(runs[0]).toHaveTextContent('2–0')
    expect(runs[0]).toHaveTextContent(/in progress/i)
    expect(runs[1]).toHaveTextContent(/Traditional Draft/)
    expect(runs[1]).toHaveTextContent('3–0')
    expect(runs[2]).toHaveTextContent('1–1')
    expect(runs[2]).toHaveTextContent(/ended early/i)
    expect(runs[3]).toHaveTextContent(/Quick Draft/)
    expect(runs[3]).toHaveTextContent('1–3')
    expect(runs[4]).toHaveTextContent('7–2')
    expect(screen.getAllByText('Trophy')).toHaveLength(2)
    expect(head()).toHaveTextContent(/5 runs, 24 games/)
  })

  it('counts finished runs, average wins and trophies, and shows no prize the log doesn’t give', async () => {
    open('/app/limited')
    await screen.findByRole('list', { name: 'Runs' })
    const tile = (label: string) => screen.getByText(label).closest('div')!
    // Over: 7–2, 1–3, 1–1 (left unfinished) and 3–0.
    expect(tile('Finished runs')).toHaveTextContent('4')
    expect(tile('Average wins')).toHaveTextContent('3.0')
    expect(tile('Trophies')).toHaveTextContent('2')
    expect(screen.queryByText(/gems/i)).not.toBeInTheDocument()
  })

  it('a run opens its page: record, event, deck and games', async () => {
    open('/app/limited')
    const runs = items(await screen.findByRole('list', { name: 'Runs' }))
    await userEvent.click(within(runs[4]).getByRole('link'))
    const h1 = await screen.findByRole('heading', { level: 1, name: /7–2/ })
    expect(h1.closest('.phead')).toHaveTextContent(/Premier Draft · DSK/)
    expect(screen.getByText(/40 cards/)).toBeInTheDocument()
    expect(screen.getByText(/Deck draft-1/)).toBeInTheDocument()
    expect(items(screen.getByRole('list', { name: /run games/i }))).toHaveLength(9)
    expect(screen.getByLabelText('7 wins of 7, 2 losses of 3')).toBeInTheDocument()
    // Runs come from games, which hold no picks: no empty Picks panel.
    expect(screen.queryByRole('heading', { name: 'Picks' })).not.toBeInTheDocument()
  })

  it('a Traditional Draft run shows its three matches and every game', async () => {
    const s = playerServices(realPlayerLog().imported())
    const run = s.decks.listRuns().find((r) => r.deckId === 'trad-1')!
    renderApp(`/app/limited/${run.id}`, s)
    expect(await screen.findByRole('heading', { level: 1, name: /3–0/ })).toBeInTheDocument()
    expect(screen.getByLabelText('3 wins of 3, 0 losses of 3')).toBeInTheDocument()
    expect(items(screen.getByRole('list', { name: /run games/i }))).toHaveLength(7)
  })

  it('a run still going says so', async () => {
    const s = playerServices(realPlayerLog().imported())
    renderApp(`/app/limited/${s.decks.listRuns().at(-1)!.id}`, s)
    expect(await screen.findByRole('heading', { level: 1, name: /2–0 so far/ })).toBeInTheDocument()
    expect(screen.getByText(/still going/i)).toBeInTheDocument()
  })

  it('a demo run’s link leads nowhere in the player’s data', async () => {
    open('/app/limited/run-1')
    expect(await screen.findByRole('list', { name: 'Runs' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: /7–1/ })).not.toBeInTheDocument()
  })

  it('switching to demo data shows the demo runs, and back shows the player’s', async () => {
    const s = playerServices(realPlayerLog().imported())
    renderApp('/app/limited', s)
    expect(items(await screen.findByRole('list', { name: 'Runs' }))).toHaveLength(5)
    act(() => s.decks.setSource('demo'))
    expect(items(screen.getByRole('list', { name: 'Runs' }))).toHaveLength(FIXTURE_RUNS.length)
    expect(screen.getByText('Gems won')).toBeInTheDocument()
    act(() => s.decks.setSource('player'))
    expect(items(screen.getByRole('list', { name: 'Runs' }))).toHaveLength(5)
  })
})

describe('Brawl, on the player’s own games', () => {
  it('lists the commanders of the player’s decks with their records', async () => {
    open('/app/brawl')
    const list = await screen.findByRole('list', { name: 'Commanders' })
    const cards = items(list)
    expect(cards).toHaveLength(2)
    expect(cards[0]).toHaveTextContent('Atraxa, Grand Unifier')
    expect(cards[0]).toHaveTextContent('3–1')
    expect(cards[0]).toHaveTextContent('75%')
    expect(cards[1]).toHaveTextContent('Kellan, the Kid')
    expect(cards[1]).toHaveTextContent('1–1')
    for (const c of FIXTURE_COMMANDERS) expect(screen.queryByText(c.name)).not.toBeInTheDocument()
  })

  it('has the variants played, and each narrows the page to its games', async () => {
    open('/app/brawl')
    const nav = await screen.findByRole('navigation', { name: 'Brawl variants' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['All Brawl', 'Standard Brawl', 'Historic Brawl', 'Competitive Brawl'])
    expect(within(nav).getByRole('link', { name: 'All Brawl' })).toHaveAttribute('aria-current', 'page')
    expect(head()).toHaveTextContent(/2 commanders, 6 games/)

    await userEvent.click(within(nav).getByRole('link', { name: 'Historic Brawl' }))
    let cards = items(screen.getByRole('list', { name: 'Commanders' }))
    expect(cards).toHaveLength(1)
    expect(cards[0]).toHaveTextContent('Atraxa, Grand Unifier')
    expect(cards[0]).toHaveTextContent('2–1')
    expect(head()).toHaveTextContent(/1 commander, 3 games/)

    await userEvent.click(screen.getByRole('link', { name: 'Standard Brawl' }))
    cards = items(screen.getByRole('list', { name: 'Commanders' }))
    expect(cards).toHaveLength(1)
    expect(cards[0]).toHaveTextContent('Kellan, the Kid')

    await userEvent.click(screen.getByRole('link', { name: 'Competitive Brawl' }))
    expect(items(screen.getByRole('list', { name: 'Commanders' }))[0]).toHaveTextContent('1–0')
  })

  it('a commander card says which variants it was played in', async () => {
    open('/app/brawl')
    const cards = items(await screen.findByRole('list', { name: 'Commanders' }))
    expect(cards[0]).toHaveTextContent(/Historic · Competitive/)
    expect(cards[1]).toHaveTextContent(/Standard/)
  })

  it('there is a way to every Brawl deck: Brawl, its commander, its deck', async () => {
    open('/app/brawl')
    const decks = await screen.findByRole('list', { name: 'Brawl decks' })
    expect(within(decks).getByRole('link', { name: /Deck brawl-atraxa/ })).toHaveAttribute('href', '/app/decks/brawl-atraxa')
    expect(within(decks).getByRole('link', { name: /Deck brawl-kellan/ })).toHaveAttribute('href', '/app/decks/brawl-kellan')

    await userEvent.click(within(screen.getByRole('list', { name: 'Commanders' })).getByRole('link', { name: /Atraxa/ }))
    const h1 = await screen.findByRole('heading', { level: 1, name: 'Atraxa, Grand Unifier' })
    expect(h1.closest('.phead')).toHaveTextContent(/100 cards · Historic Brawl · Competitive Brawl/)
    expect(items(screen.getByRole('list', { name: /recent games/i }))).toHaveLength(4)

    await userEvent.click(within(screen.getByRole('list', { name: 'Decks with this commander' })).getByRole('link', { name: /Deck brawl-atraxa/ }))
    expect(await screen.findByRole('heading', { level: 1, name: /Deck brawl-atraxa/ })).toBeInTheDocument()
  })

  it('a Standard Brawl commander’s deck is 60 cards, not 100', async () => {
    open('/app/brawl/cmd-kellan-the-kid')
    expect(await screen.findByRole('heading', { level: 1, name: 'Kellan, the Kid' })).toBeInTheDocument()
    expect(screen.getByText(/60 cards/)).toBeInTheDocument()
    expect(screen.queryByText(/100 cards/)).not.toBeInTheDocument()
    expect(head()).toHaveTextContent(/Standard Brawl/)
  })

  it('Brawl decks stay out of the Decks picker, as in the live app', async () => {
    open('/app/decks/std')
    expect(await screen.findByRole('heading', { level: 1, name: /Deck std/ })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /brawl-atraxa/ })).not.toBeInTheDocument()
    expect(within(screen.getByRole('group', { name: 'Formats' })).queryByRole('button', { name: /Brawl/ })).not.toBeInTheDocument()
  })
})

describe('Constructed, on the player’s own games', () => {
  it('has Timeless, and Other when played', async () => {
    open('/app/constructed')
    const nav = await screen.findByRole('navigation', { name: 'Formats' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Standard', 'Historic', 'Pioneer', 'Timeless', 'Other'])

    await userEvent.click(within(nav).getByRole('link', { name: 'Timeless' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Timeless' })).toBeInTheDocument()
    expect(head()).toHaveTextContent(/3 games with 1 deck/)
    expect(screen.getByRole('link', { name: /Deck tml/ })).toHaveTextContent('2–1')
    expect(screen.queryByRole('link', { name: /Deck alc/ })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('link', { name: 'Other' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Other' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Deck alc/ })).toHaveTextContent('0–1')
  })

  it('Timeless games no longer count as Historic', async () => {
    open('/app/constructed/Historic')
    expect(await screen.findByText(/No Historic games yet/)).toBeInTheDocument()
  })

  it('Timeless and Other decks are in the Decks picker', async () => {
    open('/app/decks/tml')
    expect(await screen.findByRole('heading', { level: 1, name: /Deck tml/ })).toBeInTheDocument()
    const chips = within(screen.getByRole('group', { name: 'Formats' })).getAllByRole('button').map((b) => b.textContent)
    expect(chips).toEqual(expect.arrayContaining(['Timeless1', 'Other1', 'Standard1']))
  })

  it('the dashboard’s formats link to Timeless and Other', async () => {
    open('/app')
    const strip = await screen.findByRole('list', { name: 'Your formats' })
    expect(within(strip).getByRole('link', { name: /Timeless/ })).toHaveAttribute('href', '/app/constructed/Timeless?period=all&bo=all')
    expect(within(strip).getByRole('link', { name: /Other/ })).toHaveAttribute('href', '/app/constructed/Other?period=all&bo=all')
  })
})

describe('Constructed and Brawl on demo data', () => {
  it('Other is offered only when played; Timeless is there and empty', async () => {
    renderApp('/app/constructed')
    const nav = await screen.findByRole('navigation', { name: 'Formats' })
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual(['Standard', 'Historic', 'Pioneer', 'Timeless'])
    await userEvent.click(within(nav).getByRole('link', { name: 'Timeless' }))
    expect(await screen.findByText(/No Timeless games yet/)).toBeInTheDocument()
  })

  it('demo Brawl is one variant, so there is nothing to switch', async () => {
    renderApp('/app/brawl')
    expect(items(await screen.findByRole('list', { name: 'Commanders' }))).toHaveLength(FIXTURE_COMMANDERS.length)
    expect(screen.queryByRole('navigation', { name: 'Brawl variants' })).not.toBeInTheDocument()
  })
})

describe('Analysis, on the player’s own games', () => {
  it('the format filter offers Timeless and Other and narrows to their games', async () => {
    open('/app/analysis?format=Timeless')
    expect(await screen.findByRole('heading', { level: 1, name: '3 games' })).toBeInTheDocument()
    const select = screen.getByLabelText('Format') as HTMLSelectElement
    expect(select.value).toBe('Timeless')
    expect([...select.options].map((o) => o.value)).toEqual(['all', 'Standard', 'Historic', 'Pioneer', 'Timeless', 'Other', 'Limited', 'Brawl'])
    await userEvent.selectOptions(select, 'Other')
    expect(await screen.findByRole('heading', { level: 1, name: '1 games' })).toBeInTheDocument()
  })
})

describe('a run whose deck is gone', () => {
  it('still shows its record and games, without the deck panel', async () => {
    const data = realPlayerLog().imported()
    const s = playerServices({ ...data, decks: data.decks.filter((d) => d.id !== 'draft-1') })
    const run = s.decks.listRuns().find((r) => r.deckId === 'draft-1')!
    renderApp(`/app/limited/${run.id}`, s)
    const h1 = await screen.findByRole('heading', { level: 1, name: /7–2/ })
    expect(h1.closest('.phead')).toHaveTextContent(/Premier Draft · DSK/)
    expect(items(screen.getByRole('list', { name: /run games/i }))).toHaveLength(9)
    expect(screen.queryByRole('heading', { name: 'Deck profile' })).not.toBeInTheDocument()
  })
})
