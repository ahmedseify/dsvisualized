import type { Item, Request, State } from './model'

// Line tags are removed before display. Each trace can step into helper calls
// without hard-coding line numbers or keeping duplicate C++ snippets.
function methods(state: State): Record<string, string> {
  const ring = state.kind === 'circularQueue'
  const ranked = state.kind === 'priority'
  const next = (index: string) => (ring ? `(${index} + 1) % capacity` : `${index} + 1`)
  const full = state.kind === 'queue' ? 'rear == capacity - 1' : 'size == capacity'
  const field = ranked ? '.value' : ''
  const guard = '  if (size == 0) @empty\n    throw std::underflow_error("Empty queue");'
  const peek = (end: 'front' | 'rear') => `int ${end === 'front' ? 'peek' : 'peekRear'}() const {
${guard}
  return data[${end}]${field}; @result
}`
  return {
    create: `void create(const int values[],${ranked ? '\n            const int priorities[],' : ''}
            int count) {
  if (count < 0 || count > capacity) @count
    throw std::length_error("Invalid size");
  clear(); @reset
  for (int i = 0; i < count; ++i)
    enqueue(values[i]${ranked ? ', priorities[i]' : ''}); @read
}`,
    enqueue: `void enqueue(int value${ranked ? ', int priority' : ''}) {
  if (${full}) @full
    throw std::overflow_error("Queue full");
${
  ranked
    ? `  Item item{value, priority, ++arrival}; @item
  place(item, size, size + 1); @put
  rear = size; @rear`
    : `  rear = ${next('rear')}; @rear
  data[rear] = value; @write`
}
  ++size; @grow
}`,
    dequeue: `int dequeue() {
${guard}
  int value = data[front]${field}; @save
  data[front] = {}; @remove
${
  ranked
    ? `  // Close the gap at the front.
  for (int i = 1; i < size; ++i) {
    data[i - 1] = data[i]; @shift
    data[i] = {};
  }
  --rear; @back
`
    : ring
      ? `  front = ${next('front')}; @advance
`
      : ''
}  --size; @shrink${
      state.kind === 'queue'
        ? `
  // Reuse the array once everyone has left.
  if (size == 0) {
    front = 0; @restart
    rear = -1; @rewind
  } else {
    front = front + 1; @advance
  }`
        : ''
    }
  return value; @result
}`,
    peek: peek('front'),
    peekRear: peek('rear'),
    isEmpty: `bool isEmpty() const {
  return size == 0; @result
}`,
    isFull: `bool isFull() const {
  return ${full}; @result
}`,
    size: `int getSize() const {
  return size; @result
}`,
    display: `void display() const {
  // Stop after size visits, even on a ring.
  for (int i = 0; i < size; ++i) { @loop
    int index = ${ring ? '(front + i) % capacity' : 'front + i'}; @index
    std::cout << data[index]${field} << ' '; @print
  }
  std::cout << '\\n'; @done
}`,
    clear: `void clear() {
  // Ignore old values. The next writes replace them.
  front = 0; @zero
  rear = -1; @minus
  size = 0; @emptySize${ranked ? '\n  arrival = 0; @zeroOrder' : ''}
}`,
    ...(ranked
      ? {
          changePriority: `void changePriority(int index, int priority) {
  if (index < 0 || index >= size) @bounds
    throw std::out_of_range("Invalid index");
  Item item = data[index]; @copy
  data[index] = {}; @hole
  item.priority = priority; @update
  place(item, index, size); @replace
}`,
          place: `// Move the gap to insert item in order.
void place(Item item, int start, int n) {
  int i = start;
  while (i > 0 && before(item, data[i - 1])) { @left
    data[i] = data[i - 1]; @rightShift
    data[--i] = {};
  }
  if (i == start) {
    while (i + 1 < n && before(data[i + 1], item)) { @right
      data[i] = data[i + 1]; @leftShift
      data[++i] = {};
    }
  }
  data[i] = item; @place
}`,
          before: `bool before(Item a, Item b) const {
  // Earlier arrivals win a tie.
  if (a.priority == b.priority) @tie
    return a.order < b.order; @fifo
  return a.priority ${state.highFirst ? '>' : '<'} b.priority; @rank
}`,
        }
      : {}),
  }
}

