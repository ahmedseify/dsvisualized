import { cppInput, cppLiteral, cppMain } from './arrayStackLesson'
import type { Op, Request, State } from './model'

export function arrayCode(s: State, req: Request) {
  const dynamic = s.kind === 'dynamic'
  const cap =
    req.op === 'create' && req.capacity && req.capacity > 0 && Number.isInteger(req.capacity)
      ? req.capacity
      : s.capacity
  const type = s.type === 'string' ? 'std::string' : s.type
  const instance = dynamic ? `Array<${type}>` : `Array<${type}, ${cap}>`
  const classNote = `  // ${instance} uses ${type} for T.`
  const method = (code: string) => classNote + '\n' + code
  const search = `// A function template. Here T is ${type}.
template<class T>
int linearSearch(const T* data, int size, const T& value) { /*@start*/
  for (int i = 0; i < size; ++i) { /*@visit*/
    if (data[i] == value) /*@compare*/
      return i;  // First match /*@found*/
  }
  return -1;     // No match /*@missing*/
}`
  const dynamicFields = `  int capacity;
  T* data;
public:
  explicit Array(int cap) : capacity(cap) {
    if (cap <= 0) throw std::invalid_argument("capacity");
    data = new T[cap];
  }
  ~Array() { delete[] data; }
  Array(const Array&) = delete;
  Array& operator=(const Array&) = delete;`
  const fixedFields = `  static_assert(N > 0, "capacity must be positive");
  static constexpr int capacity = N;
  T data[N]{};
public:`
  const resize = method(`  // Change the capacity, preserving the occupied prefix.
  void resize(int newCapacity) { /*@resize*/
    if (newCapacity < size || newCapacity <= 0) /*@checkCapacity*/
      throw std::invalid_argument("capacity");
    if (newCapacity == capacity) return; /*@same*/
    T* buffer = new T[newCapacity]; /*@allocate*/
    try {
      for (int i = 0; i < size; ++i)
        buffer[i] = data[i]; /*@copy*/
    } catch (...) {
      delete[] buffer;
      throw;
    }
    delete[] data; /*@release*/
    data = buffer; /*@replace*/
    capacity = newCapacity; /*@resized*/
  }`)
  const methods = {
    create: method(`  void create(const T* values, int count${dynamic ? ', int cap' : ''}) { /*@start*/
    if (count < 0 || count > ${dynamic ? 'cap || cap <= 0' : 'capacity'}) /*@check*/
      throw std::invalid_argument("count or capacity");${
        dynamic
          ? `
    T* fresh = new T[cap]; /*@allocate*/
    delete[] data; /*@release*/
    data = fresh; /*@replace*/
    capacity = cap; /*@resized*/`
          : ''
      }
    size = 0; /*@reset*/
    for (int i = 0; i < count; ++i) {
      data[size] = values[i]; /*@write*/
      ++size; /*@advance*/
    }
  }`),
    access: method(`  const T& access(int index) const { /*@start*/
    if (index < 0 || index >= size) /*@check*/
      throw std::out_of_range("index");
    return data[index]; /*@read*/
  }`),
    update: method(`  void update(int index, const T& value) { /*@start*/
    if (index < 0 || index >= size) /*@check*/
      throw std::out_of_range("index");
    data[index] = value; /*@write*/
  }`),
    insert: method(`  void insert(int index, T value) { /*@start*/
    if (index < 0 || index > size) /*@check*/
      throw std::out_of_range("index");
    if (size == capacity) /*@full*/
      ${dynamic ? 'resize(capacity * 2); /*@grow*/' : 'throw std::overflow_error("array full");'}
    // Work backwards so no unread value is lost.
    for (int i = size; i > index; --i)
      data[i] = data[i - 1]; /*@shift*/
    data[index] = value; /*@write*/
    ++size; /*@done*/
  }`),
    ...(dynamic ? { resize } : {}),
    delete: method(`  void erase(int index) { /*@start*/
    if (index < 0 || index >= size) /*@check*/
      throw std::out_of_range("index");
    // Move the suffix one place to the left.
    for (int i = index; i + 1 < size; ++i)
      data[i] = data[i + 1]; /*@shift*/
    --size; /*@done*/
  }`),
    traverse: method(`  void traverse(void (*visit)(const T&)) const { /*@start*/
    for (int i = 0; i < size; ++i) /*@loop*/
      visit(data[i]); /*@visit*/
  }`),
    display: method(`  void display() const { /*@start*/
    for (int i = 0; i < size; ++i) /*@loop*/
      std::cout << data[i] << ' '; /*@visit*/
    std::cout << '\\n'; /*@end*/
  }`),
    search: method(`  int search(const T& value) const {
    return linearSearch(data, size, value);
  }`),
    clear: method(`  void clear() { /*@start*/
    size = 0; // Keep all reserved slots. /*@reset*/
  }`),
  }
  const source = `#include <iostream>
#include <stdexcept>
#include <string>

${search}

// Only indexes in [0, size) are logically occupied.
template<class T${dynamic ? '' : ', int N'}>
class Array {
  int size = 0;
${dynamic ? dynamicFields : fixedFields}

${Object.values(methods).join('\n\n')}
};`
  const methodsByOp: Partial<Record<Op, string>> = methods
  const snippet =
    req.op === 'search'
      ? search
      : req.op === 'insert' && dynamic
        ? methods.insert + '\n\n' + resize
        : methodsByOp[req.op]
  if (!snippet) throw new Error('Unsupported array operation: ' + req.op)
  const argument = cppLiteral(s.type, req.value ?? 0)
  const index = Number(req.index ?? 0)
  const print = (expression: string) => `std::cout << ${expression} << '\\n';`
  const load = (values: (number | string)[]) => cppInput(s.type, values, 'a', dynamic ? ', ' + cap : '')
  const calls: Partial<Record<Op, string>> = {
    create: load(req.values ?? []),
    access: print(`a.access(${index})`),
    update: `a.update(${index}, ${argument});`,
    insert: `a.insert(${index}, ${argument});`,
    delete: `a.erase(${index});`,
    resize: `a.resize(${Number(req.capacity ?? 0)});`,
    search: print(`a.search(${argument})`),
    display: 'a.display();',
    traverse: `a.traverse([](const ${type}& value) { std::cout << value << ' '; });`,
    clear: 'a.clear();',
  }
  const seed = req.op === 'create' ? '' : load(s.slots.flatMap((cell) => (cell ? [cell.value] : [])))
  const showResult = ['access', 'search', 'display', 'traverse'].includes(req.op) ? '' : 'a.display();'
  const main = cppMain(
    `${instance} a${dynamic ? '(' + cap + ')' : ''};`,
    seed,
    calls[req.op]!,
    showResult,
  )
  return { snippet, source, main }
}
