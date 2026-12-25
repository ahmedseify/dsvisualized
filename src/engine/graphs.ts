import {
  Recorder,
  addr,
  type State,
  type Request,
  type Details,
  type Edge,
  type Cost,
  type Value,
} from './model'
import { vertices, rows } from './graphData'
import { graphCode } from './graphCode'

function cost(op: Request['op']): Cost {
  const linear = 'O(V + E)',
    one = 'O(1)'
  let worst = linear,
    space = one,
    why = 'Scan the vertex heads and their linked entries. V counts vertices and E counts edges.'
  if (op === 'matrix') {
    worst = 'O(V² + E)'
    space = 'O(V)'
    why = 'Build one row at a time and print all V² cells, including zeros.'
  }
  if (op === 'addEdge') {
    worst = one
    why = 'Each list maintains its tail. Both endpoints are already known.'
  }
  if (op === 'addVertex') {
    worst = 'O(V)'
    why = 'Check that the vertex label is unused before appending it.'
  }
  if (op === 'neighbors' || op === 'removeEdge') {
    worst = op === 'neighbors' ? 'O(deg(u))' : 'O(deg(u) + deg(v))'
    why =
      'Follow the relevant adjacency lists. An undirected deletion also removes the reverse entry.'
  }
  if (['bfs', 'dfs', 'reachable'].includes(op)) {
    space = 'O(V)'
    why =
      'Mark vertices before revisiting a cycle. Each reachable list is scanned once. The visited set and frontier need at most V entries.'
  }
  if (op === 'create')
    why = 'Release the old lists and append the new entries. V and E include the old and new graph.'
  return {
    best: ['removeEdge', 'reachable', 'dfs', 'bfs'].includes(op) ? one : worst,
    average: worst,
    worst,
    space,
    why,
  }
}

