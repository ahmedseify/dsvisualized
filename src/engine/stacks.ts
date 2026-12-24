import {
  addr,
  type Cost,
  type Item,
  type Op,
  type Request,
  type State,
  type Trace,
  type Value,
  type Vars,
} from './model'
import { stackCode } from './stackCode'
import { lesson } from './arrayStackLesson'

function stackCost(linked: boolean, op: Op): Cost {
  const linear = op === 'create' || op === 'display' || (op === 'clear' && linked)
  const time = linear ? 'O(n)' : 'O(1)'
  const why =
    op === 'create'
      ? linked
        ? 'Release each old node and push each input once. Here n counts old and new elements.'
        : 'Push each input once into reserved storage.'
      : op === 'display'
        ? 'Visit every element exactly once, streaming each value without keeping a second stack.'
        : op === 'clear'
          ? linked
            ? 'Each node must be freed individually.'
            : 'Reset the top index once, keeping the array reserved.'
          : op === 'size'
            ? linked
              ? 'Each push and pop maintains the size counter.'
              : 'The number of elements is always top + 1.'
            : linked
              ? 'The top pointer gives direct access. At most one node is allocated or freed, independent of stack height.'
              : 'Only the top index and at most one array slot are needed, independent of stack height.'
  return { best: time, average: time, worst: time, space: 'O(1)', why }
}

