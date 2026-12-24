import { Recorder, type Cost, type DataType, type Details, type State, type Value } from './model'

// Keep execution markers next to the statements they describe. Editing comments
// or inserting C++ lines then has no effect on the algorithm's highlighting.
const marker = /\s*\/\*@([A-Za-z]+)\*\//g

export function lesson(initial: State, snippet: string, source: string, main: string, cost: Cost) {
  const recorder = new Recorder(initial)
  const lines = new Map<string, number>()
  snippet.split('\n').forEach((line, i) => {
    for (const match of line.matchAll(marker)) lines.set(match[1], i + 1)
  })
  function step(mark: string, title: string, text: string, details: Details = {}) {
    const line = lines.get(mark)
    if (!line) throw new Error('Missing C++ line marker: ' + mark)
    recorder.step(line, title, text, details)
  }
  function finish() {
    return recorder.finish(snippet.replace(marker, ''), source.replace(marker, '') + '\n\n' + main, cost)
  }
  function fail(mark: string, title: string, text: string, details: Details = {}) {
    step(mark, title, text, { ...details, tone: 'deleted', status: 'error' })
    return finish()
  }
  return { state: recorder.state, counts: recorder.counts, step, finish, fail }
}

export function cppLiteral(type: DataType, value: Value) {
  if (type === 'char')
    return "'" + JSON.stringify(String(value)).slice(1, -1).replaceAll("'", "\\'") + "'"
  if (type === 'string') return JSON.stringify(String(value))
  if (type === 'float' || type === 'double') {
    const number = String(Number(value))
    const literal = /[.e]/i.test(number) ? number : number + '.0'
    return type === 'float' ? 'static_cast<float>(' + literal + ')' : literal
  }
  return String(Number(value))
}

// An empty initializer list is not a portable zero-length C-style array.
export function cppInput(type: DataType, values: Value[], target: string, extra = '') {
  const name = type === 'string' ? 'std::string' : type
  const data = values.map((x) => cppLiteral(type, x)).join(', ')
  const input = values.length ? 'const ' + name + ' input[] = {' + data + '};\n    ' : ''
  return (
    input +
    target +
    '.create(' +
    (values.length ? 'input' : 'nullptr') +
    ', ' +
    values.length +
    extra +
    ');'
  )
}

export function cppMain(declaration: string, seed: string, call: string, display: string) {
  return `int main() {
  try {
    ${[declaration, seed, call, display].filter(Boolean).join('\n    ')}
  } catch (const std::exception& e) {
    std::cerr << e.what() << '\\n';
    return 1;
  }
}`
}
