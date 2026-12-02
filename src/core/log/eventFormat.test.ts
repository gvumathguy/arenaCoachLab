import { describe, expect, it } from 'vitest'
import { boFromWinCondition } from './eventFormat'

describe('boFromWinCondition', () => {
  const cases: [string | undefined, 'Bo1' | 'Bo3' | undefined][] = [
    ['MatchWinCondition_Best2of3', 'Bo3'],
    ['matchwincondition_best2of3', 'Bo3'],
    ['MatchWinCondition_SingleElimination', 'Bo1'],
    ['MatchWinCondition_Best1of1', 'Bo1'],
    ['MatchWinCondition_Best3of5', undefined],
    ['MatchWinCondition_Something', undefined],
    ['', undefined],
    [undefined, undefined],
  ]
  for (const [input, bo] of cases) it(`${input ?? 'missing'} → ${bo ?? 'unknown'}`, () => expect(boFromWinCondition(input)).toBe(bo))
})
