import { renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import { currentUiScale, useApplyAppearance } from './useUiScale'

const html = document.documentElement

it('applies the scale and the highlight to the page, and takes them off again when the app goes', () => {
  const { rerender, unmount } = renderHook(({ scale, highlight }) => useApplyAppearance(scale, highlight), { initialProps: { scale: 1.3, highlight: true } })
  expect(html.style.getPropertyValue('zoom')).toBe('1.3')
  expect(currentUiScale()).toBe(1.3)
  expect(html).toHaveAttribute('data-highlight-clickable')

  rerender({ scale: 1, highlight: false })
  expect(html.style.getPropertyValue('zoom')).toBe('')
  expect(currentUiScale()).toBe(1)
  expect(html).not.toHaveAttribute('data-highlight-clickable')

  rerender({ scale: 1.5, highlight: true })
  unmount()
  expect(html.style.getPropertyValue('zoom')).toBe('')
  expect(html.style.getPropertyValue('--ui-scale')).toBe('')
  expect(html).not.toHaveAttribute('data-highlight-clickable')
})
