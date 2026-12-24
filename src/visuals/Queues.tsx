import { useLayoutEffect } from 'react'
import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion'
import { hex, type Item, type Tone } from '../engine/model'
import { Arrow, Tag, ValueText, type Drawing } from './shared'
import './queues.css'

const ease = [0.22, 0.72, 0.25, 1] as const
const radians = Math.PI / 180

function rowLayout({ step, req, addresses, initial }: Drawing) {
  const s = step.state
  const ranked = s.kind === 'priority'
  const cell = ranked ? 108 : 90
  const stride = cell + 8
  const half = ranked ? 51 : 36
  const columns = s.capacity > 8 ? Math.ceil(s.capacity / 2) : s.capacity
  const rows = Math.ceil(s.capacity / columns)
  const pending =
    req.op === 'enqueue' &&
    step.status === 'active' &&
    s.seq === initial.seq &&
    initial.rear < s.capacity - 1
  const staged =
    step.floating ??
    (pending
      ? {
          id: initial.seq + 1,
          value: req.value!,
          priority: req.priority,
          order: initial.seq + 1,
        }
      : undefined)
  const stageIndex = step.at ?? initial.rear + 1
  const bottom = half + (addresses ? 34 : 13)
  const stageOffset = bottom + half + 52
  const pitch = half + 105 + bottom + 20
  const w = Math.max(460, columns * stride + 160)
  const h = rows * pitch + (staged ? half * 2 + 62 : 0)
  const point = (i: number) => ({
    x: w / 2 + ((i % columns) - (columns - 1) / 2) * stride,
    y: half + 105 + Math.floor(i / columns) * pitch,
  })
  return { w, h, columns, cell, half, stride, ranked, staged, stageIndex, stageOffset, point }
}

function ringLayout({ step, addresses }: Drawing) {
  const n = step.state.capacity
  const radius = Math.max(118, 16.25 * n)
  const cx = radius + 158
  const row = n > 9 ? 47 : 55
  const h = Math.max(2 * (radius + 116), n * row + 72)
  const mx = 2 * cx + 66
  return { w: mx + (addresses ? 146 : 70), h, radius, cx, cy: h / 2, mx, row }
}

export function queueDimensions(p: Drawing) {
  return p.step.state.kind === 'circularQueue' ? ringLayout(p) : rowLayout(p)
}

function ends(p: Drawing) {
  const { front, rear } = p.step.state
  if (front === rear) return [{ name: 'FRONT · REAR', index: front }]
  return [
    { name: 'FRONT', index: front },
    { name: 'REAR', index: rear },
  ].filter((end) => end.index >= 0)
}

function activeTone({ step }: Drawing, index: number): Tone | undefined {
  if (step.status === 'error') return 'deleted'
  const item = step.state.slots[index]
  if (step.slot === index || (item && step.focus?.includes(item.id))) return step.tone ?? 'selected'
}

function Face({
  width,
  half,
  marker,
  active,
}: {
  width: number
  half: number
  marker: string
  active: boolean
}) {
  const x = -width / 2
  const depth = half <= 25 ? 4 : 7
  return (
    <>
      <rect x={x} y={-half + depth} width={width} height={half * 2} rx={9} className="depth" />
      <rect x={x} y={-half} width={width} height={half * 2} rx={9} className="face" />
      <rect
        x={x + 1}
        y={-half + 1}
        width={width - 2}
        height={half * 2 - 2}
        rx={8}
        fill={`url(#${marker}-shine)`}
      />
      <rect
        x={x}
        y={-half}
        width={width}
        height={half * 2}
        rx={9}
        className="outline-node"
        fill="none"
        strokeWidth={active ? 3 : 1.7}
      />
    </>
  )
}

function Vacant({
  width,
  half,
  tone,
  unused = false,
  ring = false,
}: {
  width: number
  half: number
  tone?: Tone
  unused?: boolean
  ring?: boolean
}) {
  return (
    <g className={`q-vacant ${tone ?? ''}`}>
      <rect
        x={-width / 2}
        y={-half}
        width={width}
        height={half * 2 + 4}
        rx={9}
        stroke={tone ? 'var(--tone)' : 'var(--muted)'}
        strokeWidth={tone ? 2.5 : 1.5}
      />
      {unused ? (
        <text y={6} textAnchor="middle" className="q-caption">
          unused
        </text>
      ) : (
        <path
          d={ring ? 'M-7 11 h14' : 'M-7 2 h14'}
          stroke="var(--muted)"
          strokeWidth={2}
          strokeLinecap="round"
        />
      )}
    </g>
  )
}

