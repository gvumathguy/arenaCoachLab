import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'
import { TAG } from '../../core/draft/cardFacts'
import { InMemoryCardFactsService } from '../../core/services/cardFactsService'
import { InMemoryCardService } from '../../core/services/cardService'
import { InMemoryLogSource, type TailStatus } from '../../core/services/logSource'
import type { CardInfo } from '../../core/cards/cardInfo'
import type { ManaColor } from '../../core/models'
import { PopoutPanel } from './popout/PopoutPanel'
import { CARDS, EVENT, doneLine, line, packLine, pickLine, popServices, renderWithDraft } from './popout/popTestKit'

afterEach(() => {
  delete (window as unknown as Record<string, unknown>).documentPictureInPicture
  localStorage.clear()
})

/** A pool big enough for three decks: 13 white, 12 blue and 11 red creatures (ids 101…), plus a removal spell and a trick. */
const POOL: CardInfo[] = [
  ...(['W', 'U', 'R'] as ManaColor[]).flatMap((c, k) =>
    Array.from({ length: 13 - k }, (_, i): CardInfo => ({ grpId: 101 + k * 20 + i, name: `${c} Soldier ${i + 1}`, colors: [c], typeLine: 'Creature — Soldier', manaValue: [2, 3, 4, 2, 3, 5][i % 6], manaCost: `{${[2, 3, 4, 2, 3, 5][i % 6] - 1}}{${c}}` })),
  ),
  { grpId: 201, name: 'Swift Justice', colors: ['W'], typeLine: 'Instant', manaValue: 2, manaCost: '{1}{W}' },
  { grpId: 202, name: 'Bold Charge', colors: ['W'], typeLine: 'Instant', manaValue: 1, manaCost: '{W}' },
]
const FACTS = new InMemoryCardFactsService({
  cards: {
    'Swift Justice': [1, TAG.removal | TAG.text],
    'Bold Charge': [0, TAG.combatTrick | TAG.text],
    'Gravetide Hex': [1, TAG.removal | TAG.text],
    'Deepwell Leviathan': [3, TAG.evasion | TAG.text, 6, 6],
    'Sunlance Recruit': [0, TAG.text, 1, 1],
  },
  sets: [
    { code: 'TRK', name: 'Star Trek', released: '2026-11-13' },
    { code: 'FRA', name: 'Reality Fracture', released: '2026-10-02' },
    { code: 'TST', name: 'Test Set', released: '2026-06-01' },
    { code: 'OLD', name: 'Old Set', released: '2020-01-01' },
  ],
})
const services = (lines: string[] | null, opts: Parameters<typeof popServices>[1] = {}) => {
  const base = popServices(lines, opts)
  return { ...base, facts: FACTS, cards: new InMemoryCardService([...CARDS.map((c) => ({ ...c, colors: [...c.colors] })), ...POOL]) }
}
const poolIds = POOL.map((c) => c.grpId)

