import { AnimatePresence, motion } from 'framer-motion'
import { addr, type Step, type Tone } from '../engine/model'
import { rows, vertices, matrixRow } from '../engine/graphData'
import { usePositions, type Positions } from './usePositions'
import { ValueText, type Drawing } from './shared'

type GraphProps = Drawing & { narrow?: boolean }
export function graphDimensions({ step, req, narrow }: GraphProps) {
  const s = step.state,
    n = s.size,
    labels = vertices(s),
    lists = rows(s)
  const matrix = req.op === 'matrix',
    list = req.op === 'display'
  const stride = s.kind === 'weighted' ? 46 : 39
  const max = Math.max(0, ...[...lists.values()].map((a) => a.length))
  const side =
    !n || (!matrix && !list)
      ? 0
      : matrix
        ? stride * (n + 1) + 32
        : Math.max(244, 115 + max * (s.kind === 'weighted' ? 93 : 65))
  const panelH = matrix ? stride * (n + 1) + 60 : 50 + n * 46
  const width = Math.max(414, n * 66),
    height = n <= 5 ? 285 : width * 0.81
  const w = narrow ? Math.max(width, side) : width + side
  const h = side ? (narrow ? height + panelH : Math.max(height, panelH)) : height
  const cx = (narrow ? w : width) / 2,
    cy = (narrow ? height : h) / 2
  const goal: Positions = {}
  const lecture = [
    [58, 80],
    [207, 80],
    [356, 80],
    [132, 220],
    [282, 220],
  ]
  s.slots.forEach((item, i) => {
    const angle = (i * 2 * Math.PI) / n - (n === 2 ? Math.PI : Math.PI / 2)
    const [x, y] =
      n === 5
        ? lecture[i]
        : [
            width / 2 + (n === 1 ? 0 : width / 2 - 64) * Math.cos(angle),
            height / 2 + (n === 1 ? 0 : height / 2 - 70) * Math.sin(angle),
          ]
    goal[item!.id] = { x: x + cx - width / 2, y: y + cy - height / 2 }
  })
  return {
    w,
    h,
    goal,
    side,
    lists,
    labels,
    matrix,
    stride,
    px: narrow ? (w - side) / 2 : width,
    py: narrow ? height : (h - panelH) / 2,
  }
}

