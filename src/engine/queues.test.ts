import { describe, expect, it } from 'vitest'
import { empty, type Kind, type Request, type State } from './model'
import { queues } from './queues'

const kinds = ['queue', 'circularQueue', 'priority'] as const
const final = (q: State, request: Request) => queues(q, request).steps.at(-1)!
const execute = (q: State, request: Request) => final(q, request).state
const create = (kind: Kind, values: number[], capacity = 5, priorities?: number[], highFirst = true) =>
  execute(empty(kind, capacity, 'int', highFirst), { op: 'create', values, priorities })
const display = (q: State) => final(q, { op: 'display' }).output
const dequeue = (q: State) => execute(q, { op: 'dequeue' })
const enqueue = (q: State, value: number, priority = 0) => execute(q, { op: 'enqueue', value, priority })

describe.each(kinds)('%s', (kind) => {
  it('checks capacity and underflow without modifying the input', () => {
    const q = empty(kind, 1)
    for (const op of ['peek', 'peekRear', 'dequeue'] as const) {
      const trace = queues(q, { op })
      const last = trace.steps.at(-1)!
      expect(last).toMatchObject({ status: 'error', state: q })
      expect(trace.code.split('\n')[last.line - 1]).toContain('size == 0')
    }
    expect(final(q, { op: 'create', values: [1, 2] })).toMatchObject({ status: 'error', state: q })
    const one = enqueue(q, -9)
    expect(final(one, { op: 'isFull' }).vars?.result).toBe(true)
    expect(final(one, { op: 'enqueue', value: 2 })).toMatchObject({ status: 'error', state: one })
    expect(final(one, { op: 'dequeue' }).output).toEqual([-9])
    const vacant = dequeue(one)
    expect(final(vacant, { op: 'isEmpty' }).vars?.result).toBe(true)
    expect(display(enqueue(vacant, 0))).toEqual([0])
  })

  it('reads and clears, including duplicate values and a fresh capacity', () => {
    const q = create(kind, [-2, -2, 5])
    for (const [op, answer] of [
      ['peek', -2],
      ['peekRear', 5],
      ['size', '3'],
    ] as const) {
      expect(final(q, { op })).toMatchObject({ output: [answer], state: q })
    }
    const trace = queues(q, { op: 'display' })
    expect(trace.steps.some((step) => step.output?.length === 2)).toBe(true)
    expect(trace.steps.at(-1)?.counts.traversals).toBe(3)
    const cleared = execute(q, { op: 'clear' })
    expect(cleared).toMatchObject({ front: 0, rear: -1, size: 0, slots: Array(5).fill(null) })
    expect(execute(cleared, { op: 'create', capacity: 2, values: [0] })).toMatchObject({
      size: 1,
      capacity: 2,
    })
  })

  it('produces deterministic snapshots with valid C++ highlights and distinct live IDs', () => {
    const q = create(kind, [0, 2, 4])
    const before = structuredClone(q)
    const request: Request = { op: 'enqueue', value: 3, priority: 5 }
    const trace = queues(q, request)
    expect(q).toEqual(before)
    expect(trace.steps[0].state).toEqual(q)
    expect(trace).toEqual(queues(q, request))
    expect(trace.fullCode).toContain(trace.code)
    expect(trace.fullCode).not.toMatch(/ @\w+/)
    for (const step of trace.steps) {
      expect(trace.code.split('\n')[step.line - 1]?.trim()).toBeTruthy()
      const ids = [...step.state.slots, step.floating].flatMap((item) => (item ? [item.id] : []))
      expect(new Set(ids).size).toEqual(ids.length)
    }
    trace.steps.at(-1)!.state.slots.fill(null)
    expect(trace.steps[0].state).toEqual(before)
    expect(q).toEqual(before)
  })
})

it('exposes linear wasted space and reclaims it when the queue empties', () => {
  const q = dequeue(create('queue', [1, 2, 3], 3))
  expect(q.front).toBe(1)
  expect(q.slots[0]).toBeNull()
  expect(final(q, { op: 'isFull' }).vars?.result).toBe(true)
  expect(final(q, { op: 'enqueue', value: 4 }).text).toContain('circular queue')
  expect(display(q)).toEqual([2, 3])
  expect(enqueue(dequeue(dequeue(q)), 4)).toMatchObject({ front: 0, rear: 0, size: 1 })
})

it('wraps both ends, reuses all ring slots and reads in logical order', () => {
  const q = dequeue(dequeue(create('circularQueue', [3, 5, 7, 9, 11])))
  const trace = queues(q, { op: 'enqueue', value: -1 })
  expect(trace.steps.some((s) => s.calc === 'rear = (4 + 1) % 5 = 0')).toBe(true)
  const full = enqueue(trace.steps.at(-1)!.state, -2)
  expect(full.slots.map((s) => s?.value)).toEqual([-1, -2, 7, 9, 11])
  expect(display(full)).toEqual([7, 9, 11, -1, -2])
  expect(final(full, { op: 'isFull' }).vars?.result).toBe(true)
  const wrap = queues(dequeue(dequeue(full)), { op: 'dequeue' })
  expect(wrap.steps.some((s) => s.calc === 'front = (4 + 1) % 5 = 0')).toBe(true)
  expect(display(wrap.steps.at(-1)!.state)).toEqual([-1, -2])
})

describe.each([true, false])('priority with highFirst = %s', (highFirst) => {
  it('preserves arrival order through ties, priority changes and dequeue', () => {
    const strong = highFirst ? 2 : -2
    let q = create('priority', [1, 2, 3], 5, [0, strong, strong], highFirst)
    expect(display(q)).toEqual([2, 3, 1])
    const changed = final(q, { op: 'changePriority', index: 2, priority: strong })
    expect(changed.counts.shifts).toBe(2)
    q = changed.state
    expect(display(q)).toEqual([1, 2, 3])
    q = execute(q, { op: 'changePriority', index: 1, priority: 0 })
    expect(display(q)).toEqual([1, 3, 2])
    q = enqueue(dequeue(q), 8, strong)
    expect(display(q)).toEqual([3, 8, 2])
    expect(q.slots.slice(0, 3).map((x) => x?.order)).toEqual([3, 4, 2])
    for (const index of [-1, 3, 1.5]) {
      expect(final(q, { op: 'changePriority', index, priority: 4 })).toMatchObject({
        state: q,
        status: 'error',
      })
    }
  })
})
