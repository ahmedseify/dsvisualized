import {
  addr,
  Recorder,
  type Cost,
  type Details,
  type Item,
  type Request,
  type State,
  type Trace,
  type Value,
  type Vars,
} from './model'
import { listCode } from './listCode'

type Ref = number | null
type Link = 'next' | 'prev'

function complexity(s: State, req: Request, doubly: boolean): Cost {
  const cost = (why: string, best = 'O(n)', typical = 'O(n)') => ({
    best,
    average: typical,
    worst: typical,
    space: 'O(1)',
    why,
  })
  switch (req.op) {
    case 'insert':
      if (req.index === 0 || req.index === s.size)
        return cost(
          'Head and tail are stored directly. Inserting at an end needs one new node and a fixed number of link changes.',
          'O(1)',
          'O(1)',
        )
      return cost(
        'Finding the preceding node takes up to n − 1 hops. Once there, the links change in constant time.',
        'O(1)',
      )
    case 'delete':
      if (req.index === 0)
        return cost(
          'Head is directly accessible. Updating the list ends and freeing one node take constant time.',
          'O(1)',
          'O(1)',
        )
      if (req.index === s.size - 1)
        return doubly
          ? cost('The tail stores a previous link, so its predecessor is one hop away.', 'O(1)', 'O(1)')
          : cost(
              'Tail tells us which node to remove, but the previous node is only reachable by walking from head.',
            )
      return cost(
        'The walk to the predecessor dominates the cost. Unlinking and freeing one node take constant time.',
        'O(1)',
      )
    case 'search':
      return cost(
        'The head might match immediately. Finding the last value or ruling out a match requires visiting all n nodes.',
        'O(1)',
      )
    case 'deleteValue':
      return cost(
        'The first value can match. A missing value forces a full pass. Keeping the predecessor makes removal constant time once located.',
        'O(1)',
      )
    case 'create':
      return cost(
        'Release n old nodes, then allocate m new ones. Tail makes each append constant time. The m result nodes are output storage.',
        'O(n + m)',
        'O(n + m)',
      )
    case 'clear':
      return cost('Each node is detached and freed once. Removing the head needs no search.')
    case 'reverse':
      return cost(
        'Change the links of every node in one pass. Only a few pointer variables are needed, regardless of length.',
      )
    default:
      return cost(
        'Visit each node exactly once and reuse the same pointer. Output is streamed, so it needs no extra list.',
      )
  }
}

