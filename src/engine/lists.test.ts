import { describe, expect, it } from 'vitest'
import { lists } from './lists'
import { addr, empty, type Kind, type Request, type State, type Trace } from './model'

const variants = ['singly', 'doubly', 'circularSingly', 'circularDoubly'] as const
const last = (trace: Trace) => trace.steps.at(-1)!
const apply = (s: State, req: Request) => last(lists(s, req)).state
const create = (kind: Kind, values: number[]) => apply(empty(kind), { op: 'create', values })

function checkLinks(s: State, values: number[]) {
  const ring = s.kind === 'circularSingly' || s.kind === 'circularDoubly'
  const doubly = s.kind === 'doubly' || s.kind === 'circularDoubly'
  const ids = s.slots.map((item) => item!.id)
  expect(s.size).toBe(values.length)
  expect(s.slots.map((item) => item!.value)).toEqual(values)
  expect(new Set(ids).size).toBe(values.length)
  expect(s.head).toBe(ids[0] ?? null)
  expect(s.tail).toBe(ids.at(-1) ?? null)
  s.slots.forEach((item, i) => {
    expect(item!.next).toBe(ids[i + 1] ?? (ring ? s.head : null))
    expect(item!.prev).toBe(doubly ? (ids[i - 1] ?? (ring ? s.tail : null)) : undefined)
  })
}

it('separates both pointer assignments, layout and size in the introductory trace', () => {
  const s = create('singly', [10, 20, 40])
  const before = structuredClone(s)
  const req: Request = { op: 'insert', index: 2, value: 30 }
  const trace = lists(s, req)
  const { steps } = trace
  expect(steps).toHaveLength(14)
  expect(steps[0].state).toEqual(before)
  expect(steps[2].floating).toMatchObject({ id: 4, value: 0, next: null })
  expect(steps[3].floating?.value).toBe(30)
  expect(steps[4].vars?.current).toBe(addr(1))
  expect(steps[5].vars?.current).toBe(addr(2))
  expect(steps[6].focus).toEqual([2, 3])
  expect(steps[7].edge).toEqual({ id: 4, field: 'next', from: null, to: 3 })
  expect(steps[7].floating?.next).toBeNull()
  expect(steps[8].floating?.next).toBe(3)
  expect(steps[9].edge).toEqual({ id: 2, field: 'next', from: 3, to: 4 })
  expect(steps[9].state.slots[1]?.next).toBe(3)
  expect(steps[10].state.slots[1]?.next).toBe(4)
  expect(steps[11].floating).toBeUndefined()
  expect(steps[11].state.size).toBe(3)
  expect(steps[12].state.size).toBe(4)
  expect(last(trace).counts).toMatchObject({ allocations: 1, traversals: 1, shifts: 0 })
  expect(last(trace).status).toBe('success')
  checkLinks(last(trace).state, [10, 20, 30, 40])
  expect(s).toEqual(before)
  expect(lists(s, req)).toEqual(trace)
  last(trace).state.slots[0]!.value = 90
  expect(steps[12].state.slots[0]?.value).toBe(10)
  expect(s).toEqual(before)
})

