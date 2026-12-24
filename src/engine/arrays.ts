import {
  bytes,
  hex,
  type Cost,
  type Details,
  type Request,
  type State,
  type Trace,
  type Value,
  type Vars,
} from './model'
import { arrayCode } from './arrayCode'
import { lesson } from './arrayStackLesson'

function arrayCost(s: State, { op, index }: Request): Cost {
  const dynamic = s.kind === 'dynamic'
  const unit = 'O(1)',
    linear = 'O(n)'
  const cost = (why: string, best = unit, average = best, worst = average, space = unit): Cost => ({
    best,
    average,
    worst,
    space,
    why:
      why +
      (s.type === 'string'
        ? ' This counts element operations. Copying or comparing strings also depends on their lengths.'
        : ''),
  })
  switch (op) {
    case 'create':
      return cost('Write each supplied element once. The resulting array is its own storage.', linear)
    case 'insert':
      if (index === s.size && !dynamic)
        return cost('The next free slot is at size. Appending to a fixed array requires no shifts.')
      if (index === s.size && dynamic)
        return cost(
          'Most appends write one slot. Doubling a full buffer copies n elements, giving constant amortized time.',
          unit,
          unit,
          linear,
          linear,
        )
      if (index === 0)
        return cost(
          'Each existing item shifts one slot to the right.' +
            (dynamic ? ' Growing the buffer may also copy every item.' : ''),
          linear,
          linear,
          linear,
          dynamic ? linear : unit,
        )
      return cost(
        'Appending needs no shifts. Inserting at index i moves n − i elements.' +
          (dynamic
            ? ' A full buffer doubles and temporarily holds a second copy. Appending costs O(1) amortized.'
            : ''),
        unit,
        linear,
        linear,
        dynamic ? linear : unit,
      )
    case 'delete':
      if (index === s.size - 1)
        return cost('There are no following items to shift. Only the logical size changes.')
      if (index === 0)
        return cost('Each of the n − 1 surviving elements shifts one position to the left.', linear)
      return cost(
        'Removing the last element only changes the size. Removing the first shifts all n − 1 survivors.',
        unit,
        linear,
      )
    case 'resize':
      return cost(
        'An unchanged capacity needs no work. Otherwise copy all n elements to a new block with c slots before releasing the old one.',
        unit,
        linear,
        linear,
        'O(c)',
      )
    case 'search':
      return cost(
        'The first item may match immediately. An absent value requires testing every item.',
        unit,
        linear,
      )
    case 'display':
    case 'traverse':
      return cost(
        'Every occupied slot is visited once. Output is streamed, so no second array is needed.',
        linear,
      )
    case 'clear':
      return cost(
        'Setting size to zero leaves all storage reserved. Values outside the logical size are ignored.',
      )
    default:
      return cost('The base address and index identify one slot directly. No traversal is needed.')
  }
}