function RowDrawing(p: Drawing) {
  const { step, marker, duration, addresses } = p
  const { state: s } = step
  const { w, h, columns, cell, half, stride, ranked, staged, stageIndex, stageOffset, point } =
    rowLayout(p)
  const rowEnd = point(columns - 1).x + stride / 2
  const xOut = point(0).x - stride / 2
  const yOut = point(0).y
  const yIn = point(s.capacity - 1).y
  const transition = { duration, ease }
  const address = (i: number) => hex(s.base + i * (ranked ? 12 : 4))
  const items = s.slots.flatMap((item, i) => (item ? [{ item, i, floating: false }] : []))
  if (staged) items.push({ item: staged, i: stageIndex, floating: true })
  const activeRow = staged ? Math.floor(stageIndex / columns) : -1

  return (
    <g>
      {s.slots.map((item, i) => {
        const { x, y } = point(i)
        const tone = activeTone(p, i)
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <text className={`q-index ${tone ? 'active' : ''}`} y={-half - 16} textAnchor="middle">
              {i}
            </text>
            {!item && <Vacant width={cell} half={half} tone={tone} unused={!ranked && i < s.front} />}
            {addresses && (
              <text y={half + 30} className="address" textAnchor="middle">
                {address(i)}
              </text>
            )}
          </g>
        )
      })}
      <g transform={`translate(${xOut - 12} ${yOut})`}>
        <text textAnchor="middle" x={-23} y={-12} className="q-direction">
          OUT
        </text>
        <Arrow d="M0 3 H-45" marker={marker} duration={duration} />
      </g>
      <g transform={`translate(${rowEnd + 12} ${yIn})`}>
        <text textAnchor="middle" x={23} y={-12} className="q-direction">
          IN
        </text>
        <Arrow d="M45 3 H0" marker={marker} duration={duration} />
      </g>
      <AnimatePresence initial={false}>
        {items.map(({ item, i, floating }) => {
          const origin = point(i)
          const x = origin.x
          const y = floating ? point(s.capacity - 1).y + stageOffset : origin.y
          const departing = floating && step.tone === 'deleted'
          const tone = floating ? (departing ? 'deleted' : 'inserted') : activeTone(p, i)
          const priority = `Priority ${item.priority}`
          const arrival = `Arrival #${item.order}`
          return (
            <motion.g
              key={item.id}
              className={`node ${tone ?? 'selected'}`}
              initial={{ x, y: y + 22, opacity: 0 }}
              animate={{ x, y, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={transition}
            >
              <title>{`${item.value}${ranked ? ' · ' + priority + ' · ' + arrival : ''}${floating ? '' : ' · ' + address(i)}`}</title>
              <Face width={cell} half={half} marker={marker} active={!!tone} />
              <ValueText x={0} y={ranked ? -24 : 0} value={item.value} size={28} max={cell - 14} />
              {ranked && (
                <>
                  <path d="M-53 -4 H53" className="partition" />
                  <text
                    y={17}
                    textAnchor="middle"
                    className="q-detail"
                    fontSize={Math.min(15, 169 / priority.length)}
                  >
                    {priority}
                  </text>
                  <text
                    y={37}
                    textAnchor="middle"
                    className="q-detail"
                    fontSize={Math.min(14, 169 / arrival.length)}
                  >
                    {arrival}
                  </text>
                </>
              )}
              {floating && activeRow === Math.floor((s.capacity - 1) / columns) && (
                <Arrow
                  d={departing ? `M0 ${-half - 44} v30` : `M0 ${-half - 12} v-28`}
                  color={departing ? 'deleted' : 'inserted'}
                  marker={marker}
                  duration={duration}
                />
              )}
            </motion.g>
          )
        })}
      </AnimatePresence>
      {ends(p).map(({ name, index }) => (
        <motion.g key={name} initial={false} animate={point(index)} transition={transition}>
          <Tag x={0} y={-half - 74} label={name} marker={marker} end={-half - 37} />
        </motion.g>
      ))}
      {s.rear < 0 && (
        <text
          x={w / 2}
          y={yOut - half - 69}
          dx={columns < 3 ? 110 : 50}
          textAnchor="middle"
          className="reference"
        >
          REAR = −1
        </text>
      )}
      {step.status === 'error' && (
        <rect
          x={xOut - 5}
          y={yOut - half - 8}
          width={rowEnd - xOut + 10}
          height={h - yOut + half - (addresses ? 38 : 18)}
          rx={15}
          className="q-error"
        />
      )}
    </g>
  )
}

// Unwrap the target angle relative to the current position. Crossing the
// last slot animates one sector clockwise, and a backward step retraces it.
function RingPointer({
  angle,
  name,
  radius,
  duration,
  marker,
}: {
  angle: number
  name: string
  radius: number
  duration: number
  marker: string
}) {
  const turn = useMotionValue(angle)
  useLayoutEffect(() => {
    const from = turn.get()
    const delta = angle - from
    const target = angle - 360 * Math.round(delta / 360)
    if (!duration) {
      turn.set(target)
      return
    }
    const movement = animate(turn, target, { duration, ease })
    return () => movement.stop()
  }, [turn, angle, duration])
  const x = useTransform(turn, (a) => Math.sin(a * radians) * (radius + 86))
  const y = useTransform(turn, (a) => -Math.cos(a * radians) * (radius + 86))
  const x2 = useTransform(turn, (a) => Math.sin(a * radians) * (radius + 47))
  const y2 = useTransform(turn, (a) => -Math.cos(a * radians) * (radius + 47))
  const width = name.length * 9 + 24
  return (
    <g className="pointer">
      <motion.line
        x1={x}
        y1={y}
        x2={x2}
        y2={y2}
        stroke="var(--tone)"
        strokeWidth="2.3"
        markerEnd={`url(#${marker}-pointer)`}
      />
      <motion.g style={{ x, y }}>
        <rect x={-width / 2} y={-16} width={width} height={32} rx={8} className="tag" />
        <text y={5} className="tag-label" textAnchor="middle">
          {name}
        </text>
      </motion.g>
    </g>
  )
}

function RingDrawing(p: Drawing) {
  const { step, marker, duration, addresses } = p
  const { state: s } = step
  const { radius, cx, cy, mx, row } = ringLayout(p)
  const memoryTop = cy + 21 - ((s.capacity - 1) * row) / 2
  const inner = radius - 59
  const full = s.size === s.capacity
  const angle = (i: number) => (360 * i) / s.capacity
  const point = (i: number) => ({
    x: cx + Math.sin(angle(i) * radians) * radius,
    y: cy - Math.cos(angle(i) * radians) * radius,
  })
  const memory = (i: number) => ({ x: mx, y: memoryTop + i * row })
  const memoryHalf = row / 2 - 5
  const transition = { duration, ease }
  const items = s.slots.flatMap((item, i) => (item ? [{ item, i }] : []))

  return (
    <>
      <g transform={`translate(${cx} ${cy})`}>
        <circle r={radius} className={step.status === 'error' ? 'q-error' : 'q-orbit'} />
        <Arrow
          d={`M${inner * 0.34} ${-inner * 0.94} A${inner} ${inner} 0 1 1 ${-inner * 0.34} ${-inner * 0.94}`}
          marker={marker}
          duration={duration}
        />
        <text y={-8} textAnchor="middle" className="q-direction">
          {full ? 'FULL' : !s.size ? 'EMPTY' : 'SIZE'}
        </text>
        <text y={21} textAnchor="middle" className="q-size">
          {s.size} / {s.capacity}
        </text>
      </g>
      <text x={mx} y={memoryTop - row / 2 - 15} className="q-caption" textAnchor="middle">
        Array memory
      </text>
      {s.slots.map((item, i) => {
        const orbit = point(i)
        const mem = memory(i)
        const tone = activeTone(p, i)
        return (
          <g key={i}>
            {!item && (
              <g transform={`translate(${orbit.x} ${orbit.y})`}>
                <Vacant width={74} half={31} tone={tone} ring />
                <text y={-9} className="q-ring-index" textAnchor="middle">
                  {i}
                </text>
              </g>
            )}
            <g transform={`translate(${mem.x} ${mem.y})`}>
              <text className={`q-index ${tone ? 'active' : ''}`} textAnchor="end" x={-59} y={6}>
                {i}
              </text>
              {!item && <Vacant width={90} half={memoryHalf} tone={tone} />}
              {addresses && (
                <text className="address" x={59} y={5}>
                  {hex(s.base + i * 4)}
                </text>
              )}
            </g>
          </g>
        )
      })}
      <AnimatePresence initial={false}>
        {items.map(({ item, i }) => {
          const orbit = point(i)
          const mem = memory(i)
          const tone = activeTone(p, i)
          return (
            <motion.g
              key={item.id}
              className={`node ${tone ?? 'selected'}`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={transition}
            >
              <motion.g
                animate={orbit}
                initial={{ x: cx + (orbit.x - cx) * 1.25, y: cy + (orbit.y - cy) * 1.25 }}
                transition={transition}
              >
                <title>{`data[${i}] = ${item.value} · ${hex(s.base + 4 * i)}`}</title>
                <Face width={74} half={31} marker={marker} active={!!tone} />
                <text y={-9} className="q-ring-index" textAnchor="middle">
                  {i}
                </text>
                <ValueText x={0} y={10} size={24} max={65} value={item.value} />
              </motion.g>
              <motion.g animate={mem} initial={{ x: mem.x + 15, y: mem.y }} transition={transition}>
                <Face width={90} half={memoryHalf} marker={marker} active={!!tone} />
                <ValueText x={0} y={0} size={22} max={82} value={item.value} />
              </motion.g>
            </motion.g>
          )
        })}
      </AnimatePresence>
      <g transform={`translate(${cx} ${cy})`}>
        {ends(p).map(({ name, index }) => (
          <RingPointer
            key={name}
            name={name}
            angle={angle(index)}
            radius={radius}
            duration={duration}
            marker={marker}
          />
        ))}
      </g>
    </>
  )
}

export function QueueDrawing(p: Drawing) {
  return p.step.state.kind === 'circularQueue' ? <RingDrawing {...p} /> : <RowDrawing {...p} />
}
