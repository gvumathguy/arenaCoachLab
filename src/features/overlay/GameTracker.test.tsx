// The deck tracker in the pop-up panel and on the Overlay page, on Arena-shaped logs: what is left,
// draw odds, lands and spells, the game ending, the Complete step, the switch and the plan.
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { PopoutPanel } from './popout/PopoutPanel'
import { doneLine, gameStart, gameState, obj, packLine, popServices, renderWithDraft, zone } from './popout/popTestKit'

const text = (...lines: string[]) => lines.join('\n') + '\n'
/** The log is looked at once a second. */
const soon = { timeout: 3000 }

describe('deck tracker in the pop-up', () => {
  it('a Limited game with the switch on: cards left, lands and spells, each card with its odds', async () => {
    renderWithDraft(popServices(gameStart(), { keepTracker: true }), <PopoutPanel />)
    const tracker = await screen.findByRole('region', { name: 'Deck tracker' })
    expect(screen.getByText('Game 1')).toBeInTheDocument()
    expect(within(tracker).getByText((_, el) => el?.tagName === 'P' && el.textContent === '5 of 6 cards left')).toBeInTheDocument()
    expect(within(tracker).getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Lands 3')).toBeInTheDocument()
    expect(within(tracker).getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Spells 2')).toBeInTheDocument()
    expect(within(tracker).getByText((_, el) => el?.tagName === 'P' && el.textContent === 'Land next draw 60% · within 3 draws 100%')).toBeInTheDocument()
    // Spells by mana value, lands last; two printings of Mountain are one row.
    const rows = within(tracker).getAllByRole('row').slice(1)
    expect(rows.map((r) => r.querySelector('.trk-name')?.textContent)).toEqual(['Ridgeline Charger', 'Emberglass Wyrm', 'Mountain'])
    expect(rows.map((r) => r.querySelector('td')?.textContent)).toEqual(['1/2', '1/1', '3/3'])
    expect(within(rows[0]).getByText('20%')).toBeInTheDocument()
    expect(within(rows[2]).getByText('60%')).toBeInTheDocument()
    // The opponent is never in it.
    expect(tracker).not.toHaveTextContent(/opponent/i)
  })

  it('follows the game: a draw, a card with none left, the game ending, and game 2 counted afresh', async () => {
    const svc = popServices(gameStart(), { keepTracker: true })
    renderWithDraft(svc, <PopoutPanel />)
    const tracker = await screen.findByRole('region', { name: 'Deck tracker' })
    // The Wyrm is drawn.
    await act(async () => svc.logs.append(text(gameState(1, [zone(31, 'Hand', 1, [50, 51]), zone(32, 'Library', 1, [2, 3, 4, 5])], [obj(51, 5)]))))
    expect(await within(tracker).findByText((_, el) => el?.tagName === 'P' && el.textContent === '4 of 6 cards left', undefined, soon)).toBeInTheDocument()
    const wyrm = within(tracker).getByRole('row', { name: /Emberglass Wyrm/ })
    expect(wyrm).toHaveClass('trk-out')
    expect(wyrm).toHaveTextContent('0/1')
    expect(within(tracker).getByText((_, el) => el?.tagName === 'SPAN' && el.textContent === 'Spells 1')).toBeInTheDocument()

    await act(async () => svc.logs.append(text(gameState(1, [], [], { stage: 'GameStage_GameOver' }))))
    expect(await screen.findByText('Game 1 · over', undefined, soon)).toBeInTheDocument()
    expect(screen.getByText(/starts again when the next game begins/)).toBeInTheDocument()

    await act(async () => svc.logs.append(text(gameState(2, [zone(31, 'Hand', 1, []), zone(32, 'Library', 1, [1, 2, 3, 4, 5, 6])], [], {}, true))))
    expect(await screen.findByText('Game 2', undefined, soon)).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Deck tracker' })).getByText((_, el) => el?.tagName === 'P' && el.textContent === '6 of 6 cards left')).toBeInTheDocument()
  })

  it('says the odds assume a shuffled library, and marks them approximate when a card of yours is unaccounted for', async () => {
    const svc = popServices(gameStart(), { keepTracker: true })
    renderWithDraft(svc, <PopoutPanel />)
    const tracker = await screen.findByRole('region', { name: 'Deck tracker' })
    expect(within(tracker).getByText(/Odds assume a shuffled library/)).toBeInTheDocument()
    expect(tracker).not.toHaveTextContent('~')
    // A card of ours on the battlefield under an id the deck list doesn't have: 5 counted, 4 in the library.
    await act(async () => svc.logs.append(text(gameState(1, [zone(28, 'Battlefield', 1, [70]), zone(32, 'Library', 1, [2, 3, 4, 5])], [obj(70, 777)]))))
    expect(await within(tracker).findByText((_, el) => el?.tagName === 'P' && el.textContent === '4 of 6 cards left', undefined, soon)).toBeInTheDocument()
    expect(within(tracker).getByText(/1 card of yours is unaccounted for/)).toBeInTheDocument()
    const rows = within(tracker).getAllByRole('row').slice(1)
    expect(within(rows[2]).getByText('~60%')).toBeInTheDocument()
  })

  it('a game joined after its start says why it cannot be tracked', async () => {
    // Game states for our seat, but no deck list (Arena's ConnectResp is out of reach).
    const lines = gameStart().filter((l) => !l.includes('ConnectResp'))
    renderWithDraft(popServices(lines, { keepTracker: true }), <PopoutPanel />)
    expect(await screen.findByText('Can’t track this game')).toBeInTheDocument()
    expect(screen.getByText(/Join the game from the start to track it/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Deck tracker' })).toBeNull()
  })

  it('switch off: no tracker in the panel', async () => {
    renderWithDraft(popServices(gameStart()), <PopoutPanel />)
    expect(await screen.findByText('Waiting for a draft')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Deck tracker' })).toBeNull()
  })

  it('the free plan tracks the first game of the event and says Pro tracks every game', async () => {
    renderWithDraft(popServices(gameStart(), { keepTracker: true, pro: false }), <PopoutPanel />)
    const tracker = await screen.findByRole('region', { name: 'Deck tracker' })
    expect(within(tracker).getByText('Free: the tracker covers the first game of each event. Pro tracks every game.')).toBeInTheDocument()
  })

  it('the overlay plan has no free note', async () => {
    renderWithDraft(popServices(gameStart(), { keepTracker: true }), <PopoutPanel />)
    const tracker = await screen.findByRole('region', { name: 'Deck tracker' })
    expect(tracker).not.toHaveTextContent(/Free:/)
  })

  it('a constructed game is not tracked (the overlay is for Limited events)', async () => {
    renderWithDraft(popServices(gameStart('Ladder'), { keepTracker: true }), <PopoutPanel />)
    expect(await screen.findByText('Waiting for a draft')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Deck tracker' })).toBeNull()
  })

  it('Complete on the finished build waits for the next game, then the tracker takes over', async () => {
    const user = userEvent.setup()
    const svc = popServices([packLine([1, 2], 1, 1, []), doneLine([1, 5, 2])], { keepTracker: true })
    renderWithDraft(svc, <PopoutPanel />)
    await user.click(await screen.findByRole('button', { name: 'Complete: start tracking games' }))
    expect(screen.getByText('Waiting for your next game')).toBeInTheDocument()
    expect(screen.getByText(/The deck tracker starts as soon as a game of this event begins/)).toBeInTheDocument()
    await act(async () => svc.logs.append(text(...gameStart())))
    expect(await screen.findByRole('region', { name: 'Deck tracker' }, soon)).toBeInTheDocument()
  })

  it('Complete with the switch off says the window will fade at the first match', async () => {
    const user = userEvent.setup()
    renderWithDraft(popServices([packLine([1, 2], 1, 1, []), doneLine([1, 5, 2])]), <PopoutPanel />)
    // Said before the match, on the finished build too.
    expect(await screen.findByText(/This window closes when your first match starts/)).toBeInTheDocument()
    await user.click(await screen.findByRole('button', { name: 'Complete' }))
    expect(screen.getByText('Waiting for your next game')).toBeInTheDocument()
    expect(screen.getByText(/This window closes when your first match starts/)).toBeInTheDocument()
  })
})

describe('deck tracker on the Overlay page and in Settings', () => {
  it('the page shows the tracker with card names that open the card, and the switch turns it off', async () => {
    const user = userEvent.setup()
    const svc = popServices(gameStart(), { keepTracker: true })
    renderApp('/app/overlay', svc)
    const tracker = await screen.findByRole('region', { name: 'Deck tracker' })
    expect(within(tracker).getByRole('button', { name: 'Ridgeline Charger' })).toHaveAttribute('aria-haspopup', 'dialog')
    const keep = screen.getByRole('checkbox', { name: /Keep the deck tracker during games/ })
    expect(keep).toBeChecked()
    await user.click(keep)
    expect(svc.settings.get().keepTracker).toBe(false)
    expect(screen.queryByRole('region', { name: 'Deck tracker' })).toBeNull()
  })

  it('Settings has the switch, off to start; on the free plan it says the tracker covers the first game of each event', async () => {
    const user = userEvent.setup()
    const svc = popServices(null)
    const { unmount } = renderApp('/app/settings', svc)
    const keep = await screen.findByRole('checkbox', { name: /Keep the deck tracker during games/ })
    expect(keep).not.toBeChecked()
    await user.click(keep)
    expect(svc.settings.get().keepTracker).toBe(true)
    unmount()
    renderApp('/app/settings', popServices(null, { pro: false }))
    expect(await screen.findByRole('checkbox', { name: /Keep the deck tracker during games.*free: the first game of each event/ })).toBeInTheDocument()
  })
})
