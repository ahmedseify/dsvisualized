import { createServer } from 'vite'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

// Use the same data, code generators and operation renderer as the lesson.
// Compile one translation unit to avoid starting a compiler for every snippet.
const server = await createServer({
  configFile: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  appType: 'custom',
})
const dir = mkdtempSync(join(tmpdir(), 'ds-cpp-'))
try {
  const { example, run, seed } = await server.ssrLoadModule('/src/engine/run.ts')
  const { actions, lessons, parseRequest, fieldsFor } =
    await server.ssrLoadModule('/src/lessons.ts')
  const programs = []
  const kinds = [...new Set(lessons.map((l) => l.kind))]
  for (const kind of kinds) {
    for (const type of ['binary', 'bst'].includes(kind)
      ? ['int', 'char']
      : ['dynamic', 'array'].includes(kind)
        ? ['int', 'double', 'char', 'string', 'float']
        : ['int']) {
      const initial = example(kind, type)
      for (const action of actions(kind)) {
        const request = parseRequest(initial, action, fieldsFor(initial, action))
        const trace = run(initial, request)
        const last = trace.steps.at(-1)
        assert.equal(last.status, 'success', kind + ' ' + action)
        const display = run(last.state, { op: 'display' }).steps.at(-1).output
        let expected = last.output ?? display
        if (request.op === 'dequeue') expected = [...last.output, ...display]
        programs.push({
          name: [kind, type, action].join(' '),
          code: trace.fullCode,
          expected: expected.join(' '),
        })
      }
    }
  }
  const sample = example('graph')
  const graph = run(
    sample,
    parseRequest(sample, 'create', { ...fieldsFor(sample, 'create'), values: 'A,B,C,AA,AB,BA,BC' }),
  ).steps.at(-1).state
  const cases = [
    ['parallel edges and loop', graph, { op: 'matrix' }],
    ['degree with loop', graph, { op: 'degree', value: 'A' }],
    ['remove first reverse edge', graph, { op: 'removeEdge', value: 'B', to: 'A' }],
    ['remove incident links', graph, { op: 'removeVertex', value: 'A' }],
    ['unreachable vertex', seed('digraph', ['A', 'B']), { op: 'reachable', value: 'A', to: 'B' }],
    ['sparse level order', seed('binary', []), { op: 'create', values: [0, 'null', 2, 3] }],
    ['empty height', seed('binary', []), { op: 'height' }],
    ['missing key', seed('bst', [9, 1]), { op: 'search', value: 10 }],
    ['single child', seed('bst', [5, 3]), { op: 'deleteValue', value: 5 }],
    ['last leaf', seed('bst', [5]), { op: 'deleteValue', value: 5 }],
    ['successor with child', seed('bst', [5, 3, 8, 6, 7]), { op: 'deleteValue', value: 5 }],
    ['escaped keys', seed('binary', ["'", '\\'], 16, 'char'), { op: 'preorder' }],
  ]
  for (const [name, state, request] of cases) {
    const trace = run(state, request)
    const last = trace.steps.at(-1)
    assert.equal(last.status, 'success', name)
    const expected = last.output ?? run(last.state, { op: 'display' }).steps.at(-1).output
    programs.push({ name, code: trace.fullCode, expected: expected.join(' ') })
  }
  const wrap = (code, i) => {
    const body = code.replace(/^#include.*$/gm, '').replace('int main()', 'int demo()')
    const end = body.includes('int demo() try')
      ? body.lastIndexOf('} catch')
      : body.lastIndexOf('}')
    return (
      'namespace trial' +
      i +
      ' {\n' +
      body.slice(0, end) +
      '\nreturn 0;\n' +
      body.slice(end) +
      '\n}\n'
    )
  }
  const source =
    '#include <list>\n#include <sstream>\n' +
    '#include <iostream>\n#include <stdexcept>\n#include <string>\n#include <algorithm>\n#include <optional>\n#include <queue>\n#include <initializer_list>\n' +
    programs.map(({ code }, i) => wrap(code, i)).join('\n') +
    '\nint main(){\n' +
    programs
      .map((_, i) => 'if(trial' + i + '::demo())return 1; std::cout<<"\\n-----\\n";')
      .join('\n') +
    '\n}\n'
  const src = join(dir, 'examples.cpp')
  const exe = join(dir, process.platform === 'win32' ? 'examples.exe' : 'examples')
  writeFileSync(src, source, 'utf8')
  execFileSync(process.env.CXX || 'g++', ['-std=c++17', '-pedantic-errors', src, '-o', exe], {
    timeout: 120000,
  })
  const results = execFileSync(exe, [], { encoding: 'utf8', timeout: 20000 })
    .replaceAll('\r', '')
    .split('\n-----\n')
  programs.forEach((test, i) =>
    assert.equal(results[i].trim().replace(/\s+/g, ' '), test.expected, test.name),
  )
  console.log(
    'Verified ' + programs.length + ' generated C++17 programs against the executed traces.',
  )
} finally {
  await server.close()
  rmSync(dir, { recursive: true, force: true })
}