describe.each(variants)('%s', (kind) => {
  it('preserves every link and identity for insertions, reversals and deletions at every position', () => {
    for (let length = 0; length <= 5; length++) {
      const values = Array.from({ length }, (_, i) => 10 - i)
      const s = create(kind, values)
      checkLinks(s, values)
      for (let i = 0; i <= length; i++) {
        const added = apply(s, { op: 'insert', value: -7, index: i })
        const expected = [...values]
        expected.splice(i, 0, -7)
        checkLinks(added, expected)
        const reversed = apply(added, { op: 'reverse' })
        checkLinks(reversed, expected.reverse())
        expect(apply(reversed, { op: 'reverse' })).toEqual(added)
        const trace = lists(added, { op: 'delete', index: i })
        const target = added.slots[i]!
        const detached = trace.steps.findIndex((step) => step.floating?.id === target.id)
        expect(detached).toBeGreaterThan(0)
        expect(trace.steps[detached].state.slots).toEqual(s.slots)
        expect(trace.steps[detached + 1].released).toEqual([addr(target.id)])
        expect(trace.steps[detached + 1].floating).toBeUndefined()
        expect(last(trace).state).toEqual({ ...s, seq: s.seq + 1 })
      }
    }
  })

  it('handles an empty list, the only node and repeated clearing', () => {
    const s = empty(kind)
    checkLinks(apply(s, { op: 'reverse' }), [])
    expect(last(lists(s, { op: 'delete', index: 0 }))).toMatchObject({ status: 'error', state: s })
    expect(last(lists(s, { op: 'display' })).output).toEqual([])
    const single = apply(s, { op: 'insert', index: 0, value: 0 })
    checkLinks(single, [0])
    checkLinks(apply(single, { op: 'deleteValue', value: 0 }), [])
    const cleared = apply(single, { op: 'clear' })
    checkLinks(cleared, [])
    expect(apply(cleared, { op: 'clear' })).toEqual(cleared)
    checkLinks(apply(cleared, { op: 'insert', index: 0, value: 7 }), [7])
  })

  it('stops a walk after one pass and removes only the first matching node', () => {
    const s = create(kind, [5, -3, 5, 5])
    for (const op of ['traverse', 'display'] as const) {
      const trace = lists(s, { op })
      expect(last(trace).output).toEqual([5, -3, 5, 5])
      expect(last(trace).counts.traversals).toBe(4)
      expect(last(trace).vars?.current).toBe(kind.startsWith('circular') ? addr(s.head) : 'nullptr')
      expect(last(trace).state).toEqual(s)
    }
    expect(last(lists(s, { op: 'search', value: 5 })).output).toEqual([0])
    expect(last(lists(s, { op: 'search', value: -3 })).output).toEqual([1])
    for (const op of ['search', 'deleteValue'] as const) {
      expect(last(lists(s, { op, value: 42 }))).toMatchObject({
        state: s,
        status: 'error',
        counts: { comparisons: 4 },
      })
    }
    const next = apply(s, { op: 'deleteValue', value: 5 })
    checkLinks(next, [-3, 5, 5])
    expect(next.head).toBe(2)
    checkLinks(apply(next, { op: 'deleteValue', value: 5 }), [-3, 5])
    checkLinks(apply(create(kind, [1, 2, 3]), { op: 'deleteValue', value: 3 }), [1, 2])
  })

  it('rejects invalid positions before touching memory', () => {
    const s = create(kind, [0, 1, 2])
    for (const op of ['insert', 'delete'] as const) {
      for (const index of [-2, 0.5, NaN, op === 'insert' ? 4 : 3]) {
        const trace = lists(s, { op, index, value: 9 })
        expect(last(trace)).toMatchObject({
          status: 'error',
          state: s,
          counts: { allocations: 0, pointers: 0 },
        })
      }
    }
  })

  it('accounts for tail access and shows all releases when rebuilding a list', () => {
    const s = create(kind, [10, 20, 30, 40])
    const append = lists(s, { op: 'insert', index: 4, value: 50 })
    expect(append.cost.worst).toBe('O(1)')
    expect(last(append).counts.traversals).toBe(0)
    const eraseTail = lists(s, { op: 'delete', index: 3 })
    expect(eraseTail.cost.worst).toBe(kind.toLowerCase().includes('doubly') ? 'O(1)' : 'O(n)')
    const trace = lists(s, { op: 'create', values: [9, 8] })
    expect(last(trace).released).toEqual([1, 2, 3, 4].map(addr))
    expect(last(trace).counts.allocations).toBe(2)
    checkLinks(last(trace).state, [9, 8])
    expect(last(trace).state.head).toBe(5)
  })

  it('maps every snapshot to a statement in the generated C++ operation', () => {
    const s = create(kind, [1, 2, 3, 4])
    const requests: Request[] = [
      { op: 'create', values: [7, 8] },
      { op: 'insert', index: 2, value: 6 },
      { op: 'delete', index: 1 },
      { op: 'deleteValue', value: 3 },
      { op: 'reverse' },
      { op: 'clear' },
      { op: 'traverse' },
      { op: 'display' },
      { op: 'search', value: 4 },
    ]
    for (const req of requests) {
      const trace = lists(s, req)
      expect(trace.fullCode).toContain(trace.code)
      expect(trace.fullCode).not.toContain('@')
      expect(trace.steps[0].state).toEqual(s)
      expect(last(trace).status).toBe('success')
      const lines = trace.code.split('\n')
      for (const step of trace.steps) {
        expect(lines[step.line - 1]?.trim()).toBeTruthy()
        for (const id of step.focus ?? []) {
          expect(step.state.slots.some((item) => item?.id === id) || step.floating?.id === id).toBe(true)
        }
      }
    }
  })
})