describe('pick score', () => {
  it('the pop-up shows each top pick\'s score; the pack view lists every card by score with what made it', async () => {
    const user = userEvent.setup()
    // Five red picks: committed to red. Hex (black, 64%) is the best card; the Wyrm is the red one.
    renderWithDraft(services([packLine([2, 5, 6, 8], 1, 6, [1, 1, 1, 1, 1])]), <PopoutPanel />)
    const yours = await screen.findByRole('region', { name: /Best in your colours/ })
    const hero = within(yours).getByRole('article', { name: 'Top pick: Emberglass Wyrm' })
    expect(hero).toHaveTextContent(/Pick score \d+/)
    await user.click(screen.getByRole('button', { name: /All 4/ }))
    const rows = within(screen.getByRole('list', { name: 'Every card in the pack' })).getAllByRole('listitem')
    expect(rows).toHaveLength(4)
    const wyrm = rows.find((r) => r.textContent?.includes('Emberglass Wyrm'))!
    expect(wyrm).toHaveTextContent(/Card quality \d+ · On colour \(R\) \+7/)
    const hex = rows.find((r) => r.textContent?.includes('Gravetide Hex'))!
    expect(hex).toHaveTextContent(/Off colour −10/)
    expect(hex).toHaveTextContent(/removal \(you have 0\) \+4/)
    // Best first by pick score.
    const scores = rows.map((r) => Number(/Pick score (\d+)/.exec(r.textContent ?? '')?.[1]))
    expect([...scores].sort((a, b) => b - a)).toEqual(scores)
  })

  it('on the page, pressing a score opens its breakdown', async () => {
    const user = userEvent.setup()
    renderApp('/app/overlay', services([packLine([2, 5, 6, 8], 1, 6, [1, 1, 1, 1, 1])]))
    const list = await screen.findByRole('list', { name: 'Pack, best first' })
    const btn = within(list).getAllByRole('button', { name: /^Pick score \d+: show what made it$/ })[0]
    expect(btn).toHaveAttribute('aria-expanded', 'false')
    await user.click(btn)
    expect(btn).toHaveAttribute('aria-expanded', 'true')
    const why = within(list).getByRole('list', { name: /What made .* pick score/ })
    expect(why).toHaveTextContent('Card quality')
    expect(why).toHaveTextContent(/Pick score\d+/)
  })

  it('a set with no ratings is ranked on an estimate from card facts, and says so', async () => {
    renderWithDraft(services([packLine([3, 2, 8], 1, 1, [])], { ratings: false }), <PopoutPanel />)
    const list = await screen.findByRole('region', { name: /Best cards/ })
    // The mythic 6/6 flier and the removal spell beat the 1/1 for one.
    expect(within(list).getByRole('article', { name: 'Top pick: Deepwell Leviathan' })).toBeInTheDocument()
    expect(within(list).getAllByText(/^Card quality \d+ of 100, an estimate$/).length).toBeGreaterThan(0)
    expect(within(list).queryByText('Sunlance Recruit')).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toHaveTextContent('No win rates for TST yet: the ranking is an estimate')
  })

  it('the tracker box counts creatures, removal and other spells and says where the curve is short', async () => {
    // Fifteen picks, none at two mana: the two-drop slot is short.
    renderWithDraft(services([packLine([2, 3], 2, 1, [...Array(11).fill(5), ...Array(3).fill(8), 2])]), <PopoutPanel />)
    // The black Hex is off the red-blue plan, so it isn't counted.
    expect(await screen.findByText(/14 creatures · 0 removal · 0 other spells/)).toHaveTextContent(/short at .*2/)
    expect(screen.getByRole('img', { name: /Counted picks by mana value: .*short at/ })).toBeInTheDocument()
  })
})

describe('suggested decks', () => {
  it('the pop-up gives up to three builds in tabs, each with its plan, sideboard picks, land count and Copy for Arena', async () => {
    const user = userEvent.setup()
    const svc = services([packLine([1, 2], 1, 1, []), doneLine([...poolIds])])
    renderWithDraft(svc, <PopoutPanel />)
    const tabs = within(await screen.findByRole('tablist', { name: 'Suggested decks' })).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Best · WU', 'Option 2 · WR', 'Option 3 · UR'])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/^White-Blue (aggro|midrange|control)$/)).toBeInTheDocument()
    expect(screen.getByText('Plan')).toBeInTheDocument()
    expect(screen.getByText(/Removal: Swift Justice\./)).toBeInTheDocument()
    expect(screen.getByText('Sideboard picks')).toBeInTheDocument()
    expect(screen.getByText((_, el) => el?.tagName === 'OUTPUT')).toHaveTextContent('17 lands · 23 spells')
    await user.click(tabs[2])
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText(/^Blue-Red (aggro|midrange|control)$/)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Island.*Mountain|Mountain.*Island/ })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Fewer lands' }))
    expect(svc.settings.get().limitedLands).toBe(16)
    expect(screen.getByText((_, el) => el?.tagName === 'OUTPUT')).toHaveTextContent('16 lands · 24 spells')
    expect(screen.getByRole('button', { name: 'Copy for Arena' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /^Complete/ })).toBeInTheDocument()
  })

  it('mid-draft there are no suggested decks yet, only the plain build in your counted colours (as live)', async () => {
    // A pool big enough for three decks, but the draft is still going.
    const { unmount } = renderWithDraft(services([packLine([1, 2], 3, 2, [...poolIds])]), <PopoutPanel />)
    await screen.findByRole('region', { name: /Best in your colours/ })
    expect(screen.queryByRole('tablist', { name: 'Suggested decks' })).not.toBeInTheDocument()
    unmount()
    renderApp('/app/overlay', services([packLine([1, 2], 3, 2, [...poolIds])]))
    expect(await screen.findByRole('heading', { name: 'Your build' })).toBeInTheDocument()
    expect(screen.queryByRole('tablist', { name: 'Suggested decks' })).not.toBeInTheDocument()
    expect(screen.getByText(/playables for/)).toBeInTheDocument()
  })

  it('the page shows the same builds, with the spell list and the plan', async () => {
    const user = userEvent.setup()
    renderApp('/app/overlay', services([packLine([1, 2], 1, 1, []), doneLine([...poolIds])]))
    expect(await screen.findByRole('heading', { name: 'Suggested deck from your picks' })).toBeInTheDocument()
    const tabs = within(screen.getByRole('tablist', { name: 'Suggested decks' })).getAllByRole('tab')
    expect(tabs).toHaveLength(3)
    expect(within(screen.getByRole('list', { name: 'Suggested spells' })).getAllByRole('listitem')).toHaveLength(23)
    expect(screen.getByText('How to play')).toBeInTheDocument()
    expect(screen.getByText(/Sideboard picks:/)).toBeInTheDocument()
    await user.click(tabs[1])
    expect(screen.getByText(/^White-Red (aggro|midrange|control)$/)).toBeInTheDocument()
  })
})

