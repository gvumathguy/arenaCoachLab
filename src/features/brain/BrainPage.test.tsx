import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { BRAIN_ENTRIES } from '../../core/brain/entries'
import { fmtRange, totals } from '../../core/brain/brainLog'
import { renderApp } from '../../test/renderApp'

const t = totals(BRAIN_ENTRIES)

describe('BrainPage', () => {
  it('says plainly that the figures are estimates', async () => {
    renderApp('/app/brain')
    expect(await screen.findByText(/estimates, not measurements/i)).toBeInTheDocument()
  })
  it('shows saved, lost and net ranges from the entries', async () => {
    renderApp('/app/brain')
    expect(await screen.findByTestId('brain-saved')).toHaveTextContent(fmtRange(t.saved))
    expect(screen.getByTestId('brain-lost')).toHaveTextContent(fmtRange(t.lost))
    expect(screen.getByTestId('brain-net')).toHaveTextContent(fmtRange(t.net))
  })
  it('lists every entry with its basis and the word estimate', async () => {
    renderApp('/app/brain')
    const list = await screen.findByRole('list', { name: /brain entries/i })
    const items = within(list).getAllByRole('listitem')
    expect(items).toHaveLength(BRAIN_ENTRIES.length)
    items.forEach((li, i) => {
      expect(li).toHaveTextContent(BRAIN_ENTRIES[i].basis)
      if (BRAIN_ENTRIES[i].verdict !== 'n/a') expect(li).toHaveTextContent(/estimate/i)
    })
  })
  it('filters by verdict', async () => {
    renderApp('/app/brain')
    await userEvent.click(await screen.findByRole('button', { name: /conflicted/i }))
    await waitFor(() =>
      expect(within(screen.getByRole('list', { name: /brain entries/i })).getAllByRole('listitem')).toHaveLength(t.byVerdict.conflicted))
  })
  it('keeps the verdict filter for the session after leaving the page', async () => {
    renderApp('/app/brain')
    await userEvent.click(await screen.findByRole('button', { name: /conflicted/i }))
    const sections = () => screen.getByRole('navigation', { name: /sections/i })
    await userEvent.click(within(sections()).getByRole('link', { name: /ladders/i }))
    await screen.findByRole('heading', { level: 1, name: /ladders/i })
    // The Brain page has really unmounted (not just mid-exit), so coming back is a fresh mount.
    await waitFor(() => expect(screen.queryByRole('list', { name: /brain entries/i })).toBeNull())
    await userEvent.click(within(sections()).getByRole('link', { name: /brain/i }))
    expect(await screen.findByRole('button', { name: /conflicted/i })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() =>
      expect(within(screen.getByRole('list', { name: /brain entries/i })).getAllByRole('listitem')).toHaveLength(t.byVerdict.conflicted))
  })

  it('shows markdown links in entries as links, never as raw syntax', async () => {
    renderApp('/app/brain')
    const link = await screen.findByRole('link', { name: 'sssBrain#4' })
    expect(link).toHaveAttribute('href', 'https://github.com/schroederssoftwaresolutionsllc/sssBrain/pull/4')
    expect(screen.getByRole('main').textContent).not.toMatch(/\]\(https?:/)
  })
})