export function GraphDrawing(p: GraphProps) {
  const { step, duration, marker, addresses } = p,
    s = step.state
  const { goal, w, h, lists, labels, side, px, py, matrix, stride } = graphDimensions(p)
  const pos = usePositions(goal, duration)
  const ids = new Map(s.slots.map((n) => [String(n!.value), n!.id]))
  const focus = (l: string) => step.focus?.includes(ids.get(l)!)
  const active = (id: number) => step.activeEdges?.includes(id)
  const directed = s.kind !== 'graph',
    weighted = s.kind === 'weighted'
  const edges = s.edges!
  const hot = step.tone ?? 'examined'
  const nodeTone = (l: string): Tone =>
    focus(l) ? hot : step.visited?.includes(ids.get(l)!) ? 'inserted' : 'selected'
  if (!s.size)
    return (
      <text x={w / 2} y={h / 2} textAnchor="middle" className="svg-null">
        Empty graph · V = 0 · E = 0
      </text>
    )
  return (
    <>
      <AnimatePresence initial={false}>
        {edges.map((e) => {
          const a = pos[ids.get(e.from)!],
            b = pos[ids.get(e.to)!]
          const group = edges.filter(
            (t) => (t.from === e.from && t.to === e.to) || (t.from === e.to && t.to === e.from),
          )
          const i = group.indexOf(e),
            loop = e.from === e.to
          const dx = b.x - a.x,
            dy = b.y - a.y,
            len = Math.hypot(dx, dy) || 1
          // The lecture lays A, B and C on one line. Route an added A–C link above B.
          const overTop =
            labels.length === 5 &&
            [e.from, e.to].includes(labels[0]) &&
            [e.from, e.to].includes(labels[2])
          const offset = overTop
            ? Math.sign(dx) * (-105 - i * 15)
            : (i - (group.length - 1) / 2) *
              Math.min(weighted ? 66 : 41, 156 / group.length) *
              (e.from < e.to ? 1 : -1)
          const x = (a.x + b.x) / 2 - (offset * dy) / len,
            y = (a.y + b.y) / 2 + (offset * dx) / len
          const trim = (pt: typeof a, r: number) => {
            const angle = Math.atan2(y - pt.y, x - pt.x)
            return pt.x + r * Math.cos(angle) + ' ' + (pt.y + r * Math.sin(angle))
          }
          const bend = 68 + Math.min(i * 18, 34)
          const d = loop
            ? `M${a.x - 16} ${a.y - 20} C${a.x - bend} ${a.y - bend} ${a.x + bend} ${a.y - bend} ${a.x + 18} ${a.y - 24}`
            : `M${trim(a, 27)} Q${x} ${y} ${trim(b, directed ? 33 : 27)}`
          const lit = active(e.id) || (!directed && !loop && active(e.id + 1))
          const tone = lit ? hot : 'pointer'
          return (
            <motion.g
              key={e.id}
              className={tone}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration }}
            >
              <title>
                {e.from}
                {directed ? ' → ' : ' — '}
                {e.to}
                {weighted ? ' · ' + e.weight : ''}
              </title>
              <motion.path
                fill="none"
                stroke="var(--tone)"
                strokeLinecap="round"
                strokeWidth={lit ? 3.8 : 2.5}
                d={d}
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration }}
                markerEnd={directed ? 'url(#' + marker + '-' + tone + ')' : undefined}
              />
              {weighted && (
                <g
                  transform={`translate(${loop ? a.x : (a.x + b.x + 2 * x) / 4} ${loop ? a.y - bend * 0.75 - 5 : (a.y + b.y + 2 * y) / 4})`}
                >
                  <rect
                    x={-19}
                    y={-12}
                    width={38}
                    height={24}
                    rx={8}
                    className="tag"
                    style={{ fill: 'var(--panel)' }}
                  />
                  <text y={5} className="tag-label" textAnchor="middle">
                    {e.weight}
                  </text>
                </g>
              )}
            </motion.g>
          )
        })}
      </AnimatePresence>
      <AnimatePresence initial={false}>
        {labels.map((l) => {
          const id = ids.get(l)!,
            { x, y } = pos[id],
            queued = step.pending?.includes(id)
          const order = step.visited?.indexOf(id) ?? -1
          return (
            <motion.g
              className={'node ' + nodeTone(l)}
              key={id}
              transform={`translate(${x} ${y})`}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration }}
            >
              <title>
                {l +
                  ' → ' +
                  (lists
                    .get(l)!
                    .map((e) => e.to)
                    .join(', ') || '∅')}
              </title>
              <circle
                r={32}
                fill="none"
                stroke="var(--tone)"
                strokeWidth={2}
                strokeDasharray={queued ? '4 5' : undefined}
                opacity={focus(l) || queued ? 1 : 0}
              />
              <circle className="depth" r={26} cy={3} />
              <circle className="face outline-node" r={26} strokeWidth={2} />
              <circle r={25} fill={`url(#${marker}-shine)`} />
              <ValueText value={l} x={0} y={0} size={23} />
              {order >= 0 && (
                <g>
                  <circle cx={24} cy={-20} r={12} fill="var(--tone)" />
                  <text
                    x={24}
                    y={-16}
                    textAnchor="middle"
                    fontWeight={700}
                    fontSize={12}
                    fill="var(--stage)"
                  >
                    {order + 1}
                  </text>
                </g>
              )}
              {addresses && (
                <text
                  y={
                    labels.length === 5 &&
                    labels.indexOf(l) < 3 &&
                    !(
                      l === labels[1] &&
                      edges.some(
                        (e) =>
                          (e.from === labels[0] && e.to === labels[2]) ||
                          (e.to === labels[0] && e.from === labels[2]),
                      )
                    ) &&
                    !edges.some((e) => e.from === l && e.to === l)
                      ? -40
                      : 49
                  }
                  textAnchor="middle"
                  className="address"
                  stroke="var(--stage)"
                  strokeWidth={4}
                  paintOrder="stroke"
                >
                  {addr(id)}
                </text>
              )}
            </motion.g>
          )
        })}
      </AnimatePresence>
      {!!side && (
        <g
          transform={`translate(${px + 16} ${py + 22})`}
          textAnchor="middle"
          fontFamily="var(--mono)"
          fontSize={17}
          fill="var(--soft)"
        >
          <text
            x={(side - 32) / 2}
            fill="var(--muted)"
            fontFamily="Inter"
            fontWeight={600}
            fontSize={16}
          >
            {matrix ? 'Adjacency matrix' : 'Adjacency lists'}
          </text>
          {matrix &&
            labels.map((l, i) => (
              <text
                key={l}
                x={(i + 1.5) * stride}
                y={38}
                fill={step.focus?.[1] === ids.get(l) ? 'var(--mint)' : 'var(--soft)'}
              >
                {l}
              </text>
            ))}
          {labels.map((l, i) => {
            const list = lists.get(l)!
            const cell = weighted ? 93 : 65
            return (
              <g key={l} transform={`translate(0 ${matrix ? 32 + (i + 1) * stride : 40 + i * 46})`}>
                <text
                  x={stride / 2}
                  y={6}
                  fill={step.vars?.u === l ? 'var(--mint)' : 'var(--soft)'}
                >
                  {l}
                </text>
                {matrix ? (
                  matrixRow(s, l).map((v, j) => {
                    const lit =
                      step.vars?.u === l &&
                      (!step.activeEdges?.length || step.focus?.[1] === ids.get(labels[j]))
                    return (
                      <g
                        key={j}
                        transform={`translate(${(j + 1.5) * stride} 0)`}
                        className={lit ? 'examined' : v ? 'selected' : 'pointer'}
                      >
                        <rect
                          x={2 - stride / 2}
                          y={2 - stride / 2}
                          width={stride - 4}
                          height={stride - 4}
                          rx={7}
                          className="tag"
                          opacity={lit || v ? 1 : 0.32}
                        />
                        <text y={6} fill={lit || v ? 'var(--tone)' : 'var(--muted)'}>
                          {lit && step.vars?.cell !== undefined ? step.vars.cell : v}
                        </text>
                      </g>
                    )
                  })
                ) : (
                  <>
                    {list.map((e, j) => (
                      <g
                        key={e.id}
                        transform={`translate(${38 + j * cell} 0)`}
                        className={active(e.id) ? 'examined' : 'selected'}
                      >
                        <text x={7} y={5} fill="var(--violet)">
                          →
                        </text>
                        <rect x={21} y={-16} width={cell - 27} height={32} rx={6} className="tag" />
                        <text x={cell / 2 + 7} y={6} fill="var(--tone)">
                          {e.to}
                          {weighted ? '·' + e.weight : ''}
                        </text>
                      </g>
                    ))}
                    <text x={57 + list.length * cell} y={6} fill="var(--muted)">
                      → ∅
                    </text>
                  </>
                )}
              </g>
            )
          })}
        </g>
      )}
    </>
  )
}
export function GraphMemory({ step }: { step: Step }) {
  const s = step.state,
    lists = rows(s)
  return (
    <div className="reading">
      <h3>Adjacency matrix</h3>
      <p>
        {s.kind === 'weighted'
          ? 'Minimum cost per ordered pair. Zero means no edge.'
          : 'Each cell counts edges from its row to its column.'}
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table className="graph-grid">
          <thead>
            <tr>
              <th />
              {vertices(s).map((v) => (
                <th key={v}>{v}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {vertices(s).map((v) => (
              <tr key={v}>
                <th>{v}</th>
                {matrixRow(s, v).map((n, i) => (
                  <td key={i} className={n ? 'filled' : ''}>
                    {n}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h3>Linked adjacency lists</h3>
      <p>Each head points to the first neighbor record. Addresses are simulated.</p>
      {!s.size && <p>No live allocations</p>}
      {[...lists].map(([u, list], i) => (
        <div key={u} className="memory-rows">
          <div className="memory-row">
            <code>{addr(s.slots[i]!.id)}</code> {u} <strong>head {addr(list[0]?.id)}</strong>
          </div>
          {list.map((e, j) => (
            <div
              key={e.id}
              className={'memory-row ' + (step.activeEdges?.includes(e.id) ? 'highlight' : '')}
            >
              <code>{addr(e.id)}</code>
              {e.to}
              {s.kind === 'weighted' ? ' · ' + e.weight : ''}
              <strong>next {addr(list[j + 1]?.id)}</strong>
            </div>
          ))}
        </div>
      ))}
      {step.released?.map((a) => (
        <p className="released" key={a}>
          {a} released
        </p>
      ))}
    </div>
  )
}