export function arrays(initial: State, req: Request): Trace {
  const { snippet, source, main } = arrayCode(initial, req)
  const {
    state: s,
    counts,
    step,
    finish,
    fail,
  } = lesson(initial, snippet, source, main, arrayCost(initial, req))
  const { op, values = [] } = req
  const index = req.index ?? 0
  const value = req.value ?? 0
  const n = s.size
  const width = bytes[s.type]
  const dynamic = s.kind === 'dynamic'
  const formula = (i: number) => `${hex(s.base)} + (${i} × ${width}) = ${hex(s.base + i * width)}`
  const indexVars: Vars = op === 'insert' || op === 'update' ? { index, value } : { index }

  // Keep both blocks visible until delete[] retires the old allocation.
  function changeBuffer(newCapacity: number, copy: boolean) {
    const vars: Vars = copy ? { newCapacity } : { cap: newCapacity }
    const nextBase = s.base + Math.ceil((s.capacity * width + 128) / 256) * 256
    const buffer: NonNullable<Details['buffer']> = {
      base: nextBase,
      slots: Array(newCapacity).fill(null),
    }
    const pointer = copy ? 'buffer' : 'fresh'
    const pointers = { ...vars, [pointer]: hex(nextBase), data: hex(s.base) }
    counts.allocations++
    counts.pointers++
    step(
      'allocate',
      'Reserve a new block',
      `Allocate ${newCapacity} adjacent ${s.type} slots at ${hex(nextBase)}. The old block is still valid.`,
      { vars: pointers, buffer, tone: 'pointer' },
    )
    if (copy) {
      for (let i = 0; i < n; ++i) {
        const item = s.slots[i]!
        buffer.slots[i] = { ...item }
        counts.traversals++
        step(
          'copy',
          `Copy index ${i}`,
          `Write ${item.value} to the same index in the new block. Its address changes, but its position does not.`,
          {
            vars: { ...pointers, i },
            focus: [item.id],
            slot: i,
            buffer,
            tone: 'examined',
            calc: `${hex(s.base + i * width)} → ${hex(nextBase + i * width)}`,
          },
        )
      }
    }
    const released = [hex(s.base)]
    s.slots.fill(null)
    step(
      'release',
      'Release the old block',
      'delete[] frees the entire old allocation. Its addresses can no longer be used.',
      {
        vars: { ...pointers, data: 'released' },
        buffer,
        released,
        tone: 'deleted',
      },
    )
    s.base = nextBase
    s.slots = buffer.slots
    counts.pointers++
    const updated = { ...pointers, data: hex(s.base) }
    step(
      'replace',
      'Point to the new block',
      `data now holds ${hex(s.base)}, the address of the new first slot.`,
      { vars: updated, released, tone: 'pointer' },
    )
    s.capacity = newCapacity
    step('resized', 'Update capacity', `The array now has room for ${s.capacity} elements.`, {
      vars: updated,
      released,
      tone: 'inserted',
    })
  }

  if (op === 'create') {
    const capacity = req.capacity ?? s.capacity
    const vars = { count: values.length, cap: capacity }
    step(
      'start',
      'Create an array',
      `Use ${s.type} as the element type. Each simulated slot occupies ${width} byte${width === 1 ? '' : 's'}.`,
      { vars },
    )
    counts.comparisons++
    if (!Number.isInteger(capacity) || capacity < 1 || values.length > capacity) {
      return fail(
        'check',
        'Invalid capacity',
        'Choose a positive whole number of slots, at least as many as the values you supplied.',
        { vars },
      )
    }
    step(
      'check',
      'Check available space',
      `The ${values.length} supplied values fit in ${capacity} slots.`,
      { vars },
    )
    if (dynamic) changeBuffer(capacity, false)
    s.size = 0
    s.capacity = capacity
    s.slots = Array(capacity).fill(null)
    step(
      'reset',
      'Start at index 0',
      'Size counts occupied cells. Capacity includes the unused cells too.',
      { vars },
    )
    values.forEach((input, i) => {
      const item = { id: ++s.seq, value: input }
      s.slots[i] = item
      step(
        'write',
        `Store ${input} at index ${i}`,
        'Contiguous memory puts consecutive elements exactly one slot apart.',
        {
          vars: { i, count: values.length },
          slot: i,
          focus: [item.id],
          tone: 'inserted',
          calc: formula(i),
        },
      )
      ++s.size
      step(
        'advance',
        `Size is now ${s.size}`,
        s.size === values.length
          ? 'All values are in their original order.'
          : 'The next free slot is at index size.',
        {
          vars: { i, count: values.length },
          slot: i,
          focus: [item.id],
          tone: 'inserted',
        },
      )
    })
  } else if (op === 'clear') {
    step('start', 'Clear the array', 'Only the first size cells belong to the array.')
    s.slots.fill(null)
    s.size = 0
    step('reset', 'The array is empty', 'Size is zero. The same space can be used for new values.')
  } else if (op === 'resize') {
    const newCapacity = req.capacity ?? 0
    const vars = { newCapacity }
    step(
      'resize',
      'Change the capacity',
      `Request ${newCapacity} slots while keeping all ${n} values.`,
      { vars },
    )
    counts.comparisons++
    if (!Number.isInteger(newCapacity) || newCapacity < n || newCapacity <= 0) {
      return fail(
        'checkCapacity',
        'Invalid capacity',
        `Choose a whole number of at least ${Math.max(1, n)}. Resizing cannot discard occupied cells.`,
        { vars },
      )
    }
    counts.comparisons++
    if (s.capacity === newCapacity)
      step('same', 'Capacity is unchanged', 'No allocation or copying is needed.', { vars })
    else changeBuffer(newCapacity, true)
  } else if (op === 'traverse' || op === 'display' || op === 'search') {
    const search = op === 'search'
    const output: Value[] = []
    step(
      'start',
      search ? `Search for ${value}` : op === 'display' ? 'Display all values' : 'Traverse the array',
      search
        ? 'Check each occupied slot from left to right until the first match.'
        : 'Visit every occupied slot from index 0 through size − 1.',
      { vars: search ? { value } : {}, output },
    )
    for (let i = 0; i < n; ++i) {
      const item = s.slots[i]!
      counts.traversals++
      const selected = { slot: i, focus: [item.id], calc: formula(i) }
      if (search) {
        const vars = { i, value }
        step('visit', `Examine index ${i}`, `This slot contains ${item.value}.`, {
          ...selected,
          vars,
          tone: 'examined',
        })
        const match =
          s.type === 'float' ? Math.fround(+item.value) === Math.fround(+value) : item.value === value
        counts.comparisons++
        step(
          'compare',
          match ? 'The values match' : 'Keep searching',
          `${item.value} ${match ? '=' : '≠'} ${value}`,
          { ...selected, vars, tone: 'examined' },
        )
        if (match) {
          step(
            'found',
            `Found at index ${i}`,
            'Return this index immediately, even if the value appears again later.',
            { ...selected, vars, output: [i], tone: 'inserted' },
          )
          return finish()
        }
      } else {
        output.push(item.value)
        step(
          'visit',
          `Visit index ${i}`,
          `Add ${item.value} to the output. The array stays unchanged.`,
          { ...selected, vars: { i }, output, tone: 'examined' },
        )
      }
    }
    if (search)
      step(
        'missing',
        'Value not found',
        `All ${n} elements have been checked. Return −1 because no index matched.`,
        { vars: { value }, output: [-1], tone: 'deleted' },
      )
    else
      step(
        op === 'display' ? 'end' : 'loop',
        n ? 'Reached the end' : 'The array is empty',
        'There are no more occupied cells to visit.',
        { output },
      )
  } else {
    const insert = op === 'insert'
    const upper = insert ? n : n - 1
    const label = insert
      ? `Insert ${value} at index ${index}`
      : op === 'update'
        ? `Set index ${index} to ${value}`
        : op === 'delete'
          ? `Delete at index ${index}`
          : `Read index ${index}`
    step(
      'start',
      label,
      insert
        ? 'An insertion may use the first free position or make space before an existing element.'
        : 'Indexes start at zero. First check the requested position against the current size.',
      { vars: indexVars },
    )
    counts.comparisons += index < 0 ? 1 : 2
    if (!Number.isInteger(index) || index < 0 || index > upper) {
      return fail(
        'check',
        'Index out of bounds',
        upper < 0
          ? 'The array is empty. Insert a value before using an index.'
          : `Use a whole number from 0 through ${upper}. No cells have changed.`,
        { vars: indexVars, slot: index >= 0 && index < s.capacity ? index : undefined },
      )
    }
    const item = s.slots[index]
    const target = { vars: indexVars, slot: index, focus: item ? [item.id] : [] }
    step(
      'check',
      'The index is valid',
      `Index ${index} is in the allowed range from 0 through ${upper}.`,
      {
        ...target,
        tone: op === 'delete' ? 'deleted' : 'selected',
        calc: index < s.capacity ? formula(index) : undefined,
      },
    )
    if (insert) {
      counts.comparisons++
      if (n === s.capacity && !dynamic) {
        return fail(
          'full',
          'Array overflow',
          'All slots are occupied. Delete an element or choose a dynamic array that can grow.',
          { ...target, calc: `size = capacity = ${n}` },
        )
      }
      step(
        'full',
        n === s.capacity ? 'The array is full' : 'Space is available',
        n === s.capacity
          ? 'The dynamic array needs a larger block before insertion.'
          : 'One empty slot is enough to make space.',
        { ...target, tone: 'examined' },
      )
      if (n === s.capacity) {
        const newCapacity = Math.max(1, s.capacity * 2)
        step(
          'grow',
          'Double the capacity',
          'Doubling leaves room for future insertions and reduces the number of allocations.',
          { vars: { ...indexVars, newCapacity }, calc: `${s.capacity} × 2 = ${newCapacity}` },
        )
        changeBuffer(newCapacity, true)
      }
    }
    if (insert || op === 'delete') {
      const direction = insert ? -1 : 1
      for (let i = insert ? n : index; insert ? i > index : i + 1 < n; i += direction) {
        const from = i + direction
        const moved = s.slots[from]!
        s.slots[i] = moved
        // The source is now the gap. Its stale bits are ignored until overwritten.
        s.slots[from] = null
        counts.shifts++
        counts.traversals++
        step(
          'shift',
          `Shift ${moved.value} ${insert ? 'right' : 'left'}`,
          `Copy index ${from} to index ${i}. The source cell is now available.`,
          {
            vars: { ...indexVars, i },
            slot: i,
            focus: [moved.id],
            tone: 'examined',
            calc: `data[${i}] = data[${from}]`,
          },
        )
      }
    }
    if (op === 'delete') {
      s.slots[--s.size] = null
      step(
        'done',
        `Removed ${item!.value}`,
        `The array now has ${s.size} occupied slots. Capacity stays at ${s.capacity}.`,
        { vars: indexVars, slot: s.size, tone: 'deleted' },
      )
    } else if (op === 'access') {
      step(
        'read',
        `Read ${item!.value}`,
        `Multiply the index by ${width} byte${width === 1 ? '' : 's'} and add the base address to reach this cell directly.`,
        { ...target, calc: formula(index), output: [item!.value], tone: 'selected' },
      )
    } else {
      const written = (s.slots[index] = { id: insert ? ++s.seq : item!.id, value })
      const details = {
        vars: indexVars,
        focus: [written.id],
        slot: index,
        tone: 'inserted' as const,
        calc: formula(index),
      }
      step(
        'write',
        `Store ${value} at index ${index}`,
        insert
          ? 'Write the new value into the free position.'
          : `Replace ${item!.value} without changing the size or shifting any cells.`,
        details,
      )
      if (insert) {
        s.size++
        step(
          'done',
          `Size is now ${s.size}`,
          'The inserted element is in place. The other values retain their relative order.',
          details,
        )
      }
    }
  }
  return finish()
}
