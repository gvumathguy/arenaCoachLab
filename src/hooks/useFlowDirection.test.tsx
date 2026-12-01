import { renderHook } from '@testing-library/react'
import { StrictMode, type ReactNode } from 'react'
import { expect, it } from 'vitest'
import { useFlowDirection } from './useFlowDirection'

const strict = ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>

it('is +1 going deeper and -1 going back, even under StrictMode double renders', () => {
  const { result, rerender } = renderHook(({ depth }) => useFlowDirection(depth), { initialProps: { depth: 1 }, wrapper: strict })
  rerender({ depth: 2 })
  expect(result.current).toBe(1)
  rerender({ depth: 1 })
  expect(result.current).toBe(-1)
  rerender({ depth: 3 })
  expect(result.current).toBe(1)
})
