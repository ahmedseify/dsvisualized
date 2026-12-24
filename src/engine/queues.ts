import {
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
import { queueSource } from './queueCode'

// Reconfigure the ordering rule without assigning fresh arrival numbers.
export function switchOrder(state: State): State {
  if (state.kind !== 'priority') throw new Error('Only priority queues have an ordering rule.')
  const highFirst = !state.highFirst
  const items = state.slots.filter((item) => item !== null)
  items.sort((a, b) => (highFirst ? -1 : 1) * (a.priority! - b.priority!) || a.order! - b.order!)
  return { ...state, highFirst, slots: [...items, ...Array(state.capacity - items.length).fill(null)] }
}

function queueCost({ kind }: State, { op }: Request): Cost {
  const ranked = kind === 'priority'
  const constant = 'O(1)',
    linear = 'O(n)'
  const cost = (why: string, best = constant, average = best): Cost => ({
    best,
    average,
    worst: average,
    space: constant,
    why,
  })
  switch (op) {
    case 'create':
      return ranked
        ? cost(
            'Each new item can pass every earlier arrival. Already ordered input needs just one pass.',
            linear,
            'O(n²)',
          )
        : cost(
            'Each input uses one array write. The queue itself is the result, so it does not count as extra space.',
            linear,
          )
    case 'display':
      return cost(
        'Visit each item once and print it immediately. Only two loop indexes are needed.',
        linear,
      )
    case 'enqueue':
      return ranked
        ? cost(
            'An item can stay at the back or pass up to n items. Only the incoming record needs temporary storage.',
            constant,
            linear,
          )
        : cost('Test for space, update REAR and write one slot. No existing item moves.')
    case 'changePriority':
      return cost(
        'Keep the original arrival number and move past any neighbors now out of order. The item may stay put or cross the entire array.',
        constant,
        linear,
      )
    case 'dequeue':
      return ranked
        ? cost(
            'The winner is at index 0. Every successful removal shifts the other n − 1 items left, even when priorities tie.',
            linear,
          )
        : cost('Read the first item and advance FRONT. All other items stay in their slots.')
    case 'peek':
    case 'peekRear':
      return cost('Read one slot using the stored index. No search or movement is needed.')
    case 'clear':
      return cost(
        'Reset the indexes and count. The array stays allocated and old slots can be overwritten.',
      )
    default:
      return cost('Use the saved count or end index directly, regardless of the number of items.')
  }
}

export function queues(initial: State, req: Request): Trace {
  const rec = new Recorder(initial)
  const { state: q, counts } = rec
  const { code, fullCode, line } = queueSource(initial, req)
  const ring = q.kind === 'circularQueue'
  const ranked = q.kind === 'priority'
  const linear = q.kind === 'queue'
  const direction = q.highFirst ? 'larger' : 'smaller'
  const vars: Vars = {}
  const done = () => rec.finish(code, fullCode, queueCost(initial, req))
  function step(tag: string, title: string, text: string, details: Details = {}) {
    rec.step(tag === 'start' ? 1 : line(tag), title, text, {
      ...details,
      vars: { ...vars, ...details.vars },
    })
  }
  function fail(tag: string, title: string, text: string, details: Details = {}) {
    step(tag, title, text, { ...details, status: 'error', tone: 'deleted' })
  }
  const full = () => (linear ? q.rear === q.capacity - 1 : q.size === q.capacity)
  const fullTest = () => (linear ? `${q.rear} == ${q.capacity - 1}` : `${q.size} == ${q.capacity}`)
  function fullReason() {
    if (linear && q.front > 0) {
      return `REAR reached the last slot. The ${q.front} unused ${q.front === 1 ? 'slot' : 'slots'} before FRONT cannot be reused until this queue empties. A circular queue can wrap around.`
    }
    return `All ${q.capacity} slots are occupied. Remove an item before adding another.`
  }
  function advance(end: 'front' | 'rear') {
    const old = q[end]
    const index = ring ? (old + 1) % q.capacity : old + 1
    q[end] = index
    counts.pointers++
    const wraps = ring && old === q.capacity - 1
    const label = end.toUpperCase()
    const description = wraps
      ? 'Modulo takes the remainder after division. Moving past the last slot brings us back to slot 0.'
      : ring
        ? 'Modulo keeps the new index inside the ring.'
        : end === 'front'
          ? 'Leave the old slot unused. The remaining values stay where they are.'
          : 'Move one slot to the right. The oldest item stays at the front.'
    step(
      end === 'rear' ? 'rear' : 'advance',
      `${wraps ? 'Wrap' : 'Advance'} ${label} to ${index}`,
      description,
      {
        slot: index,
        tone: 'pointer',
        calc: ring
          ? `${end} = (${old} + 1) % ${q.capacity} = ${index}`
          : `${end} = ${old} + 1 = ${index}`,
      },
    )
  }

  // Move a single hole through the sorted array. The pending item stays out
  // of the array until its position is known, so no frame duplicates an ID.
  function place(item: Item, start: number, n: number) {
    let i = start
    const pending = (): Details => ({
      floating: item,
      at: i,
      slot: i,
      vars: { i, n, value: item.value, priority: item.priority!, order: item.order! },
    })
    for (const delta of [-1, 1]) {
      if (delta > 0) {
        counts.comparisons++
        if (i !== start) break
      }
      while (true) {
        counts.comparisons++
        const j = i + delta
        if (j < 0 || j >= n) break
        const other = q.slots[j]!
        counts.traversals++
        step(
          delta < 0 ? 'left' : 'right',
          `Check slot ${j}`,
          `Compare ${item.value} with ${other.value}. Here, ${direction} priority numbers come first.`,
          {
            ...pending(),
            tone: 'examined',
            focus: [other.id],
          },
        )
        const [a, b] = delta < 0 ? [item, other] : [other, item]
        const tie = a.priority === b.priority
        const first = tie
          ? a.order! < b.order!
          : q.highFirst
            ? a.priority! > b.priority!
            : a.priority! < b.priority!
        counts.comparisons += 2
        const winner = first ? a : b
        const relation = tie
          ? `${a.order} < ${b.order}`
          : `${a.priority} ${q.highFirst ? '>' : '<'} ${b.priority}`
        step(
          tie ? 'fifo' : 'rank',
          tie ? 'Break the tie by arrival' : 'Compare priorities',
          tie
            ? `Both have priority ${a.priority}. Arrival #${winner.order} came first, so it stays ahead.`
            : `${winner.value} goes first because its priority number is ${direction}. Priority can outweigh arrival time.`,
          {
            ...pending(),
            tone: 'examined',
            focus: [other.id],
            calc: `${relation} → ${first}`,
          },
        )
        if (!first) break
        q.slots[i] = other
        q.slots[j] = null
        i = j
        counts.shifts++
        step(
          delta < 0 ? 'rightShift' : 'leftShift',
          `Shift ${other.value} ${delta < 0 ? 'right' : 'left'}`,
          `The gap is now at index ${i}. The arrival number stays with its value.`,
          { ...pending(), tone: 'selected', focus: [other.id] },
        )
      }
    }
    q.slots[i] = item
    step(
      'place',
      `Place ${item.value} at index ${i}`,
      `The queue is sorted again. Arrival #${item.order} keeps its original place among equal priorities.`,
      { tone: 'inserted', focus: [item.id], slot: i, vars: pending().vars },
    )
  }

  function enqueue(value: Value, priority: number) {
    vars.value = value
    if (ranked) vars.priority = priority
    counts.comparisons++
    if (full()) {
      fail('full', 'Queue overflow', fullReason(), { slot: q.rear, calc: `${fullTest()} → true` })
      return
    }
    step(
      'full',
      'Check for space',
      linear
        ? 'There is room to move REAR one place to the right.'
        : 'The count is below capacity. At least one slot is free.',
      { calc: `${fullTest()} → false` },
    )
    const item: Item = { id: ++q.seq, value }
    if (ranked) {
      item.priority = priority
      item.order = q.seq
      step(
        'item',
        `Record arrival #${q.seq}`,
        'Keep the arrival number with the value. It decides which item wins a tie.',
        {
          floating: item,
          at: q.size,
          vars: { order: item.order },
        },
      )
      place(item, q.size, q.size + 1)
      q.rear = q.size
      counts.pointers++
      step('rear', 'Update REAR', `The last occupied slot is now index ${q.rear}.`, {
        tone: 'pointer',
        slot: q.rear,
      })
    } else {
      advance('rear')
      q.slots[q.rear] = item
      step('write', `Write ${value} at index ${q.rear}`, 'The new arrival joins the back of the line.', {
        slot: q.rear,
        tone: 'inserted',
        focus: [item.id],
      })
    }
    q.size++
    step(
      'grow',
      `Enqueued ${value}`,
      q.size === q.capacity
        ? 'The queue is now full. Every slot is in use.'
        : ranked
          ? 'The highest priority is at the front, ready to leave next.'
          : 'The oldest value is still first in line. Only the count changes here.',
      { focus: [item.id], tone: 'inserted', calc: `size = ${q.size - 1} + 1 = ${q.size}` },
    )
  }

  switch (req.op) {
    case 'create': {
      const values = req.values ?? []
      const capacity = req.capacity ?? q.capacity
      vars.count = values.length
      step(
        'start',
        'Create a queue',
        `Make a queue with ${capacity} slots. Insert each value in arrival order.`,
      )
      counts.comparisons += 2
      if (!Number.isInteger(capacity) || capacity <= 0 || values.length > capacity) {
        fail(
          'count',
          'Invalid queue capacity',
          'Choose a positive whole number of slots with enough room for every starting value.',
        )
        break
      }
      step('count', 'Check the starting values', `${values.length} values fit into ${capacity} slots.`)
      q.capacity = capacity
      q.slots = Array(capacity).fill(null)
      q.size = q.front = q.seq = 0
      q.rear = -1
      counts.allocations++
      counts.pointers += 2
      step(
        'reset',
        'Start with empty slots',
        'FRONT starts at 0. REAR starts at −1 so the first write goes to index 0.',
      )
      values.forEach((value, i) => {
        counts.comparisons++
        const priority = req.priorities?.[i] ?? 0
        vars.i = i
        vars.value = value
        if (ranked) vars.priority = priority
        step('read', `Read value ${value}`, `Process input ${i + 1} of ${values.length}.`)
        enqueue(value, priority)
      })
      counts.comparisons++
      break
    }
    case 'enqueue':
      vars.value = req.value!
      if (ranked) vars.priority = req.priority ?? 0
      step(
        'start',
        `Enqueue ${req.value}`,
        ranked
          ? `Find a slot for priority ${vars.priority}. Here, ${direction} numbers have higher priority.`
          : 'Add a value at REAR. The item at FRONT will leave first.',
      )
      enqueue(req.value!, req.priority ?? 0)
      break
    case 'changePriority': {
      const index = req.index!
      const priority = req.priority ?? 0
      vars.index = index
      vars.priority = priority
      step(
        'start',
        `Change priority at index ${index}`,
        'Keep the original arrival number so ties remain fair.',
      )
      counts.comparisons += index < 0 ? 1 : 2
      if (!Number.isInteger(index) || index < 0 || index >= q.size) {
        fail(
          'bounds',
          'Invalid item index',
          q.size
            ? `Choose an occupied index from 0 to ${q.size - 1}.`
            : 'The queue is empty. Enqueue an item first.',
        )
        break
      }
      const item = q.slots[index]!
      step(
        'copy',
        `Select ${item.value}`,
        `Save its record with priority ${item.priority} and arrival #${item.order}.`,
        { focus: [item.id], slot: index, tone: 'selected' },
      )
      q.slots[index] = null
      step(
        'hole',
        'Open a gap',
        'Hold the selected item outside the array while we find its new position.',
        { floating: item, at: index, slot: index },
      )
      item.priority = priority
      step(
        'update',
        `Set priority to ${priority}`,
        'Only the priority changes. The item keeps its original arrival number.',
        { floating: item, at: index, slot: index, vars: { order: item.order! } },
      )
      place(item, index, q.size)
      break
    }
    case 'peek':
    case 'peekRear':
    case 'dequeue': {
      const remove = req.op === 'dequeue'
      const end = req.op === 'peekRear' ? 'rear' : 'front'
      const index = q[end]
      step(
        'start',
        remove ? 'Dequeue the front' : `Peek at the ${end}`,
        remove
          ? ranked
            ? 'The front holds the highest priority. The earliest arrival wins a tie.'
            : 'First in, first out. Remove the oldest item.'
          : 'Read one value without changing the queue.',
      )
      counts.comparisons++
      if (q.size === 0) {
        fail(
          'empty',
          'Queue underflow',
          `The queue is empty. Enqueue a value before trying to ${remove ? 'remove' : 'read'} one.`,
          { calc: 'size == 0 → true' },
        )
        break
      }
      const item = q.slots[index]!
      step('empty', 'Check the count', 'The queue contains an item, so the index is safe to read.', {
        slot: index,
        tone: 'examined',
        calc: `${q.size} == 0 → false`,
      })
      vars.value = item.value
      if (!remove) {
        step(
          'result',
          `${end === 'front' ? 'Front' : 'Rear'} is ${item.value}`,
          `Index ${index} holds ${item.value}. All values stay in place.`,
          { slot: index, focus: [item.id], tone: 'selected', output: [item.value] },
        )
        break
      }
      step(
        'save',
        `Save ${item.value}`,
        'Copy the value before clearing the slot so it can be returned.',
        { slot: index, focus: [item.id], tone: 'selected' },
      )
      q.slots[index] = null
      step(
        'remove',
        `Empty slot ${index}`,
        'The array stays allocated. The old value is no longer in the queue.',
        { slot: index, tone: 'deleted', floating: item, at: index },
      )
      if (ranked) {
        for (let i = 1; i < q.size; i++) {
          counts.comparisons++
          const next = q.slots[i]!
          q.slots[i - 1] = next
          q.slots[i] = null
          counts.shifts++
          counts.traversals++
          step(
            'shift',
            `Shift ${next.value} left`,
            `Close the gap at index ${i - 1}. The next highest priority belongs at the front.`,
            { vars: { i }, slot: i - 1, focus: [next.id], tone: 'selected' },
          )
        }
        counts.comparisons++
        q.rear--
        counts.pointers++
        step(
          'back',
          'Move REAR back',
          q.rear < 0
            ? 'The last item has left. REAR returns to −1.'
            : `The final occupied index is now ${q.rear}.`,
          { tone: 'pointer', slot: q.rear < 0 ? undefined : q.rear },
        )
      } else if (ring) advance('front')
      q.size--
      step(
        'shrink',
        'Decrease the count',
        q.size === 1
          ? 'One item remains in the queue.'
          : q.size
            ? `${q.size} items remain in the queue.`
            : 'No items remain in the queue.',
        { calc: `size = ${q.size + 1} − 1 = ${q.size}` },
      )
      if (linear) {
        counts.comparisons++
        if (q.size) advance('front')
        else {
          q.front = 0
          counts.pointers++
          step('restart', 'Reset FRONT', 'The queue is empty, so the next line can start at slot 0.', {
            tone: 'pointer',
            slot: 0,
          })
          q.rear = -1
          counts.pointers++
          step(
            'rewind',
            'Reset REAR',
            'REAR is one step before slot 0. Every slot is available again.',
            { tone: 'pointer' },
          )
        }
      }
      step(
        'result',
        `Return ${item.value}`,
        linear && q.size
          ? 'The slots on the left stay unused until the queue empties. A circular queue could reuse them.'
          : ring
            ? 'A later enqueue can reuse the vacated slot when REAR reaches it.'
            : 'The saved value goes back to the caller.',
        { output: [item.value] },
      )
      break
    }
    case 'display': {
      const output: Value[] = []
      step('start', 'Display the queue', 'Start at FRONT and read each value in removal order.', {
        output,
      })
      for (let i = 0; i < q.size; i++) {
        counts.comparisons++
        const index = ring ? (q.front + i) % q.capacity : q.front + i
        const item = q.slots[index]!
        vars.i = i
        vars.index = index
        step(
          'index',
          `Visit index ${index}`,
          ring
            ? 'Modulo wraps the index when we pass the end of the array.'
            : 'Count occupied slots from FRONT.',
          {
            slot: index,
            tone: 'examined',
            focus: [item.id],
            output,
            calc: ring
              ? `(${q.front} + ${i}) % ${q.capacity} = ${index}`
              : `${q.front} + ${i} = ${index}`,
          },
        )
        counts.traversals++
        output.push(item.value)
        step(
          'print',
          `Print ${item.value}`,
          'Append this value to the output. Keep the queue unchanged.',
          { slot: index, tone: 'selected', focus: [item.id], output },
        )
      }
      counts.comparisons++
      delete vars.i
      delete vars.index
      step(
        'done',
        'Display complete',
        q.size
          ? 'Stop after exactly one visit per item.'
          : 'The queue is empty, so there is nothing to print.',
        { output },
      )
      break
    }
    case 'isEmpty':
    case 'isFull':
    case 'size': {
      const count = req.op === 'size'
      const empty = req.op === 'isEmpty'
      step(
        'start',
        count ? 'Read the count' : empty ? 'Is the queue empty?' : 'Is the queue full?',
        count
          ? 'The stored size tracks how many items are in the queue.'
          : empty
            ? 'An empty queue has a count of zero.'
            : linear
              ? 'Check whether REAR reached the final slot.'
              : 'Compare the number of items with capacity.',
      )
      if (!count) counts.comparisons++
      const result = count ? q.size : empty ? q.size === 0 : full()
      const calc = count ? `size = ${q.size}` : `${empty ? q.size + ' == 0' : fullTest()} → ${result}`
      step(
        'result',
        `Return ${result}`,
        count
          ? 'Only occupied slots count toward size.'
          : empty
            ? result
              ? 'There is no item to remove.'
              : 'There is at least one item to read.'
            : result
              ? fullReason()
              : 'The queue can accept another item.',
        { calc, output: [String(result)], vars: { result } },
      )
      break
    }
    case 'clear':
      step(
        'start',
        'Clear the queue',
        'Reset both indexes and forget the stored values. Keep the array for later use.',
      )
      q.front = 0
      counts.pointers++
      step('zero', 'Reset FRONT', 'The next line will start at index 0.', { tone: 'pointer', slot: 0 })
      q.rear = -1
      counts.pointers++
      step('minus', 'Reset REAR', 'The next enqueue advances from −1 to 0.', { tone: 'pointer' })
      q.size = 0
      q.slots.fill(null)
      step('emptySize', 'Set size to zero', 'All slots are now unused. No element shifts are needed.')
      if (ranked) {
        q.seq = 0
        step('zeroOrder', 'Restart arrival order', 'The next item will be arrival #1.', {
          vars: { arrival: q.seq },
        })
      }
      break
    default:
      throw new Error(`Unsupported queue operation: ${req.op}`)
  }
  return done()
}
