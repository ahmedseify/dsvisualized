export type Kind =
  | 'array'
  | 'dynamic'
  | 'singly'
  | 'doubly'
  | 'circularSingly'
  | 'circularDoubly'
  | 'stack'
  | 'linkedStack'
  | 'queue'
  | 'circularQueue'
  | 'priority'
  | 'binary'
  | 'bst'
  | 'graph'
  | 'digraph'
  | 'weighted'
export type DataType = 'int' | 'float' | 'double' | 'char' | 'string'
export type Op =
  | 'create'
  | 'access'
  | 'update'
  | 'insert'
  | 'delete'
  | 'deleteValue'
  | 'traverse'
  | 'search'
  | 'display'
  | 'reverse'
  | 'clear'
  | 'resize'
  | 'push'
  | 'pop'
  | 'peek'
  | 'isEmpty'
  | 'isFull'
  | 'size'
  | 'enqueue'
  | 'dequeue'
  | 'peekRear'
  | 'changePriority'
  | 'insertNode'
  | 'preorder'
  | 'inorder'
  | 'postorder'
  | 'bfs'
  | 'height'
  | 'leaves'
  | 'degree'
  | 'addVertex'
  | 'removeVertex'
  | 'addEdge'
  | 'removeEdge'
  | 'neighbors'
  | 'matrix'
  | 'reachable'
  | 'dfs'
export interface Edge {
  from: string
  to: string
  weight: number
}
export type Value = number | string
export interface Item {
  id: number
  value: Value
  next?: number | null // item id
  prev?: number | null
  left?: number | null
  right?: number | null
  priority?: number
  order?: number
}
export interface State {
  edges?: (Edge & { id: number })[]
  kind: Kind
  type: DataType
  slots: (Item | null)[] // lists in logical order, stacks bottom to top, queues physical order
  capacity: number
  size: number
  seq: number // last assigned id, use ++state.seq to allocate
  base: number // numeric array address
  head: number | null // id
  root?: number | null
  tail: number | null
  front: number // queue indexes
  rear: number
  top: number // stack index, or id for linked stack (-1 if empty)
  highFirst: boolean // larger priority first
}
export interface Request {
  edges?: Edge[]
  to?: string
  weight?: number
  op: Op
  value?: Value
  index?: number // zero-based
  priority?: number
  values?: Value[] // create
  capacity?: number // resize or create
  priorities?: number[] // priority queue create
}
export type Counts = {
  comparisons: number
  traversals: number
  shifts: number
  pointers: number
  allocations: number
}
export type Tone = 'selected' | 'examined' | 'inserted' | 'deleted' | 'pointer'
export type Vars = Record<string, Value | boolean | null>
export interface Details {
  activeEdges?: number[]
  vars?: Vars // additional step-specific values. UI automatically adds head,tail,size,capacity,front,rear,top where appropriate
  focus?: number[] // item ids, not indexes
  tone?: Tone
  slot?: number // highlight a physical slot
  floating?: Item // detached node, pushed or popped value etc
  at?: number // slot near which floating item appears
  edge?: { id: number; field: 'next' | 'prev'; from?: number | null; to?: number | null }
  calc?: string
  output?: Value[]
  visited?: number[] // tree node ids in visit order
  pending?: number[] // BFS queue
  released?: string[] // simulated addresses that have been freed
  buffer?: { base: number; slots: (Item | null)[] }
  status?: 'active' | 'success' | 'error'
}
export interface Step extends Details {
  state: State
  title: string
  text: string
  line: number // 1-based in operation snippet
  counts: Counts
}
export interface Cost {
  best: string
  average: string
  worst: string
  space: string
  why: string
}
export interface Trace {
  steps: Step[]
  code: string // operation snippet substring of fullCode
  fullCode: string // complete C++17 implementation
  cost: Cost
}
export function hex(address: number) {
  return '0x' + address.toString(16).toUpperCase().padStart(4, '0')
}
export function addr(id?: number | null) {
  return id == null || id < 0 ? 'nullptr' : hex(0x1000 + (id - 1) * 0x40 + ((id - 1) % 3) * 0x10)
}
export const bytes: Record<DataType, number> = { int: 4, float: 4, double: 8, char: 1, string: 32 }
export function empty(kind: Kind, capacity = 6, type: DataType = 'int', highFirst = true): State {
  return {
    kind,
    ...(isGraph(kind) ? { edges: [] } : {}),
    capacity,
    type,
    highFirst,
    slots: isLinked(kind) ? [] : Array(capacity).fill(null),
    size: 0,
    seq: 0,
    base: 0x1000,
    head: null,
    ...(isTree(kind) ? { root: null } : {}),
    tail: null,
    front: 0,
    rear: -1,
    top: -1,
  }
}
export function isList(k: Kind) {
  return ['singly', 'doubly', 'circularSingly', 'circularDoubly'].includes(k)
}
export function isLinked(k: Kind) {
  return isList(k) || k === 'linkedStack' || isTree(k) || isGraph(k)
}
export function isGraph(k: Kind) {
  return k === 'graph' || k === 'digraph' || k === 'weighted'
}
export function isTree(k: Kind) {
  return k === 'binary' || k === 'bst'
}
export function isStack(k: Kind) {
  return k === 'stack' || k === 'linkedStack'
}
export function isArray(k: Kind) {
  return k === 'array' || k === 'dynamic'
}
export function isQueue(k: Kind) {
  return k === 'queue' || k === 'circularQueue' || k === 'priority'
}

export class Recorder {
  state: State
  counts: Counts = { comparisons: 0, traversals: 0, shifts: 0, pointers: 0, allocations: 0 }
  steps: Step[] = []
  constructor(initial: State) {
    this.state = structuredClone(initial)
  }
  step(line: number, title: string, text: string, details: Details = {}) {
    this.steps.push(
      structuredClone({
        state: this.state,
        counts: this.counts,
        status: 'active' as const,
        line,
        title,
        text,
        ...details,
      }),
    )
  }
  finish(code: string, fullCode: string, cost: Cost): Trace {
    const last = this.steps.at(-1)!
    if (last.status !== 'error') last.status = 'success'
    return { steps: this.steps, code, fullCode, cost }
  }
}
