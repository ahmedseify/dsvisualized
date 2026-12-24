import { describe, expect, it } from 'vitest'
import { arrays } from './arrays'
import { bytes, empty, hex, type DataType, type State, type Request } from './model'
import { result, seed } from './run'

const values = (s: State) => s.slots.flatMap((x) => (x ? [x.value] : []))
const apply = (s: State, r: Request) => result(arrays(s, r))
describe.each(['array', 'dynamic'] as const)('%s', (kind) => {
  it('shifts one item per step in the safe direction at every insert or delete position', () => {
    for (let n = 0; n < 7; n++) {
      const data = Array.from({ length: n }, (_, i) => (i % 3) - 2)
      const s = seed(kind, data, 8)
      for (let index = 0; index <= n; index++) {
        const trace = arrays(s, { op: 'insert', index, value: 11 })
        expect(values(s)).toEqual(data)
        const newData = data.toSpliced(index, 0, 11)
        expect(values(result(trace))).toEqual(newData)
        expect(trace.steps.at(-1)!.counts.shifts).toBe(n - index)
        expect(
          trace.steps.filter((step) => step.title.startsWith('Shift')).map((step) => step.slot),
        ).toEqual(Array.from({ length: n - index }, (_, i) => n - i))
        const erase = arrays(result(trace), { op: 'delete', index })
        expect(erase.steps.at(-1)!.counts.shifts).toBe(n - index)
        expect(values(result(erase))).toEqual(data)
        expect(result(erase).slots).toEqual(s.slots)
      }
    }
  })
  it('keeps invalid reads, writes, capacities and deletions atomic', () => {
    for (const s of [empty(kind), seed(kind, [1, 2])]) {
      const invalid: Request[] = [
        { op: 'create', values: [1, 2], capacity: 1 },
        { op: 'insert', index: -1, value: 9 },
        { op: 'insert', index: s.size + 1, value: 9 },
      ]
      for (const op of ['access', 'delete', 'update'] as const)
        for (const index of [-1, s.size, 0.5]) invalid.push({ op, index, value: 34 })
      invalid.forEach((req) =>
        expect(arrays(s, req).steps.at(-1)).toMatchObject({ status: 'error', state: s }),
      )
    }
  })
  it('finds the first match, excludes empty cells and preserves identity on update', () => {
    const s = seed(kind, [-1, 0, 0, 5])
    expect(arrays(s, { op: 'search', value: 0 }).steps.at(-1)).toMatchObject({
      output: [1],
      counts: { comparisons: 2 },
    })
    expect(arrays(s, { op: 'search', value: 10 }).steps.at(-1)).toMatchObject({
      output: [-1],
      counts: { comparisons: 4 },
    })
    const updated = apply(s, { op: 'update', index: 2, value: 4 })
    expect(updated.slots[2]!.id).toBe(s.slots[2]!.id)
    expect(arrays(updated, { op: 'traverse' }).steps.at(-1)?.output).toEqual([-1, 0, 4, 5])
    expect(values(apply(updated, { op: 'clear' }))).toEqual([])
  })
  it.each(['char', 'float', 'double', 'int', 'string'] as DataType[])(
    'models address spacing and code instantiation for %s',
    (type) => {
      const s = seed(
        kind,
        type === 'char' ? ['X', 'Y'] : type === 'string' ? ['red', 'blue'] : [10, 20],
        4,
        type,
      )
      const trace = arrays(s, { op: 'access', index: 1 })
      expect(trace.steps.at(-1)?.calc).toContain(hex(s.base + bytes[type]))
      expect(trace.fullCode).toContain('Array<' + (type === 'string' ? 'std::string' : type))
      expect(trace.steps.at(-1)?.output).toEqual([s.slots[1]!.value])
    },
  )
})
it('distinguishes static overflow from growth, preserving both blocks until the copy finishes', () => {
  const fixed = seed('array', [2, 4, 6], 3),
    dynamic = seed('dynamic', [2, 4, 6], 3)
  const req: Request = { op: 'insert', index: 1, value: 3 }
  expect(arrays(fixed, req).steps.at(-1)).toMatchObject({ status: 'error', state: fixed })
  const trace = arrays(dynamic, req)
  const copying = trace.steps.filter((s) => s.title.startsWith('Copy index'))
  expect(copying.map((s) => s.buffer?.slots.filter(Boolean).length)).toEqual([1, 2, 3])
  for (const frame of copying) expect(frame.state).toEqual(dynamic)
  expect(trace.steps.some((s) => s.released?.includes(hex(dynamic.base)))).toBe(true)
  expect(result(trace).capacity).toBe(6)
  expect(values(result(trace))).toEqual([2, 3, 4, 6])
  expect(arrays(dynamic, { op: 'resize', capacity: 2 }).steps.at(-1)).toMatchObject({
    state: dynamic,
    status: 'error',
  })
  expect(arrays(dynamic, { op: 'resize', capacity: 3 }).steps.at(-1)?.counts.allocations).toBe(0)
})
