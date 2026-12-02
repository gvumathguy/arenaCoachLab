import { act, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useSessionState } from './useSessionState'

afterEach(() => { vi.restoreAllMocks(); sessionStorage.clear() })

const isVerdict = (v: unknown): v is string => v === 'all' || v === 'helped'

it('starts at the default in a fresh session', () => {
  const { result } = renderHook(() => useSessionState('t-key', 'all'))
  expect(result.current[0]).toBe('all')
})

it('keeps the value for the session, so a later mount reads it back', () => {
  const first = renderHook(() => useSessionState('t-key', 'all'))
  act(() => first.result.current[1]('helped'))
  expect(first.result.current[0]).toBe('helped')
  first.unmount()
  const again = renderHook(() => useSessionState('t-key', 'all'))
  expect(again.result.current[0]).toBe('helped')
})

it('ignores a stored value the guard rejects', () => {
  sessionStorage.setItem('t-key', JSON.stringify('nonsense'))
  const { result } = renderHook(() => useSessionState('t-key', 'all', isVerdict))
  expect(result.current[0]).toBe('all')
})

it('ignores a stored value that is not JSON', () => {
  sessionStorage.setItem('t-key', '{oops')
  const { result } = renderHook(() => useSessionState('t-key', 'all'))
  expect(result.current[0]).toBe('all')
})

it('works when storage throws (sandboxed frames, private modes)', () => {
  vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('denied') })
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('denied') })
  const { result } = renderHook(() => useSessionState('t-key', 'all'))
  expect(result.current[0]).toBe('all')
  act(() => result.current[1]('helped'))
  expect(result.current[0]).toBe('helped')
})
