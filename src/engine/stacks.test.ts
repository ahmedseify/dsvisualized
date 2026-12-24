import { describe, expect, it } from 'vitest'
import { stacks } from './stacks'
import { addr, empty, type Request, type State } from './model'
import { seed } from './run'

const last = (s: State, r: Request) => stacks(s, r).steps.at(-1)!
describe.each(['stack', 'linkedStack'] as const)('%s', (kind) => {
  it('rejects empty operations and distinguishes peek and pop', () => {
    const s = empty(kind, 4)
    for (const op of ['peek', 'pop'] as const)
      expect(last(s, { op })).toMatchObject({ status: 'error', state: s, title: 'Stack underflow' })
    const one = last(s, { op: 'push', value: -1 }).state
    expect(last(one, { op: 'peek' })).toMatchObject({ state: one, output: [-1] })
    expect(last(one, { op: 'pop' })).toMatchObject({ state: { size: 0, top: -1 }, output: [-1] })
  })
  it('walks the actual LIFO order through duplicate values and one-element states', () => {
    let s = empty(kind, 7)
    const data = [0, -5, 42, 42, 5, 9, 5]
    for (const value of data) {
      const old = structuredClone(s)
      const trace = stacks(s, { op: 'push', value })
      expect(trace.steps[0].floating?.value).toBe(value)
      expect(s).toEqual(old)
      s = trace.steps.at(-1)!.state
      if (kind === 'linkedStack') {
        expect(s.top).toEqual(s.slots.at(-1)?.id)
        expect(s.slots.at(-1)!.next).toBe(old.size ? old.top : null)
      } else expect(s.top).toBe(s.size - 1)
    }
    expect(last(s, { op: 'display' }).output).toEqual(data.toReversed())
    expect(last(s, { op: 'size' }).output).toEqual([7])
    while (data.length) {
      const popped = last(s, { op: 'pop' })
      expect(popped.output).toEqual([data.pop()])
      if (kind === 'linkedStack') expect(popped.released).toEqual([addr(s.top)])
      s = popped.state
    }
    expect(last(s, { op: 'isEmpty' }).output).toEqual(['true'])
  })
  it('clears each heap allocation or resets the bounded index', () => {
    const s = seed(kind, [1, 2, 3], 3)
    const cleared = last(s, { op: 'clear' })
    expect(cleared.state).toMatchObject({ size: 0, top: -1 })
    if (kind === 'linkedStack')
      expect(cleared.released).toEqual(s.slots.toReversed().map((item) => addr(item!.id)))
    else {
      expect(last(s, { op: 'isFull' }).output).toEqual(['true'])
      expect(last(s, { op: 'push', value: 9 })).toMatchObject({
        title: 'Stack overflow',
        state: s,
        status: 'error',
      })
      expect(last(s, { op: 'create', values: [4, 3, 2, 1], capacity: 2 })).toMatchObject({
        state: s,
        status: 'error',
      })
    }
  })
})
