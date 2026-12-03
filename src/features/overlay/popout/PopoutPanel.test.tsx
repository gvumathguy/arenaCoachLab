import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { PopoutPanel } from './PopoutPanel'
import { EVENT, doneLine, packLine, pickLine, popServices, renderWithDraft } from './popTestKit'

const credit = () => screen.getAllByRole('link', { name: '17Lands' })[0]

describe('draft pop-up states', () => {
  it('not connected: says so and offers the way back to the Lab', async () => {
    renderWithDraft(popServices(null), <PopoutPanel />)
    expect(await screen.findByText('Not reading the log')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back to the Lab' })).toBeInTheDocument()
    expect(screen.getByRole('main', { name: 'Draft pop-up' })).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toHaveTextContent(/the ranking is an estimate/i)
  })

  it('no draft yet: waits for one, with the Live dot', async () => {
    renderWithDraft(popServices(['nothing about drafts']), <PopoutPanel />)
    expect(await screen.findByText('Waiting for a draft')).toBeInTheDocument()
    expect(screen.getByText('Live')).toBeInTheDocument()
  })

  it('pack 1 pick 1: one list, Best cards, on quality alone, no fit tags', async () => {
    renderWithDraft(popServices([packLine([1, 2, 3, 8], 1, 1, [])]), <PopoutPanel />)
    const list = await screen.findByRole('region', { name: /Best cards/ })
    expect(within(list).getByRole('article', { name: 'Top pick: Deepwell Leviathan' })).toBeInTheDocument()
    expect(within(list).getByText(/^Grade [A-F][+-]?, 66\.0% win rate when drawn$/)).toBeInTheDocument()
    expect(screen.queryByText(/^(Yours|Any deck|Adds [WUBRG]+)$/)).toBeNull()
    expect(screen.getByRole('button', { name: /All 4/ })).toBeInTheDocument()
    expect(screen.getByText('No picks yet: every colour is open')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Your picks/ })).toBeNull()
    expect(credit()).toHaveAttribute('href', 'https://www.17lands.com/public_datasets')
  })

  it('after a red first pick: Best overall (with fit) and Best in your colours R', async () => {
    renderWithDraft(popServices([packLine([2, 3, 5, 6], 1, 2, [1])]), <PopoutPanel />)
    const overall = await screen.findByRole('region', { name: /Best overall/ })
    expect(within(overall).getByRole('article', { name: 'Top pick: Gravetide Hex' })).toHaveTextContent('Adds B')
    const yours = screen.getByRole('region', { name: /Best in your colours/ })
    expect(yours).toHaveTextContent(/R$|R\b/)
    expect(within(yours).getByRole('article', { name: 'Top pick: Emberglass Wyrm' })).toBeInTheDocument()
    expect(within(yours).getByText('Iron Golem')).toBeInTheDocument()
    expect(screen.getByText(/Your colours:/)).toHaveTextContent('Your colours: R 1')
  })

  it('setting the red pick aside goes back to one list; Count it brings it back', async () => {
    const user = userEvent.setup()
    renderWithDraft(popServices([packLine([2, 3, 5, 6], 1, 2, [1])]), <PopoutPanel />)
    await user.click(await screen.findByRole('button', { name: /Your picks/ }))
    const back = screen.getByRole('button', { name: /Pack 1 · pick 2/ })
    expect(back).toHaveFocus()
    const tog = screen.getByRole('button', { name: 'Set aside: Ridgeline Charger' })
    expect(tog).toHaveAttribute('aria-pressed', 'false')
    await user.click(tog)
    expect(tog).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText(/Your colours:/)).toHaveTextContent('none counted yet · not counted 1')
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: /Your picks/ })).toHaveFocus()
    expect(screen.getByRole('region', { name: /Best cards/ })).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Best in your colours/ })).toBeNull()
  })

  it('a late low-value pick starts uncounted, and Count it adds it', async () => {
    const user = userEvent.setup()
    // Picks 1–9 red, pick 10 the C-or-lower black card, pick 11 red; now pack 1 pick 12.
    const picked = [1, 1, 1, 1, 1, 1, 1, 1, 1, 7, 1]
    renderWithDraft(popServices([packLine([3, 4, 5], 1, 12, picked)]), <PopoutPanel />)
    expect(await screen.findByText('Late pick: it won’t count toward your colours unless you count it. Sideboard throwaways in Arena.')).toBeInTheDocument()
    expect(screen.getByText('Late pick: it won’t count. Sideboard throwaways.')).toBeInTheDocument()
    expect(screen.getByText(/Your colours:/)).toHaveTextContent('R 10 · not counted 1')
    await user.click(screen.getByRole('button', { name: /Your picks/ }))
    expect(screen.getByText(/Late · not counted/)).toBeInTheDocument()
    expect(screen.getByText(/^Throwaway picks\? Put them in your sideboard in Arena, and set them aside here so they don’t steer your colours\./)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Count it: Gloomvault Thief' }))
    expect(screen.getByText(/Your colours:/)).toHaveTextContent('R 10 · B 1')
    expect(screen.getByText(/Your colours:/)).not.toHaveTextContent('not counted')
  })

  it('opened mid pack 2 of a 15-card-pack draft: pick positions follow 15-card packs', async () => {
    const user = userEvent.setup()
    // 15 picks in pack 1, 2 in pack 2; now pack 2 pick 3 (13 cards left).
    const picked = [...Array(14).fill(1), 3, 4, 1]
    const svc = popServices([packLine([2, 5, 6, 8, 2, 5, 6, 8, 2, 5, 6, 8, 2], 2, 3, picked)])
    renderWithDraft(svc, <PopoutPanel />)
    await user.click(await screen.findByRole('button', { name: /Your picks/ }))
    const rows = screen.getAllByRole('listitem')
    expect(rows[0]).toHaveTextContent('P2 p2')
    expect(rows[2]).toHaveTextContent('P1 p15')
    // The log never showed pack 1 pick 1, so the key is the event and first pick.
    await waitFor(() => expect(svc.draftMarks.get(`${EVENT}#1`)?.packSize).toBe(15))
  })

  it('a new pick leaves Your picks open but closes the Pack view (its cards are gone)', async () => {
    const user = userEvent.setup()
    const first = packLine([2, 3, 5, 6], 1, 2, [1])
    const svc = popServices([first])
    renderWithDraft(svc, <PopoutPanel />)
    await user.click(await screen.findByRole('button', { name: /Your picks/ }))
    await act(async () => { svc.logs.useFiles([{ name: 'Player.log', text: [first, packLine([8, 4, 6], 1, 3, [1, 5])].join('\n') + '\n' }]) })
    expect(await screen.findByRole('button', { name: /Pack 1 · pick 3/ }, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByText('Your picks')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /Pack 1 · pick 3/ }))
    await user.click(screen.getByRole('button', { name: /All 3/ }))
    await act(async () => { svc.logs.useFiles([{ name: 'Player.log', text: [first, packLine([8, 4, 6], 1, 3, [1, 5]), packLine([4, 6], 1, 4, [1, 5, 8])].join('\n') + '\n' }]) })
    expect(await screen.findByRole('region', { name: /Best overall/ }, { timeout: 3000 })).toBeInTheDocument()
  })

  it('opens the Pack view from All, and Escape returns focus to it', async () => {
    const user = userEvent.setup()
    renderWithDraft(popServices([packLine([2, 3, 5, 6], 1, 2, [1])]), <PopoutPanel />)
    const all = await screen.findByRole('button', { name: /All 4/ })
    await user.click(all)
    const list = screen.getByRole('list', { name: 'Every card in the pack' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(4)
    await user.keyboard('{Escape}')
    expect(screen.getByRole('button', { name: /All 4/ })).toHaveFocus()
  })

  it('waiting: names the card you took and the next pick', async () => {
    renderWithDraft(popServices([packLine([1, 2], 1, 1, []), pickLine(1, 1, 1)]), <PopoutPanel />)
    expect(await screen.findByText('Waiting for the next pack')).toBeInTheDocument()
    expect(screen.getByText(/You took Ridgeline Charger\. Pick 2 shows here/)).toBeInTheDocument()
  })

  it('finished: the land plan, basics split and Copy for Arena; − and + change the shared setting', async () => {
    const user = userEvent.setup()
    const svc = popServices([packLine([1, 2], 1, 1, []), doneLine([1, 1, 5, 3, 4, 4, 7])])
    renderWithDraft(svc, <PopoutPanel />)
    expect(await screen.findByText('Draft complete: 7 cards')).toBeInTheDocument()
    expect(screen.getByText('Done')).toBeInTheDocument()
    const out = screen.getByText((_, el) => el?.tagName === 'OUTPUT')
    expect(out).toHaveTextContent('17 lands · 23 spells')
    await user.click(screen.getByRole('button', { name: 'More lands' }))
    expect(svc.settings.get().limitedLands).toBe(18)
    expect(screen.getByRole('img', { name: /Mountain|Plains/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Copy for Arena' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Open the full build in the Lab' })).toBeInTheDocument()
    expect(credit()).toBeInTheDocument()
  })
})