describe('notices', () => {
  const blocked = (why: TailStatus, lines = [packLine([2, 3], 1, 1, [])]) => {
    const svc = services(lines)
    const logs = svc.logs as InMemoryLogSource
    let now: TailStatus = why
    const tail = logs.tail.bind(logs)
    logs.tail = async (r, o) => (now === 'ok' ? tail(r, o) : null)
    logs.tailStatus = () => now
    logs.allow = async () => {
      now = 'ok'
      return true
    }
    return svc
  }

  it('Detailed Logs off: the pop-up and the page say packs are not being logged, with the steps', async () => {
    const off = ['DETAILED LOGS: DISABLED', 'nothing about drafts']
    const { unmount } = renderWithDraft(services(off), <PopoutPanel />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Detailed Logs is off in Arena. Arena isn’t writing your packs to its log')
    expect(screen.getByText('Waiting for a draft')).toBeInTheDocument()
    unmount()
    renderApp('/app/overlay', services(off))
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => /Detailed Logs is off in Arena/.test(a.textContent ?? ''))).toBe(true))
  })

  it('the folder has no Player.log: says so in Sync\'s words', async () => {
    const { unmount } = renderWithDraft(blocked('no-log'), <PopoutPanel />)
    expect(await screen.findByRole('alert')).toHaveTextContent(/No game log found\..*there’s no Player\.log in it yet/)
    unmount()
    renderApp('/app/overlay', blocked('no-log'))
    await waitFor(() => expect(screen.getAllByRole('alert').some((a) => /No game log found/.test(a.textContent ?? ''))).toBe(true))
  })

  it('Chrome wants the OK again: Reconnect log folder asks in place, and the pack shows', async () => {
    const user = userEvent.setup()
    renderApp('/app/overlay', blocked('needs-permission'))
    await user.click(await screen.findByRole('button', { name: 'Reconnect log folder' }))
    expect(await screen.findByRole('list', { name: 'Pack, best first' })).toBeInTheDocument()
  })

  it('the pop-up offers Reconnect log folder too', async () => {
    const user = userEvent.setup()
    renderWithDraft(blocked('needs-permission'), <PopoutPanel />)
    expect(await screen.findByText('Not reading the log')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Reconnect log folder' }))
    expect(await screen.findByRole('region', { name: /Best cards/ })).toBeInTheDocument()
  })
})

describe('choose your set', () => {
  it('offers recent sets and Arena\'s cubes with a confidence each, and explains the one picked', async () => {
    const user = userEvent.setup()
    const { services: svc } = renderApp('/app/overlay', services(null))
    const region = await screen.findByRole('region', { name: 'Choose your set' })
    const tiles = within(within(region).getByRole('list', { name: 'Sets' })).getAllByRole('button')
    // (After these come the sets of the demo runs.)
    expect(tiles.slice(0, 4).map((t) => t.textContent?.replace(/(High|Good|Fair|Early)\d+$/, ''))).toEqual(['Star TrekTRK', 'Reality FractureFRA', 'Arena CubeCube', 'Power CubeCube'])
    expect(tiles[0]).toHaveAttribute('aria-pressed', 'true')
    expect(within(region).getByText(/confidence/).parentElement).toHaveTextContent(/^(High|Good|Fair|Early) confidence · \d+ of 100$/)
    expect(within(region).getByText(/^No game results for this set here yet/)).toBeInTheDocument()
    await user.click(tiles[3])
    expect(svc.settings.get().overlaySet).toBe('special:Power Cube')
    expect(within(region).getByText(/Cube cards are judged on paper/)).toBeInTheDocument()
    await user.click(within(region).getByRole('button', { name: 'Sealed' }))
    expect(svc.settings.get().overlaySealed).toBe(true)
    expect(within(region).getByText(/^Use the suggested build as a starting point/)).toBeInTheDocument()
    // Any set: search by name or code.
    await user.click(within(region).getByRole('button', { name: 'Any set or cube' }))
    await user.type(within(region).getByRole('searchbox'), 'old')
    const found = within(within(region).getByRole('list', { name: 'Every set and cube' })).getAllByRole('button')
    expect(found).toHaveLength(1)
    await user.click(found[0])
    expect(svc.settings.get().overlaySet).toBe('OLD')
    expect(within(region).getByRole('heading', { name: 'Old Set' })).toBeInTheDocument()
  })

  it('the set picked stands in when the log does not name one: its ratings rank the pack', async () => {
    // An event Arena names without a set code.
    const pack = line({ EventName: 'CubeDraft_Special', DraftPack: [2, 3], PackNumber: 0, PickNumber: 0, PickedCards: [] })
    const svc = services([pack])
    svc.settings.set({ overlaySet: 'TST' })
    renderWithDraft(svc, <PopoutPanel />)
    const list = await screen.findByRole('region', { name: /Best cards/ })
    expect(within(list).getByText(/^Grade [A-F][+-]?, 64\.0% win rate when drawn$/)).toBeInTheDocument()
  })
})

