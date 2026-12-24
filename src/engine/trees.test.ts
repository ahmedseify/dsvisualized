import { describe, it, expect } from 'vitest'
import { example, seed, run, result } from './run'
import { addr, type State, type Op, type Value, type Request } from './model'
import { treeValues, children } from './treeData'
import { fieldsFor, parseRequest } from '../lessons'
import { treeDimensions } from '../visuals/Trees'

const end = (s: State, op: Op, value?: Value) => run(s, { op, value }).steps.at(-1)!
const output = (s: State, op: Op) => end(s, op).output
const remove = (s: State, value: Value) => end(s, 'deleteValue', value).state
function invariant(s: State) {
  const seen = new Set<number>()
  function visit(id?: number | null) {
    if (id == null) return
    expect(seen.has(id)).toBe(false)
    seen.add(id)
    const p = s.slots.find((n) => n?.id === id)!
    expect(p).toBeTruthy()
    children(p).forEach(visit)
  }
  visit(s.root)
  expect(seen.size).toBe(s.size)
  expect(s.slots).toHaveLength(s.size)
}

describe('Lecture 6 examples', () => {
  const tree = example('binary', 'char')
  it.each([
    ['preorder', 'ABDECGF'],
    ['inorder', 'DBEAGCF'],
    ['postorder', 'DEBGFCA'],
    ['display', 'ABCDEGF'],
  ] as const)('prints %s in the exact order on the slides', (op, expected) => {
    const step = end(tree, op)
    expect(step.output?.join('')).toBe(expected)
    expect(step.visited?.map((id) => tree.slots.find((n) => n?.id === id)?.value).join('')).toBe(
      expected,
    )
    expect(step.counts.traversals).toBe(7)
  })
  it('distinguishes DFS from the level-order queue and stops on the match', () => {
    expect(end(tree, 'search', 'C').visited).toEqual([1, 2, 4, 5, 3])
    expect(end(tree, 'bfs', 'C').visited).toEqual([1, 2, 3])
    expect(end(tree, 'bfs', 'Z').output).toEqual(['false'])
    expect(end(tree, 'search', 'Z').output).toEqual(['false'])
  })
  it('builds the worked BST exercise and inserts 40 in the second example', () => {
    const bst = seed('bst', [43, 10, 79, 90, 12, 54, 11, 9, 50])
    expect(output(bst, 'display')).toEqual([43, 10, 79, 9, 12, 54, 90, 11, 50])
    expect(output(bst, 'inorder')).toEqual([9, 10, 11, 12, 43, 50, 54, 79, 90])
    expect(end(bst, 'search', 11).visited).toEqual([1, 2, 5, 7])
    expect(end(bst, 'search', 13).output).toEqual(['false'])
    const inserted = end(seed('bst', [100, 20, 500, 10, 30]), 'insertNode', 40).state
    expect(inserted.slots[4]?.right).toBe(inserted.slots[5]?.id)
  })
})
describe('mutations and metrics', () => {
  it('handles missing links and validates level order', () => {
    const s = seed('binary', [1, 'null', 2, 3, 'null', 4])
    expect(treeValues(s)).toEqual([1, 'null', 2, 3, 'null', 4])
    expect(output(s, 'height')).toEqual([3])
    expect(output(s, 'leaves')).toEqual([1])
    expect(output(s, 'degree')).toEqual([1])
    expect(output(s, 'size')).toEqual([4])
    const t = end(s, 'insertNode', 5).state
    expect(treeValues(t)).toEqual([1, 5, 2, 'null', 'null', 3, 'null', 4])
    expect(output(t, 'degree')).toEqual([2])
    expect(treeValues(remove(t, 1))).toEqual([4, 5, 2, 'null', 'null', 3])
    expect(() =>
      parseRequest(s, 'create', { ...fieldsFor(s, 'create'), values: '1,null,null,2' }),
    ).toThrow(/parent/)
    invariant(t)
  })
  it('deletes only the first matching node in a binary tree', () => {
    const s = seed('binary', [1, 2, 2, 4, 5])
    const step = end(s, 'deleteValue', 2)
    expect(treeValues(step.state)).toEqual([1, 5, 2, 4])
    expect(step.released).toEqual([addr(5)])
    expect(end(s, 'deleteValue', 99).state).toEqual(s)
  })
  it.each([
    [[5], 5, []],
    [[5, 3], 5, [3]],
    [[5, 8], 5, [8]],
    [[5, 3, 8], 3, [5, 8]],
    [[5, 3, 8, 6, 7], 5, [6, 3, 8, 7]],
    [[5, 3, 8, 10], 5, [8, 3, 10]],
    [[5, 3, 8, 2, 4], 3, [5, 4, 8, 2]],
  ] as [number[], number, number[]][])(
    'keeps the BST ordered after removing a key from %j',
    (values, key, left) => {
      const s = seed('bst', values)
      const t = remove(s, key)
      invariant(t)
      expect(output(t, 'display')).toEqual(left)
      expect(output(t, 'inorder')).toEqual([...left].sort((a, b) => a - b))
      expect(output(s, 'size')).toEqual([values.length])
      expect(t.seq).toBe(s.seq)
    },
  )
  it('keeps duplicate keys and failed deletes from changing a BST', () => {
    const s = example('bst')
    for (const req of [
      { op: 'insertNode', value: 30 },
      { op: 'create', values: [1, 1] },
      { op: 'deleteValue', value: 0 },
    ] as Request[]) {
      expect(run(s, req).steps.at(-1)).toMatchObject({ state: s, status: 'error' })
    }
    expect(() => parseRequest(s, 'create', { ...fieldsFor(s, 'create'), values: '3,03' })).toThrow(
      /unique/,
    )
  })
  it('frees every child before its parent and preserves the empty-tree base cases', () => {
    const s = example('bst')
    const trace = run(s, { op: 'clear' })
    expect(trace.steps.flatMap((step) => step.released ?? [])).toEqual(
      [4, 5, 2, 6, 7, 3, 1].map(addr),
    )
    trace.steps.forEach((step) => invariant(step.state))
    const empty = result(trace)
    expect(output(empty, 'height')).toEqual([-1])
    expect(output(empty, 'degree')).toEqual([0])
    expect(output(empty, 'leaves')).toEqual([0])
    expect(output(empty, 'isEmpty')).toEqual(['true'])
    expect(end(empty, 'insertNode', 42).state.root).toBe(8)
  })
  it('round trips BST edits through the playground after successor replacement', () => {
    const s = remove(example('bst'), 50)
    const request = parseRequest(s, 'create', fieldsFor(s, 'create'))
    const t = result(run(s, request))
    expect(output(t, 'preorder')).toEqual(output(s, 'preorder'))
  })
})
it('keeps node and address labels separate for wide, skewed and mixed trees', () => {
  const seq = Array.from({ length: 16 }, (_, i) => i + 1)
  for (const initial of [
    seed('binary', seq),
    seed('bst', seq),
    seed('bst', [8, 4, 6, 5, 1, 2, 3, 7, 15, 12, 14, 13, 16, 11, 9, 10]),
  ]) {
    const req: Request = { op: 'display' }
    const step = end(initial, 'display')
    const { goal, w, h } = treeDimensions({
      step,
      initial,
      req,
      addresses: true,
      marker: 'test',
      duration: 0,
    })
    for (const [key, a] of Object.entries(goal)) {
      expect(a.x).toBeGreaterThan(40)
      expect(a.x).toBeLessThan(w - 40)
      expect(a.y).toBeLessThan(h - 54)
      for (const [id, b] of Object.entries(goal))
        if (id !== key && a.y === b.y) expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(126)
    }
  }
})