export function stacks(initial: State, req: Request): Trace {
  const linked = initial.kind === 'linkedStack'
  const { op, values = [] } = req
  const { snippet, source, main } = stackCode(initial, req)
  const {
    state: s,
    counts,
    step,
    finish,
    fail,
  } = lesson(initial, snippet, source, main, stackCost(linked, op))
  const released: string[] = []
  const topItem = () => s.slots[s.size - 1]!
  const atTop = () => (s.size ? { slot: s.size - 1, focus: [topItem().id] } : {})

  function push(value: Value, i?: number) {
    const vars: Vars = i === undefined ? { value } : { value, i }
    const floating: Item = { value, id: s.seq + 1 }
    const incoming = { vars, floating, at: s.size, tone: 'inserted' as const }
    step(
      'push',
      `Push ${value}`,
      linked
        ? 'A linked stack grows by one node at a time.'
        : 'A push puts the new value above every existing value.',
      incoming,
    )
    if (linked) {
      ++s.seq
      counts.allocations++
      counts.pointers++
      floating.next = null
      vars.newNode = addr(floating.id)
      step(
        'allocate',
        'Allocate the new node',
        `Store ${value} in a fresh heap node at ${vars.newNode}. Its next field starts as nullptr.`,
        incoming,
      )
      const previous = s.top < 0 ? null : s.top
      floating.next = previous
      counts.pointers++
      step(
        'link',
        'Link to the old top',
        previous === null
          ? 'There is no earlier value, so next remains nullptr.'
          : `Set next to ${addr(previous)} before moving top. This keeps the existing chain reachable.`,
        {
          ...incoming,
          ...atTop(),
          edge: { id: floating.id, field: 'next', from: null, to: previous },
          tone: 'pointer',
        },
      )
      s.slots.push(floating)
      s.top = floating.id
      counts.pointers++
      step('newTop', 'Move the top pointer', `top now points to the node containing ${value}.`, {
        vars,
        focus: [s.top],
        tone: 'pointer',
      })
      ++s.size
      step(
        'grow',
        `Pushed ${value}`,
        `The stack now contains ${s.size} element${s.size === 1 ? '' : 's'}.`,
        { ...atTop(), vars, tone: 'inserted' },
      )
    } else {
      counts.comparisons++
      if (s.top === s.capacity - 1) {
        return fail(
          'full',
          'Stack overflow',
          'The top index already points to the last slot. Pop an element or create a larger stack.',
          {
            ...incoming,
            ...atTop(),
            calc: `top = ${s.top} = capacity − 1`,
          },
        )
      }
      step(
        'full',
        'Check capacity',
        'The top index is below the last usable index. There is room for another value.',
        {
          ...incoming,
          tone: 'examined',
          calc: `${s.top} < ${s.capacity - 1}`,
        },
      )
      ++s.top
      ++s.size
      step(
        'newTop',
        'Advance the top index',
        `The new top is index ${s.top}. This is the slot we will fill.`,
        { ...incoming, slot: s.top, calc: `${s.top - 1} + 1 = ${s.top}`, tone: 'pointer' },
      )
      ++s.seq
      s.slots[s.top] = floating
      step('write', `Pushed ${value}`, 'The last value added will be the first one removed.', {
        ...atTop(),
        vars,
        tone: 'inserted',
      })
    }
  }

  function removeNode(read: boolean) {
    const item = topItem()
    const vars: Vars = { temp: addr(item.id) }
    counts.pointers++
    step(
      'save',
      'Save the old top',
      'Keep its address in temp so the node can be freed after top changes.',
      { ...atTop(), vars, released, tone: 'pointer' },
    )
    if (read) {
      vars.value = item.value
      step('read', `Save ${item.value}`, 'Copy the value before freeing the node.', {
        ...atTop(),
        vars,
        tone: 'selected',
      })
    }
    s.top = item.next ?? -1
    s.slots.pop()
    counts.pointers++
    step(
      'advance',
      'Detach the old top',
      s.top < 0
        ? 'The last node had no successor. top becomes nullptr.'
        : `Follow next to ${addr(s.top)}. The old top is now reachable through temp alone.`,
      {
        vars,
        floating: item,
        at: s.slots.length,
        released,
        tone: 'deleted',
        focus: s.top < 0 ? [] : [s.top],
      },
    )
    released.push(addr(item.id))
    delete vars.temp
    step(
      'delete',
      'Release the node',
      `delete returns ${addr(item.id)} to the allocator. Never dereference temp again.`,
      { vars, released, tone: 'deleted' },
    )
    --s.size
    step('shrink', `Size is now ${s.size}`, 'Subtract one from the stored count.', {
      vars,
      released,
      ...atTop(),
      tone: 'pointer',
    })
  }

  function clear() {
    step(
      'clear',
      'Clear the stack',
      linked
        ? 'Follow each next pointer and free its node.'
        : 'The top index determines which slots belong to the stack.',
    )
    if (linked) {
      while (s.top !== -1) {
        counts.comparisons++
        counts.traversals++
        removeNode(false)
      }
      counts.comparisons++
      step('clearLoop', 'The stack is empty', 'top is nullptr. There are no nodes left to release.', {
        released,
      })
    } else {
      if (op === 'create') s.capacity = req.capacity ?? s.capacity
      s.slots = Array(s.capacity).fill(null)
      s.size = 0
      s.top = -1
      step('reset', 'Reset top to −1', 'No array index is occupied. The next push will use index 0.')
    }
  }

  switch (op) {
    case 'create': {
      const capacity = req.capacity ?? s.capacity
      const vars = { count: values.length }
      step('create', 'Build the stack', 'Push values in the supplied order, starting at the bottom.', {
        vars,
      })
      counts.comparisons++
      if (!linked && (!Number.isInteger(capacity) || capacity <= 0 || values.length > capacity)) {
        return fail(
          'count',
          'Invalid stack capacity',
          'Choose a positive whole number of slots that can hold every supplied value.',
          { vars },
        )
      }
      clear()
      values.forEach((value, i) => {
        step('pushCall', `Read input ${i}`, `The next value to push is ${value}.`, {
          vars: { ...vars, i },
        })
        push(value, i)
      })
      step(
        'loop',
        'Stack created',
        s.size
          ? `The last input, ${topItem().value}, is now on top.`
          : 'No values were supplied. The stack is empty.',
        { ...atTop(), vars, tone: 'inserted' },
      )
      break
    }
    case 'clear':
      clear()
      break
    case 'push': {
      const error = push(req.value ?? 0)
      if (error) return error
      break
    }
    case 'peek':
    case 'pop': {
      const popping = op === 'pop'
      step(
        op,
        popping ? 'Pop the top value' : 'Peek at the top',
        popping
          ? 'Remove the most recently pushed element and return its value.'
          : 'Read the top value without removing it.',
      )
      counts.comparisons++
      if (s.top === -1) {
        return fail(
          'empty',
          'Stack underflow',
          'An empty stack has no top value. Push an element first.',
          { calc: linked ? 'top = nullptr' : 'top = −1' },
        )
      }
      const item = topItem()
      step(
        'empty',
        'Check for underflow',
        `The stack has ${s.size} element${s.size === 1 ? '' : 's'}. The top value is available.`,
        { ...atTop(), tone: 'examined' },
      )
      const vars = { value: item.value }
      const output = [item.value]
      if (!popping) {
        step('read', `Top value is ${item.value}`, 'Neither the top nor the size changes.', {
          ...atTop(),
          output,
          tone: 'selected',
        })
        break
      }
      if (linked) removeNode(true)
      else {
        step('read', `Save ${item.value}`, 'Copy the top value before moving the index.', {
          ...atTop(),
          vars,
          tone: 'selected',
        })
        s.slots[s.top--] = null
        --s.size
        step(
          'advance',
          'Lift out the top value',
          s.top < 0
            ? 'The last value is gone. A top index of −1 means empty.'
            : `The new top is index ${s.top}.`,
          { vars, floating: item, at: s.size, tone: 'deleted', calc: `${s.top + 1} − 1 = ${s.top}` },
        )
      }
      step(
        'return',
        `Returned ${item.value}`,
        s.size ? `The next pop would remove ${topItem().value}.` : 'The stack is now empty.',
        { vars, output, released, ...atTop(), tone: 'selected' },
      )
      break
    }
    case 'display': {
      const output: Value[] = []
      step(
        'display',
        'Display from top to bottom',
        'Visit the elements in pop order without removing any of them.',
        { output },
      )
      if (linked) {
        counts.pointers++
        step('begin', 'Start at top', 'Use a temporary pointer to leave top unchanged.', {
          vars: { current: addr(s.top) },
          ...atTop(),
          tone: 'pointer',
        })
      }
      for (let i = s.size - 1; i >= 0; --i) {
        const item = s.slots[i]!
        const vars: Vars = linked ? { current: addr(item.id) } : { i }
        output.push(item.value)
        counts.traversals++
        step('visit', `Display ${item.value}`, 'Append this value to the output.', {
          vars,
          slot: i,
          focus: [item.id],
          output,
          tone: 'examined',
        })
        if (linked) {
          counts.pointers++
          step(
            'advance',
            'Follow the next pointer',
            item.next == null
              ? 'The bottom node points to nullptr.'
              : 'Move one node closer to the bottom.',
            {
              vars: { current: addr(item.next) },
              output,
              focus: item.next == null ? [] : [item.next],
              tone: 'pointer',
            },
          )
        }
      }
      step(
        'end',
        s.size ? 'Reached the bottom' : 'The stack is empty',
        'All available elements have been displayed. The stack is unchanged.',
        { output },
      )
      break
    }
    case 'size':
    case 'isFull':
    case 'isEmpty': {
      const askingSize = op === 'size'
      const result = askingSize ? s.size : op === 'isEmpty' ? s.top === -1 : s.top === s.capacity - 1
      const calc = askingSize
        ? linked
          ? `size = ${s.size}`
          : `${s.top} + 1 = ${s.size}`
        : op === 'isEmpty'
          ? linked
            ? `${addr(s.top)} == nullptr`
            : `${s.top} == −1`
          : `${s.top} == ${s.capacity - 1}`
      step(
        op,
        askingSize ? 'Get the size' : op === 'isEmpty' ? 'Is the stack empty?' : 'Is the stack full?',
        askingSize
          ? linked
            ? 'The stack maintains its own node count.'
            : 'Indexing starts at zero, so add one to the top index.'
          : op === 'isEmpty'
            ? linked
              ? 'An empty linked stack has a null top pointer.'
              : 'An empty stack has top equal to −1.'
            : 'The last possible index is capacity − 1.',
      )
      if (!askingSize) counts.comparisons++
      step('test', `Return ${result}`, 'This query leaves every element in place.', {
        calc,
        vars: { result },
        output: [askingSize ? s.size : String(result)],
        ...atTop(),
        tone: 'selected',
      })
      break
    }
  }
  return finish()
}
