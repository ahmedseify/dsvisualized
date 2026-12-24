import type { Op, Request, State, Value } from './model'

function example(state: State, req: Request) {
  const rows = ['int main() {', '  LinkedList list;']
  function create(name: string, values: Value[]) {
    if (values.length) rows.push(`  const int ${name}[] = {${values.join(', ')}};`)
    rows.push(`  list.create(${values.length ? name : 'nullptr'}, ${values.length});`)
  }
  if (state.size)
    create(
      'initial',
      state.slots.map((item) => item!.value),
    )
  const check = (call: string, message: string) => {
    rows.push(`  if (!list.${call})`, `    std::cerr << "${message}\\n";`)
  }
  switch (req.op) {
    case 'insert':
      check(`insert(${req.index}, ${req.value})`, 'Index out of range')
      break
    case 'delete':
      check(`erase(${req.index})`, 'Index out of range')
      break
    case 'deleteValue':
      check(`eraseValue(${req.value})`, 'Value not found')
      break
    case 'search':
      rows.push(`  std::cout << list.find(${req.value}) << '\\n';`)
      break
    case 'create':
      create('values', req.values ?? [])
      break
    case 'traverse':
      rows.push("  list.traverse([](int v) { std::cout << v << ' '; });", "  std::cout << '\\n';")
      break
    case 'reverse':
      rows.push('  list.reverse();')
      break
    case 'clear':
      rows.push('  list.clear();')
      break
  }
  if (req.op !== 'search' && req.op !== 'traverse') rows.push('  list.display();')
  return [...rows, '  return 0;', '}'].join('\n')
}

