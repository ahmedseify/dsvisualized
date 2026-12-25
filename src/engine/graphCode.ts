import type { State, Request, Edge } from './model'
import { vertices } from './graphData'

const append = `void append(char u, char v, int w) {
  Node* node = new Node{v, w, nullptr}; // @add
  if (tail[u]) tail[u]->next = node;
  else adj[u] = node;
  tail[u] = node;
}
void addEdge(char u, char v, int w) {
  append(u, v, w);
  if (!directed && u != v)
    append(v, u, w);
}`
const print = `void display() {
  for (char u : vertices) { // @row
    cout << u << ':';
    for (Node* ptr = adj[u]; ptr; ptr = ptr->next) { // @scan
      cout << ' ' << ptr->to;
      if (weighted) cout << '(' << ptr->w << ')';
    }
    cout << '\\n';
  }
}`
const clearGraph = `void clearGraph() {
  for (char u : vertices) {
    while (adj[u]) {
      Node* temp = adj[u];
      adj[u] = temp->next;
      delete temp; // @free
    }
    tail[u] = nullptr;
  }
  vertices.clear(); // @done
}`
const operations: Partial<Record<Request['op'], string>> = {
  addVertex: `void addVertex(char u) {
  if (vertices.find(u) == string::npos)
    vertices.push_back(u); // @add
}`,
  removeVertex: `void removeVertex(char u) {
  if (vertices.find(u) == string::npos) return;
  for (char v : vertices) {
    Node** link = &adj[v];
    tail[v] = nullptr;
    while (*link) {
      Node* p = *link;
      if (v == u || p->to == u) { // @scan
        *link = p->next;
        delete p; // @free
      } else {
        tail[v] = p;
        link = &p->next;
      }
    }
  }
  vertices.erase(vertices.find(u), 1); // @done
}`,
  removeEdge: `void unlinkFirst(char u, char v) {
  Node* prev = nullptr;
  for (Node* p = adj[u]; p; p = p->next) {
    if (p->to == v) { // @scan
      if (prev) prev->next = p->next;
      else adj[u] = p->next;
      if (tail[u] == p) tail[u] = prev;
      delete p; // @free
      return;
    }
    prev = p;
  }
}
void removeEdge(char u, char v) {
  unlinkFirst(u, v);
  if (!directed && u != v) unlinkFirst(v, u);
}`,
  size: `int edgeCount() {
  int count = 0;
  for (char u : vertices)
    for (Node* ptr = adj[u]; ptr; ptr = ptr->next) // @scan
      if (directed || u <= ptr->to) ++count;
  return count; // @done
}`,
  degree: `void degree(char u) {
  int in = 0, out = 0;
  for (char v : vertices)
    for (Node* ptr = adj[v]; ptr; ptr = ptr->next) { // @scan
      if (v == u) ++out;
      if (ptr->to == u && (directed || v == u)) ++in;
    }
  if (directed) cout << in << ' ' << out << ' ';
  cout << in + out; // @done
}`,
  neighbors: `void neighbors(char u) {
  for (Node* ptr = adj[u]; ptr; ptr = ptr->next) { // @scan
    cout << ptr->to;
    if (weighted) cout << '(' << ptr->w << ')';
    cout << ' ';
  }
}`,
  matrix: `void matrix() {
  for (char u : vertices) { // @row
    int row[128] = {};
    for (Node* ptr = adj[u]; ptr; ptr = ptr->next) { // @scan
      int& cell = row[ptr->to];
      if (!weighted) ++cell;
      else if (!cell || ptr->w < cell) cell = ptr->w;
    }
    for (char v : vertices) cout << row[v] << ' ';
    cout << '\\n';
  }
}`,
  dfs: `bool seen[128] = {};
void dfs(char u) {
  seen[u] = true; // @visit
  cout << u << ' ';
  for (Node* ptr = adj[u]; ptr; ptr = ptr->next) // @scan
    if (!seen[ptr->to]) dfs(ptr->to);
}`,
}
const quoted = (v: unknown) => "'" + v + "'"
const insert = (e: Edge) => `addEdge('${e.from}', '${e.to}', ${e.weight});`
export function graphCode(s: State, q: Request) {
  const { op } = q
  const helpers: string[] = []
  let source = operations[op] ?? ''
  let call = `${op}(${[q.value, q.to]
    .filter((x) => x !== undefined)
    .map(quoted)
    .join(', ')});`
  if (op === 'create') {
    source =
      append +
      `\nvoid create(string labels, istream& input) {
  clearGraph(); // @reset
  vertices = labels; // @vertices
  char u, v;
  int w;
  while (input >> u >> v >> w)
    addEdge(u, v, w);
}`
    call = `istringstream input("${q.edges?.map((e) => e.from + ' ' + e.to + ' ' + e.weight).join(' ') ?? ''}");
  create("${q.values?.join('') ?? ''}", input);`
  } else if (op === 'addEdge') {
    source = append
    call = insert({ from: String(q.value), to: q.to!, weight: q.weight ?? 1 })
  } else if (op === 'display') source = print
  else if (op === 'clear') {
    source = clearGraph
    call = 'clearGraph();'
  } else if (op === 'size') call = 'cout << edgeCount();'
  else if (op === 'reachable' || op === 'bfs') {
    const path = op === 'reachable'
    source = `${path ? 'bool reachable(char start, char goal)' : 'void bfs(char start)'} {
  bool seen[128] = {};
  queue<char> pending;
  pending.push(start);
  seen[start] = true;
  while (!pending.empty()) {
    char u = pending.front();
    pending.pop(); // @visit
    ${path ? 'if (u == goal) return true;' : "cout << u << ' ';"}
    for (Node* ptr = adj[u]; ptr; ptr = ptr->next) { // @scan
      if (seen[ptr->to]) continue;
      seen[ptr->to] = true;
      pending.push(ptr->to);
    }
  }
  ${path ? 'return false;' : 'return;'} // @done
}`
    if (path) call = 'cout << boolalpha << ' + call
  }
  if (op !== 'clear') helpers.push(clearGraph)
  if (op !== 'addEdge' && op !== 'create') helpers.push(append)
  if (['create', 'removeEdge', 'addEdge', 'removeVertex', 'addVertex', 'clear'].includes(op)) {
    helpers.push(print)
    call += '\n  display();'
  }
  const lines: Record<string, number> = {}
  const code = source
    .split('\n')
    .map((l, i) =>
      l.replace(/ \/\/ @(\w+)$/, (_, key) => {
        lines[key] = i + 1
        return ''
      }),
    )
    .join('\n')
  const fullCode = `#include <iostream>
#include <queue>
#include <sstream>
#include <string>
using namespace std;
struct Node { char to; int w; Node* next; };
constexpr bool directed = ${s.kind !== 'graph'};
constexpr bool weighted = ${s.kind === 'weighted'};
string vertices = "${vertices(s).join('')}";
Node* adj[128] = {};
Node* tail[128] = {};

${helpers.join('\n\n').replace(/ \/\/ @\w+/g, '')}

${code}

int main() {
  ${s.edges!.map(insert).join('\n  ')}
  ${call}
  clearGraph();
}`
  return { code, fullCode, lines }
}
