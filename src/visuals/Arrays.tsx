import { AnimatePresence, motion } from 'framer-motion'
import { addr, bytes, hex, isStack, type Item } from '../engine/model'
import { Arrow, Tag, ValueText, type Drawing } from './shared'
import './arrays.css'

const stride = 100
const maxCols = 8
const ease = [0.22, 0.72, 0.25, 1] as const

function arrayLayout({ step, addresses }: Drawing) {
  const { state: s, buffer } = step
  const columns = Math.min(maxCols, Math.max(s.slots.length, buffer?.slots.length ?? 0))
  const rows = (count: number) => Math.ceil(count / columns)
  const rowH = addresses ? 168 : 144
  const first = buffer ? 112 : 150
  const rowCount = rows(s.slots.length)
  const halfGap = buffer ? 56 : 0
  const next = first + rowCount * rowH + halfGap
  return {
    w: Math.max(460, columns * stride + 54),
    h: next + rows(buffer?.slots.length ?? 0) * rowH - (addresses ? 54 : 50),
    columns,
    rowH,
    first,
    next,
  }
}

function ArrayCells(p: Drawing) {
  const { step, req, marker, duration, addresses, initial } = p
  const { state: s, buffer, slot, focus } = step
  const { w, columns, first, next, rowH } = arrayLayout(p)
  const transition = { duration, ease }
  const width = bytes[s.type]
  const validIndex = req.index != null && req.index >= 0 && req.index < s.slots.length
  const inserting =
    req.op === 'insert' &&
    step.status === 'active' &&
    !buffer &&
    !s.slots.some((it) => it?.id === initial.seq + 1)
  const selected = slot ?? (validIndex && !buffer ? req.index : undefined)
  const position = (i: number, count: number, y: number) => ({
    x: w / 2 + ((i % columns) - (Math.min(count, columns) - 1) / 2) * stride,
    y: y + Math.floor(i / columns) * rowH,
  })

  function block(slots: (Item | null)[], base: number, y: number, copy: boolean) {
    const point = (i: number) => position(i, slots.length, y)
    const origin = point(0)
    const target = selected != null && selected >= 0 && selected < slots.length ? point(selected) : null
    const title = copy ? 'New block' : step.released ? 'Released block' : 'Original block'
    const cols = Math.min(columns, slots.length)
    const released = !copy && !!buffer && !!step.released
    return (
      <g>
        {buffer && (
          <text x={origin.x - 46} y={y - 81} className="block-title">
            {title}
          </text>
        )}
        {slots.map((item, i) => {
          const { x, y } = point(i)
          const active = selected === i && (!copy || !!item)
          return (
            <g key={i} transform={`translate(${x} ${y})`}>
              <text className={`slot-index ${active ? 'active' : ''}`} textAnchor="middle" y={-54}>
                {i}
              </text>
              {!item && (
                <g className={`slot-empty ${released ? 'released' : ''}`}>
                  <rect x={-48} y={-36} width={96} height={76} rx={8} />
                  <path d="M-7 2 H7" strokeWidth={2} strokeLinecap="round" />
                </g>
              )}
              {addresses && (
                <text className="address" y={70} textAnchor="middle">
                  {hex(base + i * width)}
                </text>
              )}
            </g>
          )
        })}
        <AnimatePresence initial={false}>
          {slots.map((item, i) => {
            if (!item) return null
            const active = focus?.includes(item.id) || selected === i
            const tone = active ? (copy ? 'inserted' : (step.tone ?? 'selected')) : 'selected'
            const { x, y } = point(i)
            const from = copy ? position(i, s.slots.length, first) : { x, y: y - 32 }
            return (
              <motion.g
                key={item.id}
                className={`node ${tone}`}
                initial={{ ...from, opacity: 0 }}
                animate={{ x, y, opacity: 1 }}
                exit={{ opacity: 0, scale: 0.82 }}
                transition={transition}
              >
                <title>{`data[${i}] = ${item.value} · ${hex(base + i * width)}`}</title>
                <rect x={-48} y={-29} width={96} height={72} rx={8} className="depth" />
                <rect x={-48} y={-36} width={96} height={72} rx={8} className="face" />
                <rect x={-47} y={-35} width={94} height={70} rx={7} fill={`url(#${marker}-shine)`} />
                <rect
                  x={-48}
                  y={-36}
                  width={96}
                  height={72}
                  rx={8}
                  fill="none"
                  className="outline-node"
                  strokeWidth={active ? 3 : 1.7}
                />
                <ValueText x={0} y={0} value={item.value} size={27} max={80} />
              </motion.g>
            )
          })}
        </AnimatePresence>
        {target && !buffer && target.y === first && (
          <motion.g animate={{ x: target.x, y: target.y }} initial={false} transition={transition}>
            {inserting ? (
              <g className="node inserted">
                <rect x={-40} y={-139} width={80} height={38} rx={8} className="face" />
                <rect
                  x={-40}
                  y={-139}
                  width={80}
                  height={38}
                  rx={8}
                  className="outline-node"
                  fill="none"
                  strokeWidth={1.8}
                />
                <ValueText x={0} y={-120} value={req.value!} size={20} max={68} />
                <Arrow d="M0 -94 V-76" color="inserted" marker={marker} duration={duration} />
              </g>
            ) : (
              <Tag
                x={0}
                y={-115}
                label={`${step.vars?.i != null ? 'i' : 'index'} = ${selected}`}
                marker={marker}
                end={-76}
              />
            )}
          </motion.g>
        )}
        {target && (buffer || target.y !== first) && (
          <path d={`M${target.x - 6} ${target.y - 81} h12 l-6 8 Z`} fill="var(--violet)" />
        )}
        {step.status === 'error' && (
          <rect
            x={origin.x - 54}
            y={y - 44}
            width={cols * stride + 8}
            height={(Math.ceil(slots.length / columns) - 1) * rowH + 95}
            rx={12}
            className="array-error"
          />
        )}
      </g>
    )
  }
  return (
    <>
      {block(s.slots, s.base, first, false)}
      {buffer && block(buffer.slots, buffer.base, next, true)}
    </>
  )
}

