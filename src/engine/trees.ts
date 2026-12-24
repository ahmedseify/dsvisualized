import {
  addr,
  Recorder,
  type State,
  type Item,
  type Request,
  type Cost,
  type Details,
  type Value,
} from './model'
import { treeCode } from './treeCode'
import { children, validateTree } from './treeData'

function cost(s: State, { op }: Request): Cost {
  const n = 'O(n)',
    one = 'O(1)',
    log = 'O(log n)',
    h = 'O(h)',
    width = 'O(w)'
  const fixed = (time: string, space: string, why: string) => ({
    best: time,
    average: time,
    worst: time,
    space,
    why,
  })
  if (op === 'isEmpty') return fixed(one, one, 'Only the root pointer is tested.')
  if (op === 'create')
    return s.kind === 'bst'
      ? {
          best: 'O(m + n log n)',
          average: 'O(m + n log n)',
          worst: 'O(m + n²)',
          space: h,
          why: 'Release m old nodes, then insert n keys. Random order usually gives short paths. Sorted keys make a chain. h is the maximum height.',
        }
      : fixed(
          'O(m + n)',
          'O(h + w)',
          'Release m existing nodes recursively. The queue builds n new nodes in level order. h is the old height and w is the new maximum width.',
        )
  const update = op === 'insertNode' || op === 'deleteValue'
  if (s.kind === 'bst' && (update || op === 'search'))
    return {
      best: one,
      average: log,
      worst: n,
      space: op === 'insertNode' ? h : one,
      why: 'A path costs O(h) for height h. Random insertion order usually gives logarithmic height. A chain has height n − 1. Deletion may also descend to a successor.',
    }
  const queue = update || op === 'display' || op === 'bfs'
  const c = fixed(
    n,
    queue ? width : h,
    queue
      ? 'The queue holds parts of two adjacent levels, bounded by the maximum width w. Each node is processed at most once.'
      : 'Each node is visited once. Recursive calls follow one path at a time, bounded by the height h.',
  )
  if (op === 'search' || op === 'bfs' || op === 'insertNode') c.best = one
  return c
}

