import { useEffect, useRef } from 'react'

/**
 * +1 when the flow goes deeper (landing → dashboard → deck → coach), -1 when it goes back.
 * The ref holds the last *committed* depth and is only written in an effect, so a render that
 * runs twice (StrictMode, concurrent rendering) computes the same direction both times.
 */
export function useFlowDirection(depth: number): 1 | -1 {
  const committed = useRef(depth)
  useEffect(() => {
    committed.current = depth
  }, [depth])
  return depth >= committed.current ? 1 : -1
}