// The complete program restores occupied physical slots, including holes and
// arrival numbers, so a copied operation has the same inputs as its animation.
function example(state: State, req: Request, name: string) {
  const lines = [`  ${name} q;`]
  const ranked = state.kind === 'priority'
  if (req.op === 'create') {
    const values = req.values ?? []
    const priorities = values.map((_, i) => req.priorities?.[i] ?? 0)
    if (values.length) {
      lines.push(`  int values[] = {${values.join(', ')}};`)
      if (ranked) lines.push(`  int priorities[] = {${priorities.join(', ')}};`)
    }
    lines.push(
      `  q.create(${values.length ? 'values' : 'nullptr'}, ${ranked ? (values.length ? 'priorities, ' : 'nullptr, ') : ''}${values.length});`,
    )
  } else {
    const literal = (item: Item) =>
      ranked ? `{${item.value}, ${item.priority}, ${item.order}}` : item.value
    lines.push('  // Restore this example at its actual array indexes.')
    state.slots.forEach((item, i) => {
      if (item) lines.push(`  q.data[${i}] = ${literal(item)};`)
    })
    lines.push(`  q.front = ${state.front};`, `  q.rear = ${state.rear};`, `  q.size = ${state.size};`)
    if (ranked) lines.push(`  q.arrival = ${state.seq};`)
    const args =
      req.op === 'changePriority'
        ? [req.index, req.priority ?? 0]
        : req.op === 'enqueue'
          ? ranked
            ? [req.value, req.priority ?? 0]
            : [req.value]
          : []
    const call = `q.${req.op === 'size' ? 'getSize' : req.op}(${args.join(', ')})`
    const prints = ['size', 'isEmpty', 'isFull', 'dequeue', 'peek', 'peekRear'].includes(req.op)
    lines.push(prints ? `  std::cout << std::boolalpha << ${call} << '\\n';` : `  ${call};`)
  }
  if (['create', 'clear', 'enqueue', 'changePriority', 'dequeue'].includes(req.op))
    lines.push('  q.display();')
  return `int main() try {
${lines.join('\n')}
} catch (const std::exception& error) {
  std::cerr << error.what() << '\\n';
  return 1;
}`
}

export function queueSource(state: State, req: Request) {
  const ranked = state.kind === 'priority'
  const name = ranked
    ? 'PriorityQueue'
    : state.kind === 'circularQueue'
      ? 'CircularQueue'
      : 'LinearQueue'
  const capacity =
    req.op === 'create' && req.capacity && req.capacity > 0 && Number.isInteger(req.capacity)
      ? req.capacity
      : state.capacity
  const snippets = methods(state)
  const selected: string[] = [req.op]
  if (req.op === 'create') selected.push('clear', 'enqueue')
  if (ranked && ['create', 'enqueue', 'changePriority'].includes(req.op))
    selected.push('place', 'before')
  const join = (keys: string[]) =>
    keys
      .map((k) => snippets[k])
      .join('\n\n')
      .replace(/^(?=.)/gm, '  ')
  const tags = new Map<string, number>()
  const code = join(selected)
    .split('\n')
    .map((text, index) => {
      const [line, tag] = text.split(' @')
      if (tag) tags.set(tag, index + 1)
      return line
    })
    .join('\n')
  const rest = join(Object.keys(snippets).filter((key) => !selected.includes(key))).replace(/ @\w+/g, '')
  const fullCode = `#include <iostream>
#include <stdexcept>

struct ${name} {
  static constexpr int capacity = ${capacity};
${
  ranked
    ? `  struct Item { int value, priority, order; };
  int arrival = 0;
  Item data[capacity]{};`
    : '  int data[capacity]{};'
}
  int front = 0, rear = -1, size = 0;

${code}

${rest}
};

${example(state, req, name)}`
  function line(tag: string) {
    const index = tags.get(tag)
    if (!index) throw new Error(`Missing ${req.op} line for ${tag}`)
    return index
  }
  return { code, fullCode, line }
}
