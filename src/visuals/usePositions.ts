import { useLayoutEffect, useRef, useState } from 'react'
import { animate } from 'framer-motion'

type Point = { x: number; y: number }
export type Positions = Record<number, Point>
// One clock interpolates every endpoint and node, even on a mid-move scrub.
export function usePositions(goal: Positions, duration: number) {
  const [pos, set] = useState(goal)
  const last = useRef(pos)
  const key = JSON.stringify(goal)
  useLayoutEffect(() => {
    const from = last.current
    const update = (t: number) => {
      const next: Positions = {}
      Object.entries(goal).forEach(([id, b]) => {
        const a = from[+id] ?? b
        next[+id] = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
      })
      last.current = next
      set(next)
    }
    if (!duration) {
      update(1)
      return
    }
    const movement = animate(0, 1, { duration, ease: [0.22, 0.72, 0.25, 1], onUpdate: update })
    return () => movement.stop()
  }, [key, duration])
  return { ...goal, ...pos }
}