function stackLayout({ step, initial, req }: Drawing) {
  const s = step.state
  const linked = s.kind === 'linkedStack'
  const count = linked
    ? Math.max(3, initial.size + (req.op === 'push' ? 1 : 0), req.values?.length ?? 0, s.slots.length)
    : Math.max(initial.capacity, s.capacity, req.op === 'create' ? (req.capacity ?? 0) : 0)
  const unit = linked ? 70 : 50
  const floor = (linked ? 38 : 102) + count * unit
  return { linked, unit, floor, w: 460, h: floor + (linked ? 62 : 28) }
}

function StackDrawing(p: Drawing) {
  const { marker, duration, step, addresses } = p
  const { state: s, floating, focus } = step
  const { linked, unit, floor, w } = stackLayout(p)
  const cx = w / 2
  const yOf = (i: number) => floor - (i + 0.5) * unit
  const stackTop = linked ? s.slots.findIndex((item) => item?.id === s.top) : s.top
  const rows = s.slots.flatMap((item, i) => (item ? [{ item, i, staged: false }] : []))
  const incoming = step.tone !== 'deleted'
  const full = !linked && s.top + 1 === s.capacity
  const yFloating = linked ? yOf(s.slots.length) - 26 : yOf(s.capacity) - 20
  if (floating) rows.push({ item: floating, i: rows.length, staged: true })
  const transition = { duration, ease }
  const move = { duration: duration * 0.8, ease }
  const topY = yOf(Math.max(0, stackTop))
  const cellW = 170
  const levelCount = linked ? s.slots.length : s.capacity

  return (
    <>
      {!linked && (
        <g className="array-stack-rack">
          <path
            d={`M${cx - 96} ${floor - levelCount * unit - 4} V${floor - 5} q0 12 12 12 H${cx + 84} q12 0 12 -12 V${floor - levelCount * unit - 4}`}
          />
          {s.slots.map((item, i) => (
            <g key={i} transform={`translate(${cx} ${yOf(i)})`}>
              <text x={-113} y={5} textAnchor="end" className="slot-index">
                {i}
              </text>
              {!item && (
                <g className="slot-empty">
                  <rect x={-cellW / 2} y={-20} width={cellW} height={42} rx={7} />
                  <path d="M-7 1 H7" strokeWidth={2} strokeLinecap="round" />
                </g>
              )}
            </g>
          ))}
        </g>
      )}
      {linked && s.slots.length > 0 && (
        <text x={cx + 62} y={floor + 31} className="svg-null" textAnchor="middle">
          nullptr
        </text>
      )}
      {stackTop < 0 && linked && (
        <text className="svg-null" x={cx} y={topY + (floating ? 38 : 6)} textAnchor="middle">
          top = nullptr
        </text>
      )}
      <AnimatePresence initial={false}>
        {rows.map(({ item, i, staged }) => {
          const isTop = !staged && i === stackTop
          const marked = focus?.includes(item.id)
          const tone = staged
            ? incoming
              ? 'inserted'
              : 'deleted'
            : marked
              ? (step.tone ?? 'selected')
              : 'selected'
          const y = staged ? yFloating : yOf(i)
          const refs = ['newNode', 'temp', 'current'].filter((k) => step.vars?.[k] === addr(item.id))
          const to = item.next
          const showLink = linked && (!staged || (item.next !== undefined && (to != null || step.edge)))
          const stepDown = staged ? unit + 26 : unit
          return (
            <motion.g
              className={'node ' + tone}
              key={item.id}
              initial={{ x: cx, y: staged ? y - 20 : y, opacity: 0 }}
              animate={{ x: cx, y, opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={transition}
            >
              <title>
                {linked ? `${item.value} · ${addr(item.id)} · next → ${addr(to)}` : String(item.value)}
              </title>
              <rect x={-cellW / 2} y={-16} width={cellW} height={40} rx={8} className="depth" />
              <rect x={-cellW / 2} y={-21} width={cellW} height={40} rx={8} className="face" />
              <rect
                x={-cellW / 2 + 1}
                y={-20}
                width={cellW - 2}
                height={38}
                rx={7}
                fill={`url(#${marker}-shine)`}
              />
              {linked && (
                <g className={step.edge?.id === item.id ? 'examined' : 'pointer'}>
                  <path d="M40 -20 H77 Q84 -20 84 -13 V11 Q84 18 77 18 H40Z" className="port" />
                  <path d="M40 -20 V18" className="partition" />
                  <circle r={5.6} cx={62} cy={1} className="socket" />
                  <title>next → {addr(to)}</title>
                </g>
              )}
              <rect
                x={-cellW / 2}
                y={-21}
                width={cellW}
                height={40}
                rx={8}
                className="outline-node"
                strokeWidth={marked || isTop ? 2.4 : 1.6}
                fill="none"
              />
              <ValueText
                x={linked ? -22 : 0}
                y={-1}
                value={item.value}
                size={23}
                max={linked ? 110 : 142}
              />
              {linked && addresses && (!staged || item.next !== undefined) && (
                <text x={-101} y={5} className="address" textAnchor="end">
                  {addr(item.id)}
                </text>
              )}
              {refs.length > 0 && (
                <text
                  x={isTop ? -102 : 101}
                  y={isTop && addresses ? -13 : 5}
                  textAnchor={isTop ? 'end' : 'start'}
                  className="reference"
                >
                  {refs.join(' · ')}
                </text>
              )}
              {showLink && (
                <motion.path
                  className="pointer"
                  d={`M62 6 V${stepDown - 28}`}
                  stroke="var(--tone)"
                  strokeWidth={2.3}
                  initial={{ pathLength: 0 }}
                  animate={{ d: `M62 6 V${stepDown - 28}`, pathLength: 1 }}
                  transition={transition}
                  markerEnd={`url(#${marker}-pointer)`}
                />
              )}
              {!linked && staged && incoming && !full && (
                <Arrow
                  d={`M0 34 V${yOf(rows.length - 1) - y - 24}`}
                  marker={marker}
                  color="inserted"
                  dash
                  duration={duration}
                />
              )}
            </motion.g>
          )
        })}
      </AnimatePresence>
      {stackTop >= 0 && (
        <motion.g className="pointer" initial={false} animate={{ x: cx, y: topY }} transition={move}>
          <rect x={143} y={-16} width={66} height={32} rx={8} className="tag" />
          <text x={176} y={5} textAnchor="middle" className="tag-label">
            TOP
          </text>
          <path
            d="M142 0 H106"
            stroke="var(--tone)"
            strokeWidth={2.5}
            markerEnd={`url(#${marker}-pointer)`}
          />
        </motion.g>
      )}
      {stackTop < 0 && !linked && (
        <text x={cx + 115} y={topY + 5} className="reference">
          top = −1
        </text>
      )}
      {step.status === 'error' && (
        <rect
          x={cx - 105}
          y={floor - Math.max(1, levelCount) * unit - 12}
          width={210}
          height={Math.max(1, levelCount) * unit + 28}
          rx={14}
          className="array-error"
        />
      )}
    </>
  )
}

export function arrayDimensions(p: Drawing) {
  return isStack(p.step.state.kind) ? stackLayout(p) : arrayLayout(p)
}

export function ArrayDrawing(p: Drawing) {
  return isStack(p.step.state.kind) ? <StackDrawing {...p} /> : <ArrayCells {...p} />
}
