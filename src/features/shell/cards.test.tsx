import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderApp } from '../../test/renderApp'

describe('cards', () => {
  it.each(['/app', '/app/constructed', '/app/limited', '/app/brawl', '/app/ladders'])('every card that links somewhere looks clickable (%s)', async (path) => {
    renderApp(path)
    const main = await screen.findByRole('main')
    await screen.findAllByRole('link')
    const cards = [...main.querySelectorAll('a')].filter((a) => /card|tile/.test(a.className))
    expect(cards.length).toBeGreaterThan(0)
    for (const a of cards) {
      expect(a, a.textContent ?? '').toHaveClass('card-link')
      expect(a.querySelector('.card-link__arrow'), a.textContent ?? '').not.toBeNull()
    }
  })

  it('info cards do not look clickable', async () => {
    renderApp('/app')
    const main = await screen.findByRole('main')
    await screen.findAllByRole('link')
    const info = [...main.querySelectorAll('.tile, .panel-card, .fcard')].filter((el) => el.tagName !== 'A')
    expect(info.length).toBeGreaterThan(0)
    for (const el of info) expect(el).not.toHaveClass('card-link')
  })
})