describe('your overlay', () => {
  it('counts a draft finished with the overlay watching: packs, picks, how often the top pick was taken', async () => {
    const svc = services([packLine([8, 2, 3], 1, 1, [])])
    const logs = svc.logs as InMemoryLogSource
    renderApp('/app/overlay', svc)
    const region = await screen.findByRole('region', { name: 'Your overlay' })
    expect(within(region).getByText(/^No drafts yet\./)).toBeInTheDocument()
    await screen.findByRole('list', { name: 'Pack, best first' })
    // Takes the top pick (the Leviathan), then the draft completes.
    await act(async () => {
      logs.append(`${pickLine(8, 1, 1)}\n`)
      await new Promise((r) => setTimeout(r, 1100))
    })
    await act(async () => {
      logs.append(`${doneLine([8])}\n`)
      await new Promise((r) => setTimeout(r, 1100))
    })
    await waitFor(() => expect(svc.overlayUsage!.drafts()).toHaveLength(1))
    expect(svc.overlayUsage!.drafts()[0]).toMatchObject({ event: EVENT, set: 'TST', packs: 1, picks: 1, top: 1 })
    const stat = (label: string) => within(region).getByText(label).nextElementSibling
    expect(stat('Drafts assisted')).toHaveTextContent('1')
    expect(stat('Took the top pick')).toHaveTextContent('100%')
    expect(within(region).getByText(/By set: Test Set 1\./)).toBeInTheDocument()
    expect(within(region).getByText(/Counted on this device only\./)).toBeInTheDocument()
  }, 15_000)

  it('a draft already finished when the overlay first sees it is not counted', async () => {
    const svc = services([packLine([8, 2], 1, 1, []), doneLine([8])])
    renderApp('/app/overlay', svc)
    // Copy that points at Sync says where it is.
    expect(await screen.findByText(/Draft complete: 1 cards picked/)).toHaveTextContent('after a Sync in the top bar.')
    expect(svc.overlayUsage!.drafts()).toEqual([])
  })
})

describe('one screen or two', () => {
  const stubPip = () => {
    const requests: { width: number; height: number }[] = []
    Object.defineProperty(window, 'documentPictureInPicture', { configurable: true, value: { requestWindow: async (o: { width: number; height: number }) => (requests.push(o), Promise.reject(new DOMException('no', 'NotAllowedError'))) } })
    return requests
  }

  it('One screen opens the pop-up small and shows the windowed-mode tip once; Two screens opens it full size', async () => {
    const user = userEvent.setup()
    const requests = stubPip()
    const { services: svc } = renderApp('/app/overlay', services([packLine([2, 3], 1, 1, [])]))
    const group = await screen.findByRole('group', { name: 'Screens' })
    expect(screen.queryByText('Playing on one screen?')).toBeNull()
    await user.click(within(group).getByRole('button', { name: 'One screen' }))
    expect(svc.settings.get().overlayLayout).toBe('one')
    expect(screen.getByText('Playing on one screen?').parentElement).toHaveTextContent('Set Arena to Windowed or Borderless (Options › Graphics), so the overlay stays on top. On a Mac, don’t use macOS full screen (the green button).')
    await user.click(screen.getByRole('button', { name: 'Pop out' }))
    await user.click(screen.getByRole('button', { name: 'Got it' }))
    expect(screen.queryByText('Playing on one screen?')).toBeNull()
    expect(svc.settings.get().oneScreenTipSeen).toBe(true)
    await user.click(within(group).getByRole('button', { name: 'Two screens' }))
    await user.click(screen.getByRole('button', { name: 'Pop out' }))
    expect(requests).toEqual([{ width: 300, height: 420 }, { width: 360, height: 560 }])
  })

  it('says the overlay only shows information', async () => {
    renderApp('/app/overlay', services(null))
    expect(await screen.findByText('It only shows information. It never clicks or picks for you.')).toBeInTheDocument()
  })
})