// Pointers address nodes in a simulated heap. slots is only the on-screen
// ordering and may deliberately lag the links while a splice is in progress.
export function lists(initial: State, req: Request): Trace {
  const recorder = new Recorder(initial)
  const { state: s, counts } = recorder
  const ring = s.kind === 'circularSingly' || s.kind === 'circularDoubly'
  const doubly = s.kind === 'doubly' || s.kind === 'circularDoubly'
  const { lines, code, fullCode } = listCode(initial, req, ring, doubly)
  const heap = new Map<number, Item>()
  for (const node of s.slots) if (node) heap.set(node.id, node)
  const node = (id: number) => heap.get(id)!
  const forward = (id: number) => node(id).next ?? null
  const name = (id: Ref) => (id === null ? 'nullptr' : String(node(id).value))
  const focus = (...refs: Ref[]) => [...new Set(refs.filter((v): v is number => v !== null))]
  const released: string[] = []
  let vars: Vars = {}
  let floating: Item | undefined
  let at: number | undefined

  function show(key: string, title: string, text: string, details: Details = {}) {
    if (!lines[key]) throw new Error(`Unmapped list statement: ${key}`)
    recorder.step(lines[key], title, text, {
      vars,
      ...(floating ? { floating, at } : {}),
      ...(released.length ? { released } : {}),
      ...details,
    })
  }

  // Reflect the links the algorithm actually wrote. Rendering changes do not
  // count as data movements in the C++ implementation.
  function arrange() {
    const layout: Item[] = []
    let cursor = s.head
    for (let i = 0; i < heap.size; i++) {
      layout.push(node(cursor!))
      cursor = forward(cursor!)
    }
    s.slots = layout
  }

  function point(variable: string, target: Ref) {
    vars[variable] = addr(target)
    counts.pointers++
  }

  function follow(key: string, variable: string, id: number, details: Details = {}) {
    const to = forward(id)
    counts.traversals++
    point(variable, to)
    const note =
      to === null
        ? 'The last link is null, so the walk ends here.'
        : `Follow the next pointer from ${name(id)} to ${name(to)} at ${addr(to)}.`
    show(key, `Move ${variable} to ${name(to)}`, note, {
      focus: focus(to),
      tone: 'examined',
      edge: { id, field: 'next', from: to, to },
      ...details,
    })
    return to
  }

  function setEnd(key: string, which: 'head' | 'tail', target: Ref, why: string) {
    s[which] = target
    counts.pointers++
    show(key, `Update ${which}`, why, { focus: focus(target), tone: 'pointer' })
  }

  function connect(key: string, id: number, field: Link, to: Ref, why: string) {
    const from = node(id)[field] ?? null
    const edge = { id, field, from, to }
    const ids = focus(id, to)
    const source = name(id)
    const target = name(to)
    // Bulk creation and clearing still emit every assignment, without an
    // additional pause before each one.
    if (req.op !== 'create' && req.op !== 'clear') {
      show(key, `Set ${source}’s ${field} pointer`, why, { focus: ids, tone: 'pointer', edge })
    }
    node(id)[field] = to
    counts.pointers++
    const title = to === null ? `Set ${field} to nullptr` : `Link ${source} to ${target}`
    const text =
      req.op === 'create' || req.op === 'clear'
        ? why
        : `The ${field} field of ${source} now holds ${addr(to)}.${to === null ? ' This marks the end of the chain.' : ` That is the address of ${target}.`}`
    show(key, title, text, { focus: ids, tone: 'pointer', edge })
  }

  function validate(index: number, inserting: boolean) {
    const key = inserting ? 'validate' : 'validErase'
    const max = s.size - (inserting ? 0 : 1)
    counts.comparisons += index < 0 ? 1 : 2
    if (!Number.isInteger(index) || index < 0 || index > max) {
      show(
        key,
        max < 0 ? 'The list is empty' : 'Index out of range',
        max < 0
          ? 'There is no node to delete. Insert a node first.'
          : `Choose a whole number from 0 to ${max}. The list stays unchanged.`,
        { status: 'error', tone: 'deleted' },
      )
      return false
    }
    if (req.op !== 'create')
      show(
        key,
        'Check the index',
        inserting
          ? `You can insert at any index from 0 through ${max}. Index ${max} adds a node at the end.`
          : `Index ${index} is in range. There ${s.size === 1 ? 'is one node' : `are ${s.size} nodes`} in this list.`,
        { calc: `0 ≤ ${index} ≤ ${max}` },
      )
    return true
  }

  // For a circular list, the predecessor of the head is the tail.
  function predecessor(index: number, inserting: boolean): Ref {
    let current: Ref
    if (index === 0) {
      current = ring ? s.tail : null
      point('current', current)
      show(
        'first',
        'Locate the beginning',
        current === null
          ? 'No node comes before this position. Start with a null predecessor.'
          : 'The list forms a ring, so the tail points to the head.',
        { focus: focus(current), tone: 'examined' },
      )
    } else if (inserting && index === s.size) {
      current = s.tail
      point('current', current)
      show(
        'fromTail',
        'Go straight to the tail',
        'The tail pointer gives us the last node without walking the list.',
        { focus: focus(current), tone: 'examined' },
      )
    } else if (!inserting && doubly && index === s.size - 1) {
      current = node(s.tail!).prev!
      counts.traversals++
      point('current', current)
      show(
        'beforeTail',
        'Step back from the tail',
        'The prev field gives us the predecessor in a single hop.',
        {
          focus: focus(current),
          tone: 'examined',
          edge: { id: s.tail!, field: 'prev', from: current, to: current },
        },
      )
    } else {
      current = s.head
      point('current', current)
      show(
        'start',
        'Start at the head',
        `Set current to the first node. We need the node at index ${index - 1}, just before the target.`,
        { focus: focus(current), tone: 'examined' },
      )
      for (let i = 0; i < index - 1; i++) {
        vars.i = i
        current = follow('advance', 'current', current!)
      }
      delete vars.i
    }
    return current
  }

  function insert(index: number, value: Value) {
    const bulk = req.op === 'create'
    vars = { index, value }
    if (bulk) {
      vars.count = req.values!.length
      vars.i = index
      show(
        'append',
        `Append ${value}`,
        `Insert the next value at index ${index}, after all existing nodes.`,
      )
    } else {
      const left = s.slots[index - 1]
      const right = s.slots[index]
      const where = !s.size
        ? 'as the first node'
        : index === 0
          ? 'before the head'
          : index === s.size
            ? 'after the tail'
            : left && right
              ? `between ${left.value} and ${right.value}`
              : `at position ${index}`
      show(
        'insert',
        `Insert at index ${index}`,
        `Insert ${value} ${where}. We count from zero, so the head is at index 0.`,
      )
    }
    if (!validate(index, true)) return
    const id = ++s.seq
    floating = { id, value: 0, next: null, ...(doubly ? { prev: null } : {}) }
    at = index
    heap.set(id, floating)
    counts.allocations++
    point('newNode', id)
    show(
      'allocate',
      'Allocate a node',
      `Reserve memory on the heap at ${addr(id)}. The new node starts with zero data and null links.`,
      { focus: [id], tone: 'inserted' },
    )
    floating.value = value
    show(
      'store',
      `Store ${value}`,
      'Use the arrow operator (->) to write the value into the data field of newNode.',
      { focus: [id], tone: 'inserted' },
    )
    const current = predecessor(index, true)
    if (current !== null) {
      const successor = forward(current)
      if (!bulk)
        show(
          'branch',
          'Find the insertion point',
          successor === null
            ? `The last node holds ${name(current)}. Its next pointer is null.`
            : `The next pointer of ${name(current)} leads to ${name(successor)}. Keep this connection until the new node knows where to point.`,
          { focus: focus(current, successor), tone: 'examined' },
        )
      connect(
        'linkNext',
        id,
        'next',
        successor,
        successor === null
          ? 'A new tail needs a null next pointer.'
          : `Copy the address from current->next into newNode->next so we keep a path to ${name(successor)}.`,
      )
      connect(
        'linkCurrent',
        current,
        'next',
        id,
        'Redirect current->next to the new node. No other node has to move in memory.',
      )
    } else {
      connect(
        'linkFirst',
        id,
        'next',
        ring ? id : s.head,
        ring
          ? 'The first node in a ring points back to itself.'
          : 'Copy the old head address so the rest of the list stays reachable.',
      )
    }
    if (doubly) {
      connect(
        'linkPrev',
        id,
        'prev',
        current ?? (ring ? id : null),
        'Set the link that lets us walk back from the new node.',
      )
      const after = forward(id)
      if (after !== null)
        connect('linkBack', after, 'prev', id, 'The successor must now point back to the new node.')
    }
    if (index === 0) setEnd('setHead', 'head', id, 'The new node comes first. Start future walks here.')
    if (index === s.size)
      setEnd('setTail', 'tail', id, 'The new node comes last. Save its address for the next append.')
    floating = undefined
    arrange()
    if (!bulk)
      show(
        'setTail',
        'Put the node in place',
        `Follow the updated links to see ${value} at index ${index}. Its memory address stays ${addr(id)}.`,
        { focus: [id], tone: 'inserted' },
      )
    s.size++
    show('grow', 'Increase the size', `One node was added, so the list size is now ${s.size}.`, {
      focus: [id],
      tone: 'inserted',
      calc: `${s.size - 1} + 1 = ${s.size}`,
    })
    if (!bulk)
      show(
        'inserted',
        'Insertion complete',
        `The list now contains ${value} at index ${index}. All ${s.size} nodes are reachable from head.`,
        { focus: [id], tone: 'inserted' },
      )
  }

  function unlink(current: Ref, temp: number, index: number) {
    if (vars.current === undefined) point('current', current)
    const after = forward(temp)
    if (current !== null && s.size > 1)
      connect(
        'bypass',
        current,
        'next',
        after,
        'Bypass the node being removed. Its successor must remain reachable.',
      )
    if (doubly && after !== null && s.size > 1)
      connect(
        'bypassBack',
        after,
        'prev',
        current,
        'Repair the backward link as well, so it no longer leads to the removed node.',
      )
    if (temp === s.head)
      setEnd(
        'dropHead',
        'head',
        s.size === 1 ? null : after,
        s.size === 1
          ? 'The only node is leaving. Clear the entry point.'
          : 'Start the list at the next node.',
      )
    if (temp === s.tail)
      setEnd(
        'dropTail',
        'tail',
        s.size === 1 ? null : current,
        s.size === 1 ? 'An empty list has no tail.' : 'The predecessor is now the last node.',
      )
    floating = node(temp)
    at = index
    s.slots.splice(index, 1)
    show(
      'release',
      'Detach the node',
      `Only temp is needed to free the detached node at ${addr(temp)}. It is still allocated.`,
      { focus: [temp], tone: 'deleted' },
    )
    heap.delete(temp)
    released.push(addr(temp))
    floating = undefined
    delete vars.temp
    if (current === temp) delete vars.current
    show(
      'release',
      'Free the memory',
      `delete releases ${addr(temp)}. We must never read this address through the old pointer again.`,
      { tone: 'deleted' },
    )
    s.size--
    show(
      'shrink',
      'Decrease the size',
      `${s.size} ${s.size === 1 ? 'node remains' : 'nodes remain'} in the list.`,
      { calc: `${s.size + 1} − 1 = ${s.size}` },
    )
  }

  function erase(index: number) {
    vars = { index }
    show(
      'erase',
      `Delete at index ${index}`,
      'Locate the target node, repair the links, then release its memory.',
    )
    if (!validate(index, false)) return
    const current = predecessor(index, false)
    const temp = (current === null ? s.head : forward(current))!
    const value = name(temp)
    point('temp', temp)
    show(
      'victim',
      `Keep a pointer to ${value}`,
      'Save the address in temp so we can release the node after unlinking it.',
      { focus: [temp], tone: 'deleted' },
    )
    unlink(current, temp, index)
    show(
      'erased',
      'Deletion complete',
      `Removed ${value} from index ${index}. The other nodes keep their original addresses.`,
    )
  }

  function stopReason() {
    if (!s.size) return 'There are no nodes to visit.'
    return ring
      ? `We visited all ${s.size} nodes. The next pointer returns to head, so the size counter stops the loop.`
      : 'A null next pointer marks the end of the list.'
  }

  function eraseValue(value: Value) {
    vars = { value }
    show(
      'eraseValue',
      `Delete the first ${value}`,
      'Walk forward, keeping track of the preceding node so we can repair its link.',
    )
    let current: Ref = ring ? s.tail : null
    let temp = s.head
    point('current', current)
    show(
      'initPrior',
      'Keep the predecessor',
      ring ? 'The tail links back to the head.' : 'Nothing comes before the head.',
      { focus: focus(current), tone: 'pointer' },
    )
    point('temp', temp)
    show('initTemp', 'Start at the head', 'Use temp to inspect each candidate.', {
      focus: focus(temp),
      tone: 'examined',
    })
    for (let i = 0; temp !== null && i < s.size; i++) {
      vars.i = i
      counts.comparisons++
      const match = node(temp).value === value
      show(
        'compareTemp',
        `Check index ${i}`,
        match
          ? 'The values match. Remove this node and leave any later duplicates alone.'
          : `${name(temp)} differs from ${value}. Keep looking.`,
        { focus: [temp], tone: match ? 'deleted' : 'examined' },
      )
      if (match) {
        unlink(current, temp, i)
        show(
          'erasedMatch',
          'Deletion complete',
          `Removed the first occurrence of ${value}, at index ${i}.`,
        )
        return
      }
      current = temp
      point('current', current)
      show('followPrior', 'Remember this node', 'Keep its address before advancing temp.', {
        focus: [current],
        tone: 'pointer',
      })
      temp = follow('followTemp', 'temp', temp)
    }
    delete vars.i
    show(
      'noMatch',
      'Value not found',
      `${stopReason()} No node holds ${value}, so the list is unchanged.`,
      { status: 'error', tone: 'deleted' },
    )
  }

  function walk(op: 'display' | 'traverse' | 'search') {
    const searching = op === 'search'
    const output: Value[] = []
    if (searching) vars.value = req.value!
    show(
      op,
      searching ? `Find ${req.value}` : op === 'display' ? 'Display the list' : 'Traverse the list',
      ring
        ? 'A ring has no null link at the end. Count visits to stop after one complete lap.'
        : 'Start at the head and follow next pointers until you reach nullptr.',
    )
    let current = s.head
    point('current', current)
    show(
      'initWalk',
      'Start at the head',
      s.size ? 'Copy the head address into current. The head itself stays in place.' : stopReason(),
      { focus: focus(current), tone: 'pointer' },
    )
    for (let i = 0; current !== null && i < s.size; i++) {
      vars.i = i
      const value = node(current).value
      if (searching) {
        counts.comparisons++
        const match = value === req.value
        show(
          'compare',
          `Check index ${i}`,
          match
            ? `${value} matches the requested value.`
            : `${value} differs from ${req.value}. Try the next node.`,
          { focus: [current], tone: 'examined' },
        )
        if (match) {
          show(
            'found',
            `Found at index ${i}`,
            `Return ${i}, the first position containing ${value}. The search ends here.`,
            { focus: [current], tone: 'inserted', output: [i] },
          )
          return
        }
      } else {
        output.push(value)
        show(
          'visit',
          `Visit index ${i}`,
          op === 'display'
            ? `Print ${value} after the values already displayed.`
            : `Pass ${value} to the visit function. Here we collect the values in order.`,
          { focus: [current], tone: 'examined', output },
        )
      }
      current = follow('walk', 'current', current, searching ? {} : { output })
    }
    delete vars.i
    if (searching)
      show(
        'miss',
        'Value not found',
        `${stopReason()} Return −1 because no node contains ${req.value}.`,
        { status: 'error', tone: 'deleted', output: [-1] },
      )
    else
      show(
        op === 'display' ? 'endPrint' : 'visitLoop',
        op === 'display' ? 'Output complete' : 'Traversal complete',
        stopReason(),
        { output },
      )
  }

  function reverse() {
    show(
      'reverse',
      'Reverse the list',
      'Turn the links around one node at a time. The values stay in their own nodes.',
    )
    let previous: Ref = ring ? s.tail : null
    let current = s.head
    point('previous', previous)
    show(
      'initPrevious',
      'Choose the first target',
      ring && s.size
        ? 'The old head must link back to the old tail to close the reversed ring.'
        : 'Start with a null predecessor.',
      { focus: focus(previous), tone: 'pointer' },
    )
    point('current', current)
    show(
      'initReverse',
      'Start at the head',
      ring
        ? 'Visit exactly size nodes, even though the links form a loop.'
        : 'Walk the original chain until current is null.',
      { focus: focus(current), tone: 'examined' },
    )
    for (let i = 0; current !== null && i < s.size; i++) {
      vars.i = i
      const temp = forward(current)
      point('temp', temp)
      show(
        'saveNext',
        'Save the next link',
        'Keep a path to the rest of the original chain before changing this pointer.',
        { focus: [current], tone: 'examined' },
      )
      connect('reverseNext', current, 'next', previous, 'Point back to the last node we visited.')
      if (doubly)
        connect('reversePrev', current, 'prev', temp, 'The old next node now comes before this one.')
      previous = current
      point('previous', previous)
      show('savePrevious', 'Move previous', 'Keep the address of the node we just reversed.', {
        focus: [previous],
        tone: 'pointer',
      })
      current = temp
      point('current', current)
      counts.traversals++
      show('advanceReverse', 'Follow the saved link', 'Continue along the original chain using temp.', {
        focus: focus(current),
        tone: 'examined',
      })
      delete vars.temp
    }
    delete vars.i
    setEnd('reverseTail', 'tail', s.head, 'The old first node now ends the reversed list.')
    s.head = previous
    counts.pointers++
    arrange()
    show(
      'reverseHead',
      'Reversal complete',
      s.size
        ? 'The last node visited becomes the new head. Follow its links to read the reversed order.'
        : 'An empty list stays empty.',
      { focus: focus(s.head), tone: 'inserted' },
    )
  }

  function clear() {
    show(
      req.op === 'create' ? 'clearOld' : 'clear',
      'Clear the list',
      'Remove the head repeatedly until every node has been freed.',
    )
    while (s.size > 0) {
      const temp = s.head!
      point('temp', temp)
      show(
        'clearTemp',
        'Save the head',
        `Keep a temporary pointer to ${name(temp)} before removing it.`,
        { focus: [temp], tone: 'deleted' },
      )
      unlink(ring ? s.tail : null, temp, 0)
      vars = {}
    }
    show('clearLoop', 'The list is empty', 'Size is zero. Both head and tail are null.')
  }

  switch (req.op) {
    case 'create': {
      const values = req.values ?? []
      vars.count = values.length
      show(
        'create',
        'Create a linked list',
        'Start with an empty list, then append each value in order.',
      )
      if (s.size) clear()
      values.forEach((value, i) => insert(i, value))
      vars = { count: values.length }
      show(
        'build',
        'List created',
        s.size
          ? `All ${s.size} nodes are linked. Head points to the first and tail to the last.`
          : 'There are no nodes. Head and tail both hold nullptr.',
      )
      break
    }
    case 'insert':
      insert(req.index!, req.value!)
      break
    case 'delete':
      erase(req.index!)
      break
    case 'deleteValue':
      eraseValue(req.value!)
      break
    case 'search':
    case 'traverse':
    case 'display':
      walk(req.op)
      break
    case 'reverse':
      reverse()
      break
    case 'clear':
      clear()
      break
  }
  return recorder.finish(code, fullCode, complexity(initial, req, doubly))
}
