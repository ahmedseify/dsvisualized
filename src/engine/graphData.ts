import type { Edge, State, Kind, Op, Request } from './model'
import type { Fields } from '../lessons'

export const graphActions: Op[] = [
  'create',
  'addVertex',
  'removeVertex',
  'addEdge',
  'removeEdge',
  'neighbors',
  'degree',
  'matrix',
  'display',
  'reachable',
  'bfs',
  'dfs',
  'size',
  'clear',
]
export const vertexOps = ['addVertex', 'removeVertex', 'neighbors', 'degree', 'bfs', 'dfs']
export const pairOps = ['addEdge', 'removeEdge', 'reachable']
export const vertices = (s: State) => s.slots.map((n) => String(n!.value))
export const edgeToken = (e: Edge, weighted: boolean) =>
  e.from + e.to + (weighted ? ':' + e.weight : '')
export const graphHint = (k: Kind) =>
  'Use single letters or digits, then edges. ' +
  (k === 'weighted' ? 'Example A, B, C, AB:4, BC:2.' : 'Example A, B, C, AB, BC.') +
  ' Leave blank for an empty graph.'
export function rows(s: State) {
  const map = new Map(
    vertices(s).map((v) => [v, [] as { id: number; to: string; weight: number }[]]),
  )
  for (const e of s.edges!) {
    map.get(e.from)!.push({ id: e.id, to: e.to, weight: e.weight })
    if (s.kind === 'graph' && e.to !== e.from)
      map.get(e.to)!.push({ id: e.id + 1, to: e.from, weight: e.weight })
  }
  return map
}
export function matrixRow(s: State, from: string) {
  const cells = new Map(vertices(s).map((v) => [v, 0]))
  for (const e of rows(s).get(from)!) {
    const prev = cells.get(e.to)!
    cells.set(e.to, s.kind === 'weighted' ? Math.min(prev || Infinity, e.weight) : prev + 1)
  }
  return [...cells.values()]
}
export function graphFields(s: State, action: string): Fields {
  const vs = vertices(s),
    edges = s.edges!
  let value = vs[0] ?? 'A',
    target = vs.at(-1) ?? 'B'
  if (action === 'addVertex')
    value = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((v) => !vs.includes(v))!
  if (action === 'removeEdge' && edges.length) {
    value = edges[0].from
    target = edges[0].to
  }
  if (action === 'degree') value = vs[1] ?? value
  return {
    value,
    target,
    priority: '3',
    capacity: '16',
    index: '0',
    values: [...vs, ...edges.map((e) => edgeToken(e, s.kind === 'weighted'))].join(', '),
  }
}
export function graphRequest(s: State, op: Op, f: Fields): Request {
  const weighted = s.kind === 'weighted'
  const vertex = (raw: string) => {
    const v = raw.trim().toUpperCase()
    if (!/^[A-Z0-9]$/.test(v)) throw Error('Use one letter or digit per vertex.')
    return v
  }
  const weight = (raw: string) => {
    if (!/^\d{1,3}$/.test(raw) || Number(raw) < 1)
      throw Error('Use a positive weight from 1 to 999.')
    return Number(raw)
  }
  if (op === 'create') {
    const values: string[] = [],
      edges: Edge[] = []
    for (const token of f.values
      .trim()
      .toUpperCase()
      .split(/[,\s]+/)
      .filter(Boolean)) {
      if (token.length === 1) values.push(vertex(token))
      else {
        const edge = token.match(/^([A-Z0-9])([A-Z0-9])(?::(\d+))?$/)
        if (!edge || weighted !== !!edge[3]) throw Error(graphHint(s.kind))
        edges.push({ from: edge[1], to: edge[2], weight: weighted ? weight(edge[3]) : 1 })
      }
    }
    if (new Set(values).size !== values.length) throw Error('List each vertex only once.')
    if (values.length > 16 || edges.length > 64) throw Error('Use up to 16 vertices and 64 edges.')
    if (edges.some((e) => !values.includes(e.from) || !values.includes(e.to)))
      throw Error('Declare both endpoints of each edge as vertices.')
    return { op, values, edges }
  }
  if (pairOps.includes(op))
    return {
      op,
      value: vertex(f.value),
      to: vertex(f.target ?? ''),
      ...(weighted && op === 'addEdge' ? { weight: weight(f.priority) } : {}),
    }
  return vertexOps.includes(op) ? { op, value: vertex(f.value) } : { op }
}
export function graphExample(kind: Kind, random = false): Request {
  const values = [...'ABCDE']
  const pairs =
    kind === 'graph' ? ['AB', 'BC', 'AD', 'BD', 'DE', 'CE'] : ['AB', 'BC', 'BD', 'CE', 'DA', 'ED']
  if (random) {
    for (let i = 4; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[values[i], values[j]] = [values[j], values[i]]
    }
    pairs.splice(
      0,
      pairs.length,
      ...values.map((v, i) => v + values[(i + 1) % 5]),
      values[0] + values[2],
    )
    values.sort()
  }
  return {
    op: 'create',
    values,
    edges: pairs.map(([from, to], i) => ({
      from,
      to,
      weight:
        kind === 'weighted'
          ? random
            ? Math.floor(Math.random() * 9) + 1
            : [4, 2, 1, 8, 5, 10][i]
          : 1,
    })),
  }
}
