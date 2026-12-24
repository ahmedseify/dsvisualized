import type { State, Item, Value } from './model'

// Preserve gaps when editing a binary tree. BST level order reconstructs its shape by insertion.
export function treeValues(s: State) {
  const nodes = new Map(s.slots.map((n) => [n!.id, n!]))
  const queue = [s.root]
  const values: Value[] = []
  while (queue.length) {
    const id = queue.shift()
    if (id == null) {
      if (s.kind === 'binary') values.push('null')
      continue
    }
    const n = nodes.get(id)!
    values.push(n.value)
    queue.push(n.left, n.right)
  }
  while (values.at(-1) === 'null') values.pop()
  return values
}

export function validateTree(kind: State['kind'], values: Value[]) {
  let open = 1,
    size = 0
  const seen = new Set<Value>()
  for (const v of values) {
    if (!open) throw Error('A node needs an available parent. Check the null entries.')
    open--
    if (v === 'null' && kind === 'binary') continue
    if (kind === 'bst' && seen.has(v))
      throw Error('BST keys must be unique. Repeat found at ' + v + '.')
    seen.add(v)
    open += 2
    if (++size > 16) throw Error('The visualization supports up to 16 nodes.')
  }
}

export function children(node: Item) {
  return [node.left, node.right].filter((id): id is number => id != null)
}
