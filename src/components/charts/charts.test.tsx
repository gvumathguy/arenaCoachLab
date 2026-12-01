import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Bars } from './Bars'
import { Lines } from './Lines'

const noBad = (c: HTMLElement) => expect(c.innerHTML).not.toMatch(/NaN|Infinity/)

describe('charts', () => {
  it('Lines draws nothing broken with no data', () => {
    const { container } = render(<Lines label="Life" series={[{ name: 'You', values: [] }]} />)
    noBad(container)
    expect(screen.getByRole('img', { name: /life/i })).toBeInTheDocument()
  })
  it('Lines has a legend for two series and a table view', () => {
    const { container } = render(<Lines label="Life" series={[{ name: 'You', values: [20, 18, 12] }, { name: 'Them', values: [20, 15, 0] }]} />)
    noBad(container)
    const legend = container.querySelector('figcaption')!
    expect(within(legend).getByText('You')).toBeInTheDocument()
    expect(within(legend).getByText('Them')).toBeInTheDocument()
    expect(screen.getByRole('table', { hidden: true })).toBeInTheDocument()
  })
  it('keeps its screen-reader table inside a hidden wrapper (a bare table ignores the 1px box and stretched the page)', () => {
    const { container } = render(<Lines label="Rolling" series={[{ name: 'Win rate', values: Array.from({ length: 300 }, () => 0.5) }]} />)
    const table = container.querySelector('table')!
    expect(table.classList.contains('visually-hidden')).toBe(false)
    expect(table.parentElement!.classList.contains('visually-hidden')).toBe(true)
  })
  it('Bars shows a tooltip on hover and handles empty data', async () => {
    const { container } = render(<Bars label="Monthly win rate" data={[]} format={(v) => `${v}`} />)
    noBad(container)
    render(<Bars label="Monthly" data={[{ label: 'Sep', value: 0.6 }, { label: 'Oct', value: 0.4 }]} format={(v) => `${Math.round(v * 100)}%`} />)
    await userEvent.hover(screen.getByTestId('bar-0'))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Sep · 60%')
  })
})