type Link = { parent?: Item; side: 'left' | 'right' }
export function trees(initial: State, req: Request) {
  const r = new Recorder(initial),
    s = r.state,
    { op } = req,
    bst = s.kind === 'bst'
  const { code, fullCode, lines } = treeCode(initial, req)
  const finish = () => r.finish(code, fullCode, cost(initial, req))
  const nodes = new Map(s.slots.map((n) => [n!.id, n!]))
  const node = (id?: number | null) => (id == null ? undefined : nodes.get(id))
  const root: Link = { side: 'left' }
  const get = ({ parent, side }: Link) => node(parent ? parent[side] : s.root)
  function link({ parent, side }: Link, id: number | null) {
    if (parent) parent[side] = id
    else s.root = id
    r.counts.pointers++
  }
  const links = (parent: Item): Link[] => [
    { parent, side: 'left' },
    { parent, side: 'right' },
  ]
  const visited: number[] = [],
    output: Value[] = []
  function step(mark: string, title: string, text: string, n?: Item, d: Details = {}) {
    const { vars, ...rest } = d
    r.step(mark ? lines[mark] : 1, title, text, {
      focus: n ? [n.id] : [],
      tone: 'examined',
      visited,
      vars: {
        ...(req.value != null ? { key: req.value } : {}),
        ...(n ? { current: addr(n.id) } : {}),
        ...vars,
      },
      ...rest,
    })
  }
  function fail(message: string, detail: string, n?: Item, mark = '') {
    step(mark, message, detail, n, { status: 'error', tone: 'deleted' })
    return finish()
  }
  function release(at: Link, n: Item, child?: Item) {
    link(at, child?.id ?? null)
    s.slots = s.slots.filter((x) => x !== n)
    nodes.delete(n.id)
    s.size--
    step(
      'free',
      'Free ' + addr(n.id),
      child ? 'The child now occupies the old link.' : 'The empty link now holds nullptr.',
      child ?? at.parent,
      { released: [addr(n.id)], tone: 'inserted' },
    )
  }
  function add(at: Link, value: Value) {
    const n: Item = { id: ++s.seq, value, left: null, right: null }
    nodes.set(n.id, n)
    s.slots.push(n)
    s.size++
    link(at, n.id)
    r.counts.allocations++
    step(
      'add',
      'Insert ' + value,
      at.parent
        ? `Set the ${at.side} link of ${at.parent.value} to ${addr(n.id)}. Both child links start empty.`
        : 'Make the new node the root. Both child links start empty.',
      n,
      { tone: 'inserted' },
    )
  }
  function ordered(key: Value) {
    let at = root,
      p = get(at)
    while (p) {
      r.counts.traversals++
      r.counts.comparisons++
      visited.push(p.id)
      if (key === p.value) break
      const side = key < p.value ? 'left' : 'right'
      r.counts.comparisons++
      step(
        side,
        'Go ' + side,
        `${key} is ${side === 'left' ? 'smaller' : 'larger'} than ${p.value}. Follow the ${side} link.`,
        p,
        {
          vars: { key, next: addr(p[side]) },
          calc: `${key} ${side === 'left' ? '<' : '>'} ${p.value} → ${side}`,
        },
      )
      at = { parent: p, side }
      p = get(at)
    }
    return at
  }
  const first = get(root)
  const starts: Record<string, string> = {
    create: bst
      ? 'Insert each key from left to right, starting with an empty BST.'
      : 'Fill child links in level order. A null entry leaves a gap.',
    insertNode: bst
      ? 'Compare the new key with each node until a link is empty.'
      : 'Use a queue to find the first free link in level order.',
    deleteValue: bst
      ? 'Find the key, then check how many children it has.'
      : 'Locate the first match and the deepest rightmost node in level order.',
    search: bst
      ? 'Compare the key and rule out one subtree at each step.'
      : 'Search depth first. Test the node, then the left and right subtrees.',
    bfs: 'Search one level at a time. Each child joins the back of the queue.',
    preorder: 'Print the node first, then walk left and right.',
    inorder: 'Walk left, print the node, then walk right.',
    postorder: 'Walk left and right before printing the node.',
    display: 'Print each level from left to right using a queue.',
    height: 'Count edges on the longest path down to a leaf. A leaf has height 0.',
    leaves: 'Count nodes with no children. Combine the two subtree totals.',
    size: 'Each nonempty subtree contributes its root plus the sizes of both subtrees.',
    degree: 'Find the largest number of children belonging to any one node.',
    clear: 'Release children before their parent using post-order.',
    isEmpty: 'An empty tree has a null root pointer.',
  }
  step('', first ? 'Start at the root' : 'Start with an empty tree', starts[op], first, {
    tone: 'selected',
  })
  if (op === 'isEmpty') {
    step(
      '',
      first ? 'Tree has nodes' : 'Tree is empty',
      'The root pointer holds ' + addr(s.root) + '.',
      first,
      { output: [String(!first)] },
    )
  } else if (op === 'create') {
    const values = req.values ?? []
    try {
      validateTree(s.kind, values)
    } catch (e) {
      return fail('Invalid tree', (e as Error).message)
    }
    const released = s.slots.map((n) => addr(n!.id))
    s.slots = []
    s.size = 0
    s.root = null
    nodes.clear()
    r.counts.pointers += released.length
    step(
      'reset',
      'Initialize root',
      'Release the previous tree and set root to nullptr.',
      undefined,
      { released },
    )
    const queue = [root]
    for (const key of values) {
      visited.length = 0
      const at = bst ? ordered(key) : queue.shift()!
      if (key === 'null') {
        step(
          'skip',
          'Leave a gap',
          at.parent
            ? `Keep the ${at.side} link of ${at.parent.value} empty.`
            : 'Leave the root empty.',
          at.parent,
        )
      } else {
        add(at, key)
        if (!bst) queue.push(...links(get(at)!))
      }
    }
  } else if (op === 'insertNode' || op === 'deleteValue' || (op === 'search' && bst)) {
    const key = req.value!
    const insert = op === 'insertNode'
    if (insert && s.size >= 16)
      return fail('Tree is full', 'The visualization supports 16 nodes. Delete one first.')
    let at = root,
      last = root
    if (bst) at = ordered(key)
    else {
      const queue = [root]
      let match: Link | undefined
      while (queue.length) {
        const here = queue.shift()!,
          p = get(here)
        if (!p) {
          if (insert) {
            at = here
            break
          }
          continue
        }
        last = here
        r.counts.traversals++
        visited.push(p.id)
        if (!insert && !match) {
          r.counts.comparisons++
          if (p.value === key) match = here
        }
        queue.push(...links(p))
        step(
          'scan',
          match === here ? 'Mark the target' : 'Inspect ' + p.value,
          insert
            ? 'Queue both child links and check the next position.'
            : match
              ? 'Keep this target while locating the last node.'
              : 'Continue looking for the key in level order.',
          p,
          {
            pending: queue.flatMap((l) => get(l)?.id ?? []),
            vars: match ? { target: addr(get(match)!.id) } : {},
          },
        )
      }
      if (!insert && !match)
        return fail(
          'Key not found',
          'There is no matching node to remove.',
          undefined,
          first ? 'miss' : 'empty',
        )
      if (match) at = match
    }
    const p = get(at)
    if (insert) {
      if (p)
        return fail(
          'Duplicate key',
          'Each BST key must be unique. The tree stays unchanged.',
          p,
          'equal',
        )
      add(at, key)
    } else if (op === 'search') {
      step(
        p ? 'equal' : 'miss',
        p ? 'Found ' + key : 'Key not found',
        p ? 'The key matches at ' + addr(p.id) + '.' : 'The search reached a null link.',
        p,
        { output: [String(!!p)], tone: 'inserted' },
      )
    } else {
      if (!p)
        return fail(
          'Key not found',
          'The search reached a null link. Nothing was removed.',
          undefined,
          'miss',
        )
      if (bst)
        step(
          'equal',
          'Found ' + key,
          'This node has ' +
            children(p).length +
            (children(p).length === 1 ? ' child.' : ' children.'),
          p,
          { tone: 'deleted' },
        )
      let replacement = last
      if (bst && p.left && p.right) {
        replacement = { parent: p, side: 'right' }
        r.counts.traversals++
        visited.push(p.right)
        step(
          'successor',
          'Find the successor',
          'Start in the right subtree. Its smallest key comes next in sorted order.',
          get(replacement),
        )
        while (get(replacement)!.left) {
          replacement = { parent: get(replacement), side: 'left' }
          r.counts.traversals++
          visited.push(get(replacement)!.id)
          step(
            'smaller',
            'Follow the left link',
            'Keep going left until there is no smaller key in this subtree.',
            get(replacement),
          )
        }
      } else if (bst) replacement = at
      const victim = get(replacement)!
      if (p !== victim) {
        p.value = victim.value
        step(
          'copy',
          'Copy ' + victim.value,
          bst
            ? 'Copy the successor key. Remove the original successor next.'
            : 'Copy the last value into the matched node. Remove the original leaf next.',
          p,
          { focus: [p.id, victim.id], tone: 'pointer' },
        )
      }
      const child = node(victim.left ?? victim.right)
      step(
        'remove',
        child ? 'Promote the only child' : 'Unlink the leaf',
        child
          ? `Reconnect the incoming link to ${child.value}.`
          : 'Replace the incoming link with nullptr.',
        victim,
        { tone: 'deleted' },
      )
      release(replacement, victim, child)
    }
  } else if (op === 'display' || op === 'bfs') {
    const queue = first ? [first] : []
    const search = op === 'bfs'
    while (queue.length) {
      const p = queue.shift()!
      r.counts.traversals++
      visited.push(p.id)
      if (search) r.counts.comparisons++
      else output.push(p.value)
      const found = search && p.value === req.value
      step(
        'visit',
        found ? 'Found ' + p.value : 'Visit ' + p.value,
        found ? 'The key matches. Stop the search.' : 'Remove the first node from the queue.',
        p,
        {
          pending: queue.map((x) => x.id),
          output: found ? ['true'] : output,
          tone: found ? 'inserted' : 'examined',
        },
      )
      if (found) return finish()
      const kids = children(p).map((id) => node(id)!)
      if (kids.length) {
        queue.push(...kids)
        step(
          'queue',
          'Enqueue children',
          'Add children from left to right. The earliest arrival comes out first.',
          p,
          {
            pending: queue.map((x) => x.id),
            output,
            calc: 'Queue  ' + queue.map((x) => x.value).join(' → '),
            vars: { waiting: queue.length },
          },
        )
      }
    }
    step(
      'miss',
      search ? 'Key not found' : 'Level-order complete',
      'The queue is empty.',
      undefined,
      { output: search ? ['false'] : output },
    )
  } else {
    const metric = (
      { height: 'height', leaves: 'leaf count', degree: 'degree', size: 'node count' } as Partial<
        Record<Request['op'], string>
      >
    )[op]
    const empty = op === 'height' ? -1 : 0
    let found: Item | undefined
    function walk(at: Link, depth: number): number {
      const p = get(at)
      if (!p || found) return empty
      r.counts.traversals++
      const visit = () => {
        visited.push(p.id)
        if (op === 'search') {
          r.counts.comparisons++
          if (p.value === req.value) found = p
          step(
            'equal',
            found ? 'Found ' + p.value : 'Compare ' + p.value,
            found ? 'Stop at the first match.' : 'No match. Continue in pre-order.',
            p,
            { vars: { depth }, tone: found ? 'inserted' : 'examined' },
          )
        } else {
          output.push(p.value)
          step('visit', 'Print ' + p.value, starts[op], p, { output, vars: { depth } })
        }
      }
      if (op === 'preorder' || op === 'search') visit()
      const descend = (side: 'left' | 'right') => {
        if (found || !p[side]) return empty
        step(
          side,
          'Walk ' + side,
          `Follow the ${side} link from ${p.value} to ${node(p[side])!.value}. Return here when the subtree is complete.`,
          p,
          { vars: { depth, next: addr(p[side]) }, output, tone: 'pointer' },
        )
        return walk({ parent: p, side }, depth + 1)
      }
      const left = descend('left')
      if (op === 'inorder') visit()
      const right = descend('right')
      if (op === 'postorder') visit()
      if (op === 'clear') {
        step(
          'remove',
          'Release ' + p.value,
          'The child links are empty. This node can now be freed.',
          p,
          { tone: 'deleted', vars: { depth } },
        )
        release(at, p)
      }
      if (!metric) return 0
      const count = children(p).length
      const value =
        op === 'height'
          ? 1 + Math.max(left, right)
          : op === 'degree'
            ? Math.max(count, left, right)
            : op === 'size'
              ? 1 + left + right
              : count
                ? left + right
                : 1
      const formula =
        op === 'height'
          ? `1 + max(${left}, ${right})`
          : op === 'degree'
            ? `max(${count}, ${left}, ${right})`
            : op === 'size'
              ? `1 + ${left} + ${right}`
              : count
                ? `${left} + ${right}`
                : 'Leaf'
      visited.push(p.id)
      step(
        'visit',
        `${p.value} returns ${value}`,
        count
          ? 'Combine the subtree results and return to the parent.'
          : 'This node has no children.',
        p,
        { vars: { depth, left, right, result: value }, calc: formula + ' = ' + value },
      )
      return value
    }
    const value = walk(root, 0)
    if (metric)
      step(
        first ? 'visit' : '',
        'Tree ' + metric + ' = ' + value,
        first
          ? 'The root returns the result for the entire tree.'
          : 'Use the base case for an empty tree.',
        first,
        { output: [value], tone: 'inserted' },
      )
    else if (op === 'search')
      step(
        found ? 'equal' : 'miss',
        found ? 'Key found' : 'Key not found',
        found ? 'Return true to the caller.' : 'No node matched this key.',
        found,
        { output: [String(!!found)], tone: 'inserted' },
      )
    else if (op === 'clear')
      step(first ? 'free' : '', 'Tree cleared', 'The root now holds nullptr.')
    else
      step(
        first ? 'visit' : '',
        'Traversal complete',
        `Printed ${output.length} values in ${op} sequence.`,
        undefined,
        { output },
      )
  }
  return finish()
}
