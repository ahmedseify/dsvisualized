import { AnimatePresence, motion } from 'framer-motion'
import { addr, type Tone } from '../engine/model'
import { children } from '../engine/treeData'
import { Arrow, Tag, ValueText, type Drawing } from './shared'
import { usePositions, type Positions } from './usePositions'

// Center parents over their children. Compare each shared level so sparse
// subtrees can nest without overlapping or reserving space for absent nodes.
export function treeDimensions({ step, addresses }: Drawing) {
  const s = step.state
  const nodes = new Map(s.slots.map((n) => [n!.id, n!]))
  const spacing = addresses ? 114 : 100
  function place(id?: number | null): Positions {
    if (!id) return {}
    const n = nodes.get(id)!
    const left = place(n.left),
      right = place(n.right)
    let shift = 63
    for (const a of Object.values(left))
      for (const b of Object.values(right)) {
        if (a.y === b.y) shift = Math.max(shift, (a.x - b.x + 126) / 2)
      }
    const result: Positions = { [id]: { x: 0, y: 0 } }
    for (const sub of [left, right])
      for (const [key, p] of Object.entries(sub))
        result[+key] = { x: p.x + (sub === left ? -shift : shift), y: p.y + spacing }
    return result
  }
  const goal = place(s.root)
  const points = Object.values(goal)
  const lo = Math.min(0, ...points.map((p) => p.x)),
    hi = Math.max(0, ...points.map((p) => p.x))
  const w = Math.max(360, hi - lo + 132)
  const h = Math.max(200, Math.max(0, ...points.map((p) => p.y)) + (addresses ? 155 : 136))
  for (const p of points) {
    p.x += (w - hi - lo) / 2
    p.y += 86
  }
  return { w, h, goal, nodes }
}

export function TreeDrawing(p: Drawing) {
  const { step, marker, duration, addresses } = p
  const { goal, nodes, w } = treeDimensions(p)
  const pos = usePositions(goal, duration)
  const root = step.state.root
  const focused = (id: number) => step.focus?.includes(id)
  const tone = (id: number): Tone =>
    focused(id) ? (step.tone ?? 'examined') : step.visited?.includes(id) ? 'inserted' : 'selected'
  const current = step.focus?.at(-1)
  const next = step.vars?.next
  const route = new Set<number>()
  const parents = new Map<number, number>()
  for (const n of nodes.values()) for (const id of children(n)) parents.set(id, n.id)
  let tip = current
  while (tip) {
    route.add(tip)
    tip = parents.get(tip)
  }
  const transition = { duration: duration * 0.75 }
  return (
    <>
      <Tag
        x={root ? pos[root].x : w / 2}
        y={23}
        label="root"
        end={root ? pos[root].y - 37 : 76}
        marker={marker}
      />
      {!root && (
        <text className="svg-null" textAnchor="middle" x={w / 2} y={100}>
          nullptr
        </text>
      )}
      <AnimatePresence initial={false}>
        {[...nodes.values()].flatMap((n) =>
          children(n).map((id) => {
            const a = pos[n.id],
              b = pos[id]
            const dir = n.left === id ? -1 : 1
            const dx = b.x - a.x
            const color: Tone =
              addr(id) === next ? 'examined' : route.has(id) ? 'inserted' : 'pointer'
            const path = `M${a.x + dir * 22} ${a.y + 20} C${a.x + dir * 52} ${a.y + 37} ${b.x - dx * 0.17} ${b.y - 67} ${b.x - dir * 12} ${b.y - 34}`
            return (
              <Arrow
                key={n.id + '-' + id}
                d={path}
                marker={marker}
                duration={duration}
                color={color}
              />
            )
          }),
        )}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {[...nodes.values()].map((n) => {
          const { x, y } = pos[n.id]
          const order = step.visited?.indexOf(n.id) ?? -1
          const pending = step.pending?.includes(n.id)
          return (
            <motion.g
              key={n.id}
              className={'node ' + tone(n.id)}
              transform={`translate(${x} ${y})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={transition}
            >
              <title>{`${n.value} · ${addr(n.id)} · left ${addr(n.left)} · right ${addr(n.right)}`}</title>
              <motion.circle
                r={37}
                fill="none"
                stroke={pending ? 'var(--violet)' : 'var(--tone)'}
                strokeWidth={2}
                strokeDasharray={pending ? '4 5' : undefined}
                initial={false}
                animate={{ opacity: focused(n.id) || pending ? 0.9 : 0 }}
                transition={transition}
              />
              <circle className="depth" cy={3} r={29} />
              <circle r={29} className="face outline-node" strokeWidth={2} />
              <circle r={28} fill={`url(#${marker}-shine)`} />
              <motion.g
                key={n.value}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={transition}
              >
                <ValueText x={0} y={0} size={24} max={50} value={n.value} />
              </motion.g>
              {addresses && (
                <text className="address" textAnchor="middle" y={54}>
                  {addr(n.id)}
                </text>
              )}
              {order >= 0 && (
                <motion.g initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={transition}>
                  <circle
                    cx={29}
                    cy={-20}
                    r={12}
                    fill="var(--tone)"
                    stroke="var(--stage)"
                    strokeWidth={2}
                  />
                  <text
                    x={29}
                    y={-16}
                    fontSize={12}
                    fontWeight={750}
                    fill="var(--stage)"
                    textAnchor="middle"
                  >
                    {order + 1}
                  </text>
                </motion.g>
              )}
            </motion.g>
          )
        })}
      </AnimatePresence>
    </>
  )
}
