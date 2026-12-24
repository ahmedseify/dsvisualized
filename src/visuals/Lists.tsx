import { useLayoutEffect, useRef, useState } from 'react'
import { animate, AnimatePresence, motion } from 'framer-motion'
import { addr, type Item } from '../engine/model'
import { type Drawing, ValueText, Arrow, Tag } from './shared'

type Point = { x: number; y: number }
type Positions = Record<number, Point>
// One clock interpolates every endpoint and node, even on a mid-move scrub.
function usePositions(goal: Positions, duration: number) {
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
export function listDimensions({ step, req, initial }: Drawing) {
  const k = step.state.kind
  const dbl = k === 'doubly' || k === 'circularDoubly'
  const ring = k === 'circularDoubly' || k === 'circularSingly'
  const row = step.state.slots.filter((x): x is Item => !!x)
  const staged =
    req.op === 'insert' &&
    step.state.slots.length <= initial.size &&
    !step.floating &&
    step.status === 'active' &&
    req.index! >= 0 &&
    req.index! <= initial.size
  const floating =
    step.floating ?? (staged ? { id: initial.seq + 1, value: req.value!, next: null } : undefined)
  const width = dbl ? 162 : 124,
    gap = 74
  const stride = width + gap
  const w = Math.max(520, Math.max(1, row.length) * stride - gap + (ring ? 118 : dbl ? 244 : 151))
  const reversing = req.op === 'reverse'
  const h = (floating ? 367 : 274) + (ring ? 82 : 0) + (reversing ? 64 : 0)
  const y = (floating ? 119 : 139) + (ring ? 42 : 0) + (reversing ? 32 : 0)
  const x0 = (w - (row.length - 1) * stride) / 2 - (ring || dbl ? 0 : 45)
  const at = step.at ?? req.index ?? row.length
  const goal: Positions = {}
  row.forEach((n, i) => {
    goal[n.id] = { x: x0 + i * stride, y }
  })
  if (floating) {
    const x = Math.min(w - width / 2 - 55, Math.max(width / 2 + 55, x0 + (at - 0.5) * stride))
    goal[floating.id] = { x, y: y + 162 }
  }
  return { row, w, h, dbl, ring, staged, floating, width, goal }
}

export function ListDrawing(p: Drawing) {
  const { row, dbl, ring, staged, floating, width, goal, w } = listDimensions(p)
  const { step, req, marker, duration, addresses } = p
  const { state: s, edge } = step
  const positions = usePositions(goal, duration)
  const half = width / 2
  const all = floating ? [...row, floating] : row
  const ports = dbl ? (['next', 'prev'] as const) : (['next'] as const)
  function wire(n: Item, field: 'next' | 'prev') {
    const dir = field === 'next' ? 1 : -1
    const { x, y } = positions[n.id]
    const sy = y + (dbl ? dir * -10 : 0),
      sx = x + dir * (half - 21)
    const to = n[field]
    const dest = to ? positions[to] : null
    const changing = edge?.id === n.id && edge.field === field
    const color = changing
      ? edge.from === edge.to
        ? 'examined'
        : edge.to === to
          ? 'inserted'
          : 'deleted'
      : 'pointer'
    const key = n.id + field + to
    if (!dest) {
      if (n === floating && staged) return null
      const space = dir === 1 ? w - sx : sx
      const compact =
        space < 128 ||
        n === floating ||
        row.some(
          (it) =>
            Math.abs(positions[it.id].x - (x + dir * (width + 74))) < 24 &&
            Math.abs(positions[it.id].y - y) < 35,
        )
      if (compact)
        return (
          <text key={key} x={sx + dir * 32} textAnchor="middle" y={sy + 5} className="svg-null">
            ∅
          </text>
        )
      return (
        <g key={key}>
          <Arrow d={`M${sx} ${sy} h${dir * 46}`} color={color} marker={marker} duration={duration} />
          <text
            x={sx + dir * 55}
            y={sy + 5}
            textAnchor={dir === 1 ? 'start' : 'end'}
            className="svg-null"
          >
            nullptr
          </text>
        </g>
      )
    }
    const tx = dest.x - dir * (half + 5),
      ty = dest.y + (dbl ? dir * -10 : 0)
    let d = ''
    if (Math.abs(ty - sy) > 12) {
      // Enter from the side when rising so the link clears the address beneath the target.
      const endY = ty > sy ? dest.y - 44 : ty
      const endX = ty > sy ? dest.x - dir * 16 : tx
      const bend = ty > sy ? endX : endX - dir * 53
      d = `M${sx} ${sy} C${sx + dir * 55} ${sy} ${bend} ${ty > sy ? sy : endY + 28} ${endX} ${endY}`
    } else if (
      req.op === 'reverse' &&
      dir * (dest.x - x) < 0 &&
      Math.abs(dest.x - x) <= width + 75 &&
      row.length > 1
    ) {
      // A reversed link loops around its own source only. Keep longer ring
      // links outside this lane so each arrow remains individually traceable.
      const level = y - dir * (dir > 0 ? 126 : 121)
      const start = x + dir * (half + 17),
        end = dest.x + dir * (half + 5)
      const bend = end + dir * 22
      const finish = ty - dir * 21
      d = `M${sx} ${sy} H${start - dir * 12} Q${start} ${sy} ${start} ${sy - dir * 14} V${level + dir * 14} Q${start} ${level} ${start - dir * 14} ${level} H${bend + dir * 13} Q${bend} ${level} ${bend} ${level + dir * 14} V${finish - dir * 12} Q${bend} ${finish} ${end} ${finish}`
    } else if (dir * (tx - sx) > 0 && dir * (tx - sx) < 145) {
      d = `M${sx} ${sy} C${(sx + tx) / 2} ${sy} ${(sx + tx) / 2} ${ty} ${tx} ${ty}`
    } else {
      const lane = req.op === 'reverse' && ring ? (dir * (dest.x - x) > 0 ? 179 : 151) : 124
      const level = dir > 0 ? Math.min(ty, sy) - lane : Math.max(ty, sy) + lane - 12
      const turn = dir * 51
      const curve = Math.sign(tx - sx) * 20
      const start = sx + turn,
        finish = tx - turn + dir * 20
      d = `M${sx} ${sy} C${start} ${sy} ${start} ${sy} ${start} ${level + dir * 24} Q${start} ${level} ${start + curve} ${level} H${finish - curve} Q${finish} ${level} ${finish} ${level + dir * 24} C${finish} ${ty} ${finish} ${ty} ${tx} ${ty}`
    }
    return <Arrow key={key} marker={marker} color={color} d={d} duration={duration} />
  }
  return (
    <>
      {!row.length && (
        <text x={w / 2} y={148} className="svg-null" textAnchor="middle">
          head = tail = nullptr
        </text>
      )}
      {all.map((n) => {
        const { x, y } = positions[n.id]
        const fresh = n === floating && step.tone !== 'deleted'
        const marked = step.focus?.includes(n.id)
        const tone = fresh ? 'inserted' : marked ? (step.tone ?? 'selected') : 'selected'
        const left = dbl ? -half + 42 : -half,
          right = half - 42
        const ends = [s.head === n.id ? 'head' : '', s.tail === n.id ? 'tail' : ''].filter(Boolean)
        const highlight = marked && tone !== 'selected'
        return (
          <g key={n.id} transform={`translate(${x} ${y})`} className={'node ' + tone}>
            <title>{`${n.value} · ${addr(n.id)} · next → ${addr(n.next)}${dbl ? ' · prev → ' + addr(n.prev) : ''}`}</title>
            <rect x={-half} y={-29} height="76" width={width} rx="13" className="depth" />
            <rect x={-half} y={-38} height="76" width={width} rx="12" className="face" />
            <rect
              x={-half + 1}
              y={-37}
              height="74"
              width={width - 2}
              rx="11"
              fill={`url(#${marker}-shine)`}
            />
            {ports.map((field) => {
              const dir = field === 'next' ? 1 : -1
              const side = (half - 42) * dir
              const focus = edge?.id === n.id && edge.field === field
              return (
                <g
                  key={field}
                  className={focus ? 'examined' : fresh || tone === 'deleted' ? tone : 'pointer'}
                >
                  <path
                    d={`M${side} -37 h${30 * dir} q${11 * dir} 0 ${11 * dir} 11 v52 q0 11 ${dir * -11} 11 h${-30 * dir}Z`}
                    className="port"
                  />
                  <path d={`M${side} -37 v74`} className="partition" />
                  <circle cx={(half - 21) * dir} cy={dbl ? -dir * 10 : 0} r="7" className="socket" />
                  <title>{field + ' → ' + addr(n[field])}</title>
                </g>
              )
            })}
            <rect
              x={-half}
              y={-38}
              height="76"
              width={width}
              rx="12"
              fill="none"
              className="outline-node"
              strokeWidth={highlight ? 3 : 2}
            />
            <ValueText x={(left + right) / 2} y={0} value={n.value} size={30} max={right - left - 12} />
            {n !== floating && (
              <>
                {ends.length > 0 && (
                  <Tag x={0} y={-93} label={ends.join(' · ')} marker={marker} end={-45} />
                )}
                {addresses && (
                  <text x="0" y={73} className="address" textAnchor="middle">
                    {addr(n.id)}
                  </text>
                )}
              </>
            )}
            {n === floating && (
              <>
                <text x="0" y={73} textAnchor="middle" className="floating-name">
                  {step.tone === 'deleted' ? 'temp' : 'newNode'}
                  {!staged && addresses ? ' · ' + addr(n.id) : ''}
                </text>
                {staged && row.length > 0 && (
                  <Arrow
                    d={
                      req.index === 0
                        ? 'M-21 -50 Q-21 -95 -93 -114'
                        : req.index === row.length
                          ? 'M0 -50 V-119'
                          : 'M0 -50 V-140'
                    }
                    marker={marker}
                    color="inserted"
                    dash
                    duration={duration}
                  />
                )}
              </>
            )}
          </g>
        )
      })}
      {['current', 'previous', 'temp', 'newNode'].map((name, _, names) => {
        const node = row.find((n) => step.vars?.[name] === addr(n.id))
        if (!node) return null
        const same = names.filter((key) => step.vars?.[key] === addr(node.id))
        const offset = (same.indexOf(name) - (same.length - 1) / 2) * (same.length === 3 ? 59 : 78)
        const { x, y } = goal[node.id]
        return (
          <motion.text
            key={name}
            className="reference"
            textAnchor="middle"
            initial={false}
            animate={{ x: x + offset, y: y + (addresses ? 98 : 75) }}
            transition={{ duration, ease: [0.22, 0.72, 0.25, 1] }}
            style={{ fontSize: same.length === 3 ? 12 : 15 }}
          >
            {name}
          </motion.text>
        )
      })}
      <AnimatePresence initial={false}>
        {all.flatMap((n) => ports.map((field) => wire(n, field)))}
      </AnimatePresence>
      {step.status === 'error' && (
        <motion.rect
          x={10}
          y={85}
          width={w - 20}
          height={160}
          fill="none"
          stroke="var(--red)"
          strokeDasharray="6 6"
          rx={16}
        />
      )}
    </>
  )
}