export function graphs(initial: State, q: Request) {
  const r = new Recorder(initial),
    s = r.state,
    edges = s.edges!,
    { op } = q
  const directed = s.kind !== 'graph',
    weighted = s.kind === 'weighted'
  const { code, fullCode, lines } = graphCode(initial, q)
  const finish = () => r.finish(code, fullCode, cost(op))
  const ids = new Map(s.slots.map((n) => [String(n!.value), n!.id]))
  const u = String(q.value ?? ''),
    v = q.to ?? ''
  const visited: number[] = []
  const id = (x: string) => ids.get(x)!
  const edgeName = (a: string, b: string) => a + (directed ? ' → ' : ' — ') + b
  function show(mark: string, title: string, text: string, labels: string[] = [], d: Details = {}) {
    const { vars, ...rest } = d
    r.step(mark ? lines[mark] : 1, title, text, {
      focus: labels.map(id),
      visited,
      tone: 'examined',
      vars: { ...(labels.length ? { u: labels[0] } : {}), ...vars },
      ...rest,
    })
  }
  function fail(text: string) {
    show('', 'Check the graph', text, [], { status: 'error', tone: 'deleted' })
    return finish()
  }
  const starts: Partial<Record<Request['op'], string>> = {
    create: 'Read the vertices, then append each edge to the appropriate neighbor list.',
    matrix: 'Read from the row vertex to the column vertex. Zero means no edge.',
    display: 'Read each head, follow the neighbor links and stop at nullptr.',
    degree: directed
      ? 'Count incoming and outgoing arrows separately. A loop counts in both totals.'
      : 'Count incident edge ends. A loop contributes two.',
    size: 'Count each original edge once, even when two lists store it.',
    neighbors: 'Follow the selected vertex’s list to read its direct neighbors.',
    addVertex: 'Check the label and create an empty neighbor list.',
    removeVertex: 'Remove every incident edge before releasing the vertex.',
    addEdge: directed
      ? 'Append the destination to the origin’s list.'
      : 'Add the connection to both endpoint lists. A loop needs one record.',
    removeEdge: 'Find and unlink the first matching edge. Parallel edges retain their order.',
    clear: 'Release neighbor records and then remove the list heads.',
    bfs: 'Visit the starting vertex, then process its neighbors in queue order.',
    dfs: 'Follow each unseen neighbor recursively before returning to the previous vertex.',
    reachable: 'Search in breadth-first order. Stop when the destination leaves the queue.',
  }
  show(
    '',
    directed ? (weighted ? 'Weighted directed graph' : 'Directed graph') : 'Undirected graph',
    starts[op]!,
    [],
    { tone: 'selected' },
  )
  if ((op !== 'addVertex' && u && !ids.has(u)) || (v && !ids.has(v)))
    return fail(
      'Add both endpoints before using them. Vertex ' + (!ids.has(u) ? u : v) + ' is missing.',
    )
  function vertex(label: string) {
    const item = { value: label, id: ++s.seq }
    ids.set(label, item.id)
    s.slots.push(item)
    s.size++
    r.counts.pointers++
  }
  function add(e: Edge) {
    const arc = { ...e, id: ++s.seq }
    const mirror = !directed && e.from !== e.to
    if (mirror) s.seq++
    edges.push(arc)
    r.counts.allocations += mirror ? 2 : 1
    r.counts.pointers += mirror ? 2 : 1
    show(
      'add',
      'Link ' + edgeName(e.from, e.to),
      mirror
        ? 'Store both directions. The graph gains one edge.'
        : 'Append a neighbor record at ' + addr(arc.id) + '.',
      [e.from, e.to],
      {
        activeEdges: [arc.id],
        tone: 'inserted',
        vars: { v: e.to, ...(weighted ? { weight: e.weight } : {}) },
      },
    )
  }
  const freed = (e: (typeof edges)[number]) =>
    !directed && e.to !== e.from ? [addr(e.id), addr(e.id + 1)] : [addr(e.id)]
  const lists = rows(s)
  const entry = (a: { to: string; weight: number }) => a.to + (weighted ? '(' + a.weight + ')' : '')
  if (op === 'create') {
    const labels = (q.values ?? []).map(String)
    if (
      labels.length > 16 ||
      labels.some((l) => !/^[A-Z0-9]$/.test(l)) ||
      new Set(labels).size !== labels.length
    )
      return fail('Use up to 16 distinct vertex labels.')
    if (
      (q.edges?.length ?? 0) > 64 ||
      q.edges?.some(
        (e) =>
          !labels.includes(e.from) ||
          !labels.includes(e.to) ||
          !Number.isInteger(e.weight) ||
          e.weight < 1 ||
          e.weight > 999,
      )
    )
      return fail('Check endpoint labels, weights and edge count.')
    const released = edges.flatMap(freed)
    s.slots = []
    s.size = 0
    edges.length = 0
    ids.clear()
    show('reset', 'Reset the lists', 'Release the old graph before reading the new input.', [], {
      released,
    })
    labels.forEach(vertex)
    show(
      'vertices',
      'Create ' + s.size + ' vertices',
      'Every head starts with an empty adjacency list.',
      labels,
      { tone: 'inserted' },
    )
    q.edges?.forEach(add)
  } else if (op === 'addVertex') {
    if (ids.has(u) || s.size >= 16 || !/^[A-Z0-9]$/.test(u))
      return fail('Choose an unused letter or digit. The limit is 16 vertices.')
    vertex(u)
    show('add', 'Add ' + u, 'With no incident edges this vertex is isolated.', [u], {
      tone: 'inserted',
    })
  } else if (op === 'addEdge') {
    if (weighted && (!Number.isInteger(q.weight) || q.weight! < 1 || q.weight! > 999))
      return fail('Use a positive integer weight from 1 to 999.')
    if (edges.length >= 64) return fail('The visualization supports 64 edges.')
    add({ from: u, to: v, weight: q.weight ?? 1 })
  } else if (op === 'removeEdge' || op === 'removeVertex' || op === 'clear') {
    const all = op === 'clear',
      single = op === 'removeEdge'
    const matches = edges.filter(
      (e) =>
        all ||
        (single
          ? (e.from === u && e.to === v) || (!directed && e.to === u && e.from === v)
          : e.from === u || e.to === u),
    )
    if (single && !matches.length)
      return fail('No edge connects these endpoints in the requested direction.')
    for (const e of single ? matches.slice(0, 1) : matches) {
      r.counts.traversals++
      show(
        all ? 'free' : 'scan',
        'Unlink ' + edgeName(e.from, e.to),
        'Keep the rest of the list reachable while removing this edge.',
        [e.from, e.to],
        { tone: 'deleted', activeEdges: [e.id] },
      )
      edges.splice(edges.indexOf(e), 1)
      r.counts.pointers += freed(e).length
      show(
        'free',
        'Release edge storage',
        'The remaining neighbor links stay in order.',
        [e.from, e.to],
        { released: freed(e), tone: 'deleted' },
      )
    }
    if (!single) {
      s.slots = s.slots.filter((n) => !all && n!.value !== u)
      s.size = s.slots.length
      show(
        'done',
        all ? 'Graph deleted' : 'Remove ' + u,
        all ? 'No heads or edges remain.' : 'The other vertices keep their labels.',
      )
    }
  } else if (op === 'degree' || op === 'size') {
    let incoming = 0,
      out = 0,
      count = 0
    for (const e of edges) {
      r.counts.traversals++
      if (op === 'degree' && e.from !== u && e.to !== u) continue
      if (e.from === u) out++
      if (e.to === u) incoming++
      count++
      show(
        'scan',
        'Count ' + edgeName(e.from, e.to),
        op === 'size'
          ? 'One edge contributes one to graph size.'
          : e.from === e.to
            ? 'Both endpoints belong to the same vertex.'
            : 'Update the degree at ' + u + '.',
        [e.from, e.to],
        {
          activeEdges: [e.id],
          vars:
            op === 'size'
              ? { count }
              : directed
                ? { u, in: incoming, out }
                : { u, degree: incoming + out },
        },
      )
    }
    const degree = incoming + out
    const role =
      degree === 0
        ? 'Isolated vertex'
        : directed && !incoming
          ? 'Source'
          : directed && !out
            ? 'Sink'
            : degree === 1
              ? 'Pendant vertex'
              : 'Vertex ' + u
    if (op === 'size')
      show(
        'done',
        count + ' edges',
        'Graph size counts edges, including loops and parallel edges.',
        [],
        { output: [count] },
      )
    else
      show(
        'done',
        role + ' · degree ' + degree,
        directed
          ? `In-degree ${incoming} + out-degree ${out} = ${degree}.`
          : 'Count all incident edge ends.',
        [u],
        { output: directed ? [incoming, out, degree] : [degree], tone: 'inserted' },
      )
  } else if (op === 'matrix' || op === 'display' || op === 'neighbors') {
    const output: Value[] = []
    for (const [label, list] of lists) {
      if (op === 'neighbors' && label !== u) continue
      if (op !== 'neighbors')
        show(
          'row',
          'Read row ' + label,
          list.length ? 'Start at the first neighbor.' : 'The head is nullptr.',
          [label],
          { vars: { head: addr(list[0]?.id) } },
        )
      if (op === 'display') output.push(label + ':')
      const cells = new Map<string, number>()
      for (const [i, a] of list.entries()) {
        r.counts.traversals++
        if (op !== 'matrix') output.push(entry(a))
        else
          cells.set(
            a.to,
            weighted ? Math.min(cells.get(a.to) ?? Infinity, a.weight) : (cells.get(a.to) ?? 0) + 1,
          )
        show(
          'scan',
          'Read ' + edgeName(label, a.to),
          op === 'matrix'
            ? 'Update the destination column.'
            : 'Print the neighbor and advance to the next record.',
          [label, a.to],
          {
            activeEdges: [a.id],
            vars: {
              ptr: addr(a.id),
              next: addr(list[i + 1]?.id),
              ...(op === 'matrix' ? { cell: cells.get(a.to)! } : {}),
            },
            calc:
              op === 'matrix'
                ? `M[${label}][${a.to}] = ${cells.get(a.to)}`
                : label +
                  ' → ' +
                  list
                    .slice(0, i + 1)
                    .map(entry)
                    .join(' → '),
          },
        )
      }
      if (op === 'matrix') output.push(...vertices(s).map((v) => cells.get(v) ?? 0))
    }
    show(
      '',
      op === 'matrix'
        ? 'Matrix complete'
        : op === 'display'
          ? 'Lists printed'
          : 'Neighbors of ' + u,
      op === 'matrix'
        ? 'Read the cells one row at a time.'
        : output.length
          ? 'Each list ends at nullptr.'
          : 'There are no entries to print.',
      u ? [u] : [],
      { output },
    )
  } else {
    const path = op === 'reachable',
      dfs = op === 'dfs'
    const queue = [u],
      seen = new Set([u]),
      result: string[] = []
    const parents = new Map<string, { vertex: string; edge: number }>()
    function visit(a: string) {
      r.counts.traversals++
      visited.push(id(a))
      result.push(a)
      show(
        'visit',
        'Visit ' + a,
        dfs ? 'Mark this vertex before recursing.' : 'Take the first vertex from the queue.',
        [a],
        { pending: queue.map(id), output: path ? undefined : result, tone: 'inserted' },
      )
      if (path && a === v) return
      for (const e of lists.get(a)!) {
        r.counts.comparisons++
        const known = seen.has(e.to)
        if (!known) {
          seen.add(e.to)
          parents.set(e.to, { vertex: a, edge: e.id })
          if (!dfs) queue.push(e.to)
        }
        show(
          'scan',
          known ? 'Skip ' + e.to : (dfs ? 'Descend to ' : 'Enqueue ') + e.to,
          known
            ? 'Already discovered. This prevents cycles from repeating.'
            : 'Record ' + a + ' as the predecessor.',
          [a, e.to],
          {
            activeEdges: [e.id],
            pending: queue.map(id),
            calc: dfs ? result.join(' → ') : 'Queue  ' + (queue.join(' → ') || 'empty'),
          },
        )
        if (dfs && !known) visit(e.to)
      }
    }
    while (queue.length) {
      const a = queue.shift()!
      visit(a)
      if (path && a === v) break
    }
    if (path) {
      const route = [v],
        activeEdges: number[] = []
      while (parents.has(route[0])) {
        const p = parents.get(route[0])!
        route.unshift(p.vertex)
        activeEdges.push(p.edge)
      }
      const ok = seen.has(v)
      show(
        ok ? 'visit' : 'done',
        ok ? 'Reachable' : 'Unreachable',
        ok
          ? route.join(' → ') + ' · ' + activeEdges.length + ' edges.'
          : 'No path leads to the destination.',
        ok ? route : [v],
        { tone: ok ? 'inserted' : 'deleted', activeEdges, output: [String(ok)] },
      )
    } else
      show(
        '',
        'Traversal complete',
        'Every vertex reachable from ' + u + ' was visited once.',
        [],
        { output: result },
      )
  }
  return finish()
}