// The markers stay in the authoring templates only. They bind each event to
// the line that performs it even when a variant adds or removes statements.
export function listCode(state: State, req: Request, ring: boolean, doubly: boolean) {
  const { op } = req
  const first = ring ? 'tail' : 'nullptr'
  const limit = ring ? 'i < size' : 'current != nullptr'
  const predecessor = (mode: 'insert' | 'erase') => {
    const end =
      mode === 'insert'
        ? '\n@fromTail    else if (index == size) current = tail;'
        : doubly
          ? '\n@beforeTail    else if (index == size - 1) current = tail->prev;'
          : ''
    return `    Node* current;
@first    if (index == 0) current = ${first};${end}
    else {
@start        current = head;
        // Stop one node before the requested index.
        for (int i = 0; i < index - 1; ++i)
@advance            current = current->next;
    }`
  }

  const methods = {
    insert: `@insert  bool insert(int index, int value) {
@validate    if (index < 0 || index > size) return false;
@allocate    Node* newNode = new Node{};
@store    newNode->data = value;

${predecessor('insert')}
@branch    if (current) {
        // Keep the successor reachable.
@linkNext        newNode->next = current->next;
@linkCurrent        current->next = newNode;
    } else {
@linkFirst        newNode->next = ${ring ? 'newNode' : 'head'};
    }${
      doubly
        ? `
@linkPrev    newNode->prev = ${ring ? 'current ? current : newNode' : 'current'};
    if (newNode->next)
@linkBack        newNode->next->prev = newNode;`
        : ''
    }

@setHead    if (index == 0) head = newNode;
@setTail    if (index == size) tail = newNode;
@grow    ++size;
@inserted    return true;
  }`,
    delete: `@erase  bool erase(int index) {
@validErase    if (index < 0 || index >= size) return false;
${predecessor('erase')}
@victim    Node* temp = ${ring ? 'current->next' : 'current ? current->next : head'};
@callUnlink    unlink(current, temp);
@erased    return true;
  }`,
    deleteValue: `@eraseValue  bool eraseValue(int value) {
@initPrior    Node* current = ${first};
@initTemp    Node* temp = head;
    for (int i = 0; ${ring ? 'i < size' : 'temp != nullptr'}; ++i) {
@compareTemp        if (temp->data == value) {
@unlinkMatch            unlink(current, temp);
@erasedMatch            return true;
        }
@followPrior        current = temp;
@followTemp        temp = temp->next;
    }
@noMatch    return false;
  }`,
    search: `@search  int find(int value) const {
@initWalk    Node* current = head;
    for (int i = 0; ${limit}; ++i) {
@compare        if (current->data == value)
@found            return i;
@walk        current = current->next;
    }
@miss    return -1;
  }`,
    traverse: `@traverse  void traverse(void (*visit)(int)) const {
@initWalk    Node* current = head;
@visitLoop    for (int i = 0; ${limit}; ++i) {
@visit        visit(current->data);
@walk        current = current->next;
    }
  }`,
    display: `@display  void display() const {
@initWalk    Node* current = head;
    for (int i = 0; ${limit}; ++i) {
@visit        std::cout << current->data << ' ';
@walk        current = current->next;
    }
@endPrint    std::cout << '\\n';
  }`,
    reverse: `@reverse  void reverse() {
@initPrevious    Node* previous = ${first};
@initReverse    Node* current = head;
    for (int i = 0; ${limit}; ++i) {
        // Save the original link before overwriting it.
@saveNext        Node* temp = current->next;
@reverseNext        current->next = previous;${doubly ? '\n@reversePrev        current->prev = temp;' : ''}
@savePrevious        previous = current;
@advanceReverse        current = temp;
    }
@reverseTail    tail = head;
@reverseHead    head = previous;
  }`,
    clear: `@clear  void clear() {
@clearLoop    while (size > 0) {
@clearTemp        Node* temp = head;
@clearCall        unlink(${first}, temp);
    }
  }`,
    create: `@create  void create(const int values[], int count) {
@clearOld    clear();
@build    for (int i = 0; i < count; ++i)
@append        insert(size, values[i]);
  }`,
    unlink: `private:
  // The caller has located the node and its predecessor.
@unlink  void unlink(Node* current, Node* temp) {
    if (current && size > 1)
@bypass        current->next = temp->next;${
      doubly
        ? `
    if (temp->next && size > 1)
@bypassBack        temp->next->prev = current;`
        : ''
    }
    if (temp == head)
@dropHead        head = size == 1 ? nullptr : temp->next;
    if (temp == tail)
@dropTail        tail = size == 1 ? nullptr : current;
@release    delete temp;
@shrink    --size;
  }`,
  }
  type Section = keyof typeof methods
  const sections: Partial<Record<Op, Section[]>> = {
    delete: ['delete', 'unlink'],
    deleteValue: ['deleteValue', 'unlink'],
    clear: ['clear', 'unlink'],
    create: ['create', 'insert', 'clear', 'unlink'],
  }
  if (!(op in methods)) throw new Error(`Unsupported list operation: ${op}`)

  const selected = sections[op] ?? [op as Section]
  const lines: Record<string, number> = {}
  const stripMarkers = (raw: string, record = false) =>
    raw
      .split('\n')
      .map((line, i) =>
        line.replace(/^@(\w+)/, (_, key: string) => {
          if (record) lines[key] = i + 1
          return ''
        }),
      )
      .join('\n')
  const code = stripMarkers(selected.map((name) => methods[name]).join('\n\n'), true)
  const otherMethods = (Object.keys(methods) as Section[])
    .filter((name) => !selected.includes(name))
    .map((name) => stripMarkers(methods[name]))
    .join('\n\n')
  // Keep the selected operation contiguous and the unsafe unlink helper private.
  const body = selected.includes('unlink') ? `${otherMethods}\n\n${code}` : `${code}\n\n${otherMethods}`
  const fullCode = `#include <iostream>

class LinkedList {
  struct Node {
    int data{};
    Node* next = nullptr;${doubly ? '\n    Node* prev = nullptr;' : ''}
  };
  Node* head = nullptr;
  Node* tail = nullptr;
  int size = 0;

public:
  LinkedList() = default;
  // Each list owns its nodes. Prevent accidental shallow copies.
  LinkedList(const LinkedList&) = delete;
  LinkedList& operator=(const LinkedList&) = delete;
  ~LinkedList() { clear(); }

${body}
};

${example(state, req)}`
  return { lines, code, fullCode }
}