describe('free plan', () => {
  it('pick 5 shows the lock with the pack that is free again; pick 1 shows the lists', async () => {
    renderWithDraft(popServices([packLine([2, 3, 5], 1, 5, [1, 1, 1, 1])], { pro: false }), <PopoutPanel />)
    expect(await screen.findByText('Pick 5: live pick help is part of Pro')).toBeInTheDocument()
    expect(screen.getAllByText(/Pack 2 pick 1 is free again/).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'See Pro' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Your picks/ })).toBeInTheDocument()
    expect(credit()).toBeInTheDocument()
  })

  it('the last pack says that was the last free pick', async () => {
    renderWithDraft(popServices([packLine([2, 3], 3, 4, [1, 1, 1])], { pro: false }), <PopoutPanel />)
    expect(await screen.findByText(/that was the last one this draft/)).toBeInTheDocument()
  })

  it('pick 1 of a pack is free: the lists show', async () => {
    renderWithDraft(popServices([packLine([2, 3, 5, 6], 2, 1, [1])], { pro: false }), <PopoutPanel />)
    expect(await screen.findByRole('region', { name: /Best overall/ })).toBeInTheDocument()
  })

  it('the finished build is part of Pro', async () => {
    renderWithDraft(popServices([packLine([1], 1, 1, []), doneLine([1, 5, 3])], { pro: false }), <PopoutPanel />)
    expect(await screen.findByText('Your suggested 40 is part of Pro')).toBeInTheDocument()
  })
})

