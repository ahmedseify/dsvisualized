import { describe, it, expect } from 'vitest'
import { empty, type Op, type Request, type State } from './model'
import { run, result, example } from './run'
import { fieldsFor, parseRequest } from '../lessons'
import { rows, vertices, matrixRow } from './graphData'
import { preview, prediction } from '../store'

const last = (s: State, op: Op, value?: string, to?: string) =>
  run(s, { op, value, to }).steps.at(-1)!
function create(kind: 'graph' | 'digraph' | 'weighted', text: string) {
  const s = empty(kind, 16, 'char')
  return result(run(s, parseRequest(s, 'create', { ...fieldsFor(s, 'create'), values: text })))
}
describe('Lecture 7 graphs', () => {
  it('matches the five vertices and six undirected edges on slides 5 and 24', () => {
    const s = example('graph')
    expect(vertices(s)).toEqual([...'ABCDE'])
    expect(last(s, 'size').output).toEqual([6])
    expect(last(s, 'matrix').output).toEqual([
      0, 1, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 0, 1, 1, 1, 0, 0, 1, 0, 0, 1, 1, 0,
    ])
    expect(last(s, 'degree', 'B').output).toEqual([3])
    expect(last(s, 'neighbors', 'D').output).toEqual(['A', 'B', 'E'])
    expect([...rows(s).values()].flat()).toHaveLength(12)
  })
  it('matches the directed and weighted matrices on slides 25 and 26', () => {
    const s = example('weighted')
    const values = [0, 4, 0, 0, 0, 0, 0, 2, 1, 0, 0, 0, 0, 0, 8, 5, 0, 0, 0, 0, 0, 0, 0, 10, 0]
    expect(last(s, 'matrix').output).toEqual(values)
    expect(last(example('digraph'), 'matrix').output).toEqual(values.map((v) => (v ? 1 : 0)))
    expect(last(s, 'degree', 'D').output).toEqual([2, 1, 3])
    expect(last(s, 'neighbors', 'B').output).toEqual(['C(2)', 'D(1)'])
  })
  it('reads, prints and releases the adjacency lists, including isolated vertices', () => {
    const s = create('digraph', '0,1,2,3,01,02,12')
    expect(last(s, 'display').output).toEqual(['0:', '1', '2', '1:', '2', '2:', '3:'])
    expect(last(s, 'degree', '3').title).toContain('Isolated')
    expect(last(s, 'degree', '0').title).toContain('Source')
    expect(last(s, 'degree', '2').title).toContain('Sink')
    const trace = run(s, { op: 'clear' })
    expect(trace.steps.flatMap((t) => t.released ?? [])).toHaveLength(3)
    expect(result(trace)).toMatchObject({ size: 0, slots: [], edges: [] })
    expect(s.size).toBe(4)
  })
  it('retains parallel edges, counts loops twice and removes the first match', () => {
    const s = create('graph', 'A,B,AB,BA,AA')
    expect(last(s, 'degree', 'A').output).toEqual([4])
    expect(matrixRow(s, 'A')).toEqual([1, 2])
    const after = last(s, 'removeEdge', 'B', 'A').state
    expect(after.edges?.map((e) => e.from)).toEqual(['B', 'A'])
    expect(matrixRow(after, 'B')).toEqual([1, 0])
    expect(last(after, 'size').output).toEqual([2])
    const t = create('weighted', 'A,B,AB:8,AB:3,AA:4')
    expect(run(t, { op: 'matrix' }).steps.flatMap((step) => step.calc ?? [])).toEqual([
      'M[A][B] = 8',
      'M[A][B] = 3',
      'M[A][A] = 4',
    ])
    expect(matrixRow(t, 'A')).toEqual([4, 3])
    expect(last(t, 'degree', 'A').output).toEqual([1, 3, 4])
  })
  it('follows outgoing links and terminates on cycles', () => {
    const s = create('digraph', 'A,B,C,D,E,AB,AC,BD,DA')
    expect(last(s, 'reachable', 'C', 'B').output).toEqual(['false'])
    expect(last(s, 'reachable', 'A', 'D').text).toContain('A → B → D')
    expect(last(s, 'reachable', 'E', 'E').output).toEqual(['true'])
    expect(last(s, 'bfs', 'A').output).toEqual([...'ABCD'])
    expect(last(s, 'dfs', 'A').output).toEqual([...'ABDC'])
  })
  it('edits vertices without dangling links, including loops', () => {
    let s = create('digraph', 'A,B,C,AA,AB,CA,BC')
    s = last(s, 'removeVertex', 'A').state
    expect(vertices(s)).toEqual(['B', 'C'])
    expect(s.edges).toHaveLength(1)
    s = last(s, 'addVertex', 'D').state
    s = last(s, 'addEdge', 'D', 'C').state
    expect(last(s, 'neighbors', 'D').output).toEqual(['C'])
    expect(
      result(run(s, parseRequest(s, 'create', fieldsFor(s, 'create')))).edges?.map((e) => e.to),
    ).toEqual(['C', 'C'])
  })
  it.each(['A,B,AC', 'A,B,AB:0', 'A,B,AB:-2', 'A,B,AB:1000', 'A,A', 'ABC', 'A,B,AB'])(
    'rejects malformed weighted data %s',
    (text) => {
      expect(() => create('weighted', text)).toThrow()
    },
  )
  it('leaves the graph unchanged on validation errors', () => {
    const s = example('weighted')
    for (const req of [
      { op: 'addVertex', value: 'A' },
      { op: 'removeEdge', value: 'B', to: 'A' },
      { op: 'addEdge', value: 'A', to: 'B', weight: 0 },
      { op: 'removeVertex', value: 'Z' },
    ] as Request[]) {
      expect(run(s, req).steps.at(-1)).toMatchObject({ status: 'error', state: s })
    }
  })
  it('predicts the total degree for directed graphs', () => {
    const { entry, trace } = preview(example('digraph'), 'digraph', 'degree')
    expect(prediction(entry, trace).answer).toBe('3')
  })
})
