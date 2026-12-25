import { describe, it, expect } from 'vitest'
import { comparison, tasks } from './components/Activities'
import { example, result, run, seed } from './engine/run'
import { switchOrder } from './engine/queues'
import { fieldsFor, parseRequest, type Action } from './lessons'
import { preview, prediction } from './store'
import type { Request, State } from './engine/model'

const apply = (s: State, r: Request) => result(run(s, r))
describe('side-by-side comparisons', () => {
  const pairs: Action[][] = [
    ['insertFirst', 'insert', 'delete', 'search'],
    ['deleteLast', 'insert', 'reverse', 'traverse'],
    ['pop', 'push', 'peek', 'display'],
    ['enqueue', 'dequeue', 'display', 'isFull'],
    ['dequeue', 'enqueue', 'display', 'peek'],
    ['search', 'insertNode', 'deleteValue', 'inorder', 'height'],
    ['degree', 'matrix', 'display', 'neighbors', 'bfs'],
  ]
  pairs.forEach((actions, i) =>
    it('runs each equivalent operation for pair ' + (i + 1), () => {
      for (const action of actions) {
        const frames = comparison(i, action)
        expect(frames).toHaveLength(2)
        const outcomes = frames.map((f) => f.trace.steps.at(-1)!)
        for (const [j, end] of outcomes.entries()) {
          const overflow = i === 3 && j === 0 && action === 'enqueue'
          expect(end.status).toBe(overflow ? 'error' : 'success')
          expect(frames[j].trace.steps[0].state).toEqual(frames[j].entry.initial)
        }
        if (i === 0 && action === 'insertFirst') {
          expect(outcomes[0].counts.shifts).toBe(3)
          expect(outcomes[1].counts.shifts).toBe(0)
          expect(outcomes[1].counts.traversals).toBe(0)
        }
        if (i === 2 && action === 'pop') expect(outcomes.map((s) => s.output)).toEqual([[40], [10]])
        if (i === 3 && action === 'enqueue')
          expect(outcomes.map((s) => s.state.rear)).toEqual([4, 0])
        if (i === 4 && action === 'dequeue')
          expect(outcomes.map((s) => s.output)).toEqual([[10], [40]])
      }
    }),
  )
})
describe('practice and prediction', () => {
  const solutions: Record<string, Request[]> = {
    build: [
      { op: 'insert', index: 0, value: 5 },
      { op: 'insert', index: 1, value: 10 },
      { op: 'insert', index: 2, value: 15 },
    ],
    splice: [{ op: 'insert', index: 2, value: 25 }],
    wrap: [{ op: 'enqueue', value: 60 }],
    successor: [{ op: 'deleteValue', value: 50 }],
    isolate: [{ op: 'removeEdge', value: 'E', to: 'D' }],
    overflow: [
      { op: 'push', value: 2 },
      { op: 'push', value: 3 },
    ],
  }
  for (const t of tasks)
    it('validates the goal for ' + t.id, () => {
      let state = t.start()
      for (const [i, req] of solutions[t.id].entries()) {
        const step = run(state, req).steps.at(-1)!
        state = step.state
        expect(t.check(state, req.op, step)).toBe(i === solutions[t.id].length - 1)
      }
    })
  it('explains a wrap with the current example’s evaluated modulo', () => {
    const { entry, trace } = preview(example('circularQueue'), 'ring', 'enqueue')
    expect(prediction(entry, trace)).toMatchObject({
      answer: '0',
      explanation: expect.stringContaining('(4 + 1) % 5 = 0'),
    })
  })
})
it('edits a wrapped queue in logical order and rejects malformed priority pairs', () => {
  const ring = apply(example('circularQueue'), { op: 'enqueue', value: 7 })
  expect(fieldsFor(ring, 'create').values).toBe('10, 20, 40, 7')
  const p = example('priority')
  expect(() => parseRequest(p, 'create', { ...fieldsFor(p, 'create'), values: '1@2@3' })).toThrow()
})
it('changes priority direction without reusing a removed item’s arrival number', () => {
  const q = seed('priority', [5, 7, 8, 9], 6, 'int', true, [2, 2, 3, 1])
  const partial = apply(q, { op: 'dequeue' })
  const reversed = switchOrder(partial)
  expect(reversed.slots.map((x) => x?.order).filter(Boolean)).toEqual([4, 1, 2])
  expect(switchOrder(reversed)).toEqual(partial)
  const added = apply(reversed, { op: 'enqueue', priority: 2, value: 10 })
  expect(added.slots[3]?.order).toBe(5)
})
it('can edit a dynamic array after automatic growth beyond the manual capacity range', () => {
  const s = apply(seed('dynamic', Array(9).fill(9), 9), { op: 'insert', index: 0, value: -1 })
  expect(s.capacity).toBe(18)
  expect(parseRequest(s, 'create', fieldsFor(s, 'create')).capacity).toBe(18)
})