describe('signals', () => {
  it('announces each new pick once, 400ms after it shows, and nothing on open', async () => {
    const svc = popServices([packLine([2, 3, 5, 6], 1, 2, [1])])
    renderWithDraft(svc, <PopoutPanel />)
    await screen.findByRole('region', { name: /Best overall/ })
    const live = document.querySelector('[aria-live="polite"][aria-atomic="true"]')!
    expect(live.textContent).toBe('')
    await act(async () => {
      svc.logs.useFiles([{ name: 'Player.log', text: [packLine([2, 3, 5, 6], 1, 2, [1]), packLine([8, 4, 6], 1, 3, [1, 5])].join('\n') + '\n' }])
    })
    await waitFor(() => expect(live.textContent).toMatch(/^Pack 1, pick 3\. Best overall: Deepwell Leviathan, [A-F]( plus| minus)?\. Best in your colours: /), { timeout: 3000 })
    expect(screen.getByText('New pack')).toBeInTheDocument()
  })

  it('without a ratings file the credit says how it ranks', async () => {
    renderWithDraft(popServices([packLine([2, 3], 1, 1, [])], { ratings: false }), <PopoutPanel />)
    expect(await screen.findByText('No win rates for TST yet: the ranking is an estimate from each card’s rarity, text and cost.')).toBeInTheDocument()
  })

  it('the Live dot turns to Paused when the log has not been read for 5s (a throttled tab)', async () => {
    const svc = popServices([packLine([2, 3], 1, 1, [])])
    const first = svc.logs.tail.bind(svc.logs)
    let reads = 0
    // After the overlay's first look at the log, its looks never finish (as if the tab's timers were frozen).
    svc.logs.tail = (reader, o) => (reader !== 'overlay' || reads++ === 0 ? first(reader, o) : new Promise(() => {}))
    renderWithDraft(svc, <PopoutPanel />)
    expect(await screen.findByText('Live')).toBeInTheDocument()
    expect(await screen.findByText('Paused', {}, { timeout: 7000 })).toBeInTheDocument()
  }, 10_000)
})
