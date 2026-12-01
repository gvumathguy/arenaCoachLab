import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { resetThemeCache, useTheme } from './useTheme'

afterEach(() => { vi.restoreAllMocks(); resetThemeCache() })

it('works when storage throws (sandboxed frames, private modes)', () => {
  resetThemeCache()
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
  const { result } = renderHook(() => useTheme())
  expect(result.current.theme).toBe('dark')
  act(() => result.current.toggle())
  expect(result.current.theme).toBe('light')
  expect(document.documentElement.dataset.theme).toBe('light')
})
