import { cppInput, cppLiteral, cppMain } from './arrayStackLesson'
import type { Op, Request, State } from './model'

export function stackCode(s: State, req: Request) {
  const linked = s.kind === 'linkedStack'
  const cap =
    req.op === 'create' && req.capacity && req.capacity > 0 && Number.isInteger(req.capacity)
      ? req.capacity
      : s.capacity
  const fields = linked
    ? `class Stack {
  struct Node {
    int data;
    Node* next;
  };
  Node* top = nullptr;
  int size = 0;
public:
  Stack() = default;
  ~Stack() { clear(); }
  // Two stacks must never own the same nodes.
  Stack(const Stack&) = delete;
  Stack& operator=(const Stack&) = delete;`
    : `template<int capacity>
class Stack {
  static_assert(capacity > 0, "capacity must be positive");
  int data[capacity]{};
  int top = -1; // The first push uses index 0.
public:`
  const guard = `    if (isEmpty()) /*@empty*/
      throw std::underflow_error("empty stack");`

  const methods = {
    create: `  void create(const int* values, int count) { /*@create*/
    if (count < 0${linked ? '' : ' || count > capacity'}) /*@count*/
      throw std::invalid_argument("count");
    clear(); /*@clearCall*/
    for (int i = 0; i < count; ++i) /*@loop*/
      push(values[i]); /*@pushCall*/
  }`,
    clear: linked
      ? `  void clear() { /*@clear*/
    while (top != nullptr) { /*@clearLoop*/
      Node* temp = top; /*@save*/
      top = top->next; /*@advance*/
      delete temp; /*@delete*/
      --size; /*@shrink*/
    }
  }`
      : `  void clear() { /*@clear*/
    top = -1;  // Keep the reserved array. /*@reset*/
  }`,
    push: linked
      ? `  void push(int value) { /*@push*/
    Node* newNode = new Node{value, nullptr}; /*@allocate*/
    // Preserve the old chain before moving top.
    newNode->next = top; /*@link*/
    top = newNode; /*@newTop*/
    ++size; /*@grow*/
  }`
      : `  void push(int value) { /*@push*/
    if (isFull()) /*@full*/
      throw std::overflow_error("stack full");
    ++top; /*@newTop*/
    data[top] = value; /*@write*/
  }`,
    pop: linked
      ? `  int pop() { /*@pop*/
${guard}
    Node* temp = top; /*@save*/
    int value = temp->data; /*@read*/
    top = top->next; /*@advance*/
    delete temp; /*@delete*/
    --size; /*@shrink*/
    return value; /*@return*/
  }`
      : `  int pop() { /*@pop*/
${guard}
    int value = data[top]; /*@read*/
    --top; /*@advance*/
    return value; /*@return*/
  }`,
    peek: `  int peek() const { /*@peek*/
${guard}
    return ${linked ? 'top->data' : 'data[top]'}; /*@read*/
  }`,
    isEmpty: `  bool isEmpty() const { /*@isEmpty*/
    return top == ${linked ? 'nullptr' : '-1'}; /*@test*/
  }`,
    ...(!linked
      ? {
          isFull: `  bool isFull() const { /*@isFull*/
    return top == capacity - 1; /*@test*/
  }`,
        }
      : {}),
    size: `  int getSize() const { /*@size*/
    return ${linked ? 'size' : 'top + 1'}; /*@test*/
  }`,
    display: `  void display() const { /*@display*/
${
  linked
    ? `    const Node* current = top; /*@begin*/
    while (current != nullptr) { /*@loop*/
      std::cout << current->data << ' '; /*@visit*/
      current = current->next; /*@advance*/
    }`
    : `    for (int i = top; i >= 0; --i)
      std::cout << data[i] << ' '; /*@visit*/`
}
    std::cout << '\\n'; /*@end*/
  }`,
  }
  const source = `#include <iostream>
#include <stdexcept>

${fields}

${Object.values(methods).join('\n\n')}
};`
  const methodsByOp: Partial<Record<Op, string>> = methods
  const snippet =
    req.op === 'create'
      ? [methods.create, methods.clear, methods.push].join('\n\n')
      : methodsByOp[req.op]
  if (!snippet) throw new Error('Unsupported stack operation: ' + req.op)
  const expression = `s.${req.op === 'size' ? 'getSize' : req.op}()`
  const input =
    req.op === 'create' ? (req.values ?? []) : s.slots.flatMap((item) => (item ? [item.value] : []))
  const before =
    linked && req.op === 'create' && s.size
      ? cppInput(
          'int',
          s.slots.flatMap((item) => (item ? [item.value] : [])),
          's',
        ).replaceAll('input', 'initial') + '\n    '
      : ''
  const seed = before + cppInput('int', input, 's')
  const call =
    req.op === 'create'
      ? ''
      : req.op === 'push'
        ? `s.push(${cppLiteral('int', req.value ?? 0)});`
        : ['display', 'clear'].includes(req.op)
          ? expression + ';'
          : `std::cout << std::boolalpha << ${expression} << '\\n';`
  const showResult = ['create', 'clear', 'push'].includes(req.op) ? 's.display();' : ''
  const main = cppMain(linked ? 'Stack s;' : `Stack<${cap}> s;`, seed, call, showResult)
  return { snippet, source, main }
}
