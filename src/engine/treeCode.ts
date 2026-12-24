import type { State, Request, Value } from './model'

const clear = `void clear(Node*& p) {
  if (!p) return;
  clear(p->left); // @left
  clear(p->right); // @right
  delete p; // @remove
  p = nullptr; // @free
}`
const orderedInsert = `bool insert(Node*& p, Key key) {
  if (!p) {
    p = new Node{key}; // @add
    return true;
  }
  if (key == p->data) return false; // @equal
  if (key < p->data)
    return insert(p->left, key); // @left
  return insert(p->right, key); // @right
}`
const unorderedInsert = `void insert(Node*& root, Key key) {
  std::queue<Node**> q;
  q.push(&root);
  while (*q.front()) {
    Node* p = *q.front(); // @scan
    q.pop();
    q.push(&p->left);
    q.push(&p->right);
  }
  *q.front() = new Node{key}; // @add
}`
const createBinary = `void build(Node*& root, std::initializer_list<std::optional<Key>> values) {
  clear(root); // @reset
  std::queue<Node**> q;
  q.push(&root);
  for (auto key : values) {
    Node*& p = *q.front();
    q.pop();
    if (!key) continue; // @skip
    p = new Node{*key}; // @add
    q.push(&p->left);
    q.push(&p->right);
  }
}`
const orderedDelete = `bool erase(Node*& root, Key key) {
  Node** link = &root;
  while (*link && (*link)->data != key) {
    Node* p = *link;
    if (key < p->data) link = &p->left; // @left
    else link = &p->right; // @right
  }
  if (!*link) return false; // @miss
  Node* p = *link; // @equal
  if (p->left && p->right) {
    link = &p->right; // @successor
    while ((*link)->left)
      link = &(*link)->left; // @smaller
    p->data = (*link)->data; // @copy
    p = *link;
  }
  *link = p->left ? p->left : p->right; // @remove
  delete p; // @free
  return true;
}`
const unorderedDelete = `bool erase(Node*& root, Key key) {
  if (!root) return false; // @empty
  std::queue<Node**> q;
  q.push(&root);
  Node* target = nullptr;
  Node** last = nullptr;
  while (!q.empty()) {
    last = q.front();
    q.pop();
    Node* p = *last;
    if (!target && p->data == key) target = p; // @scan
    if (p->left) q.push(&p->left);
    if (p->right) q.push(&p->right);
  }
  if (!target) return false; // @miss
  target->data = (*last)->data; // @copy
  delete *last; // @remove
  *last = nullptr; // @free
  return true;
}`
const orderedSearch = `bool search(Node* p, Key key) {
  while (p) {
    if (key == p->data) return true; // @equal
    if (key < p->data) p = p->left; // @left
    else p = p->right; // @right
  }
  return false; // @miss
}`
const dfs = `bool search(Node* p, Key key) {
  if (!p) return false; // @miss
  if (key == p->data) return true; // @equal
  return search(p->left, key) // @left
      || search(p->right, key); // @right
}`
function level(search: boolean) {
  return `${search ? 'bool bfs(Node* root, Key key)' : 'void display(Node* root)'} {
  std::queue<Node*> q;
  if (root) q.push(root);
  while (!q.empty()) {
    Node* p = q.front();
    q.pop();
    ${search ? 'if (key == p->data) return true;' : "std::cout << p->data << ' ';"} // @visit
    if (p->left) q.push(p->left);
    if (p->right) q.push(p->right); // @queue
  }
  ${search ? 'return false;' : 'return;'} // @miss
}`
}
function traversal(name: string) {
  const body = ['  ' + name + '(p->left); // @left', '  ' + name + '(p->right); // @right']
  body.splice(
    ['preorder', 'inorder', 'postorder'].indexOf(name),
    0,
    "  std::cout << p->data << ' '; // @visit",
  )
  return `void ${name}(Node* p) {
  if (!p) return;
${body.join('\n')}
}`
}
const formulas = {
  size: '1 + left + right',
  height: '1 + std::max(left, right)',
  leaves: '(!p->left && !p->right) ? 1 : left + right',
  degree: 'std::max({int(!!p->left) + int(!!p->right), left, right})',
}
function literal(v: Value) {
  if (v === 'null') return 'std::nullopt'
  if (typeof v === 'number') return String(v)
  return "'" + v.replace(/['\\]/g, '\\$&') + "'"
}
export function treeCode(s: State, req: Request) {
  const bst = s.kind === 'bst',
    { op } = req
  let source: string
  let call: string
  const insert = bst ? orderedInsert : unorderedInsert
  const key = literal(req.value ?? 0)
  let print = true
  if (op === 'create') {
    source = bst
      ? insert +
        `\n\nvoid build(Node*& root, std::initializer_list<Key> values) {
  clear(root); // @reset
  for (Key key : values) insert(root, key);
}`
      : createBinary
    call = 'build(root, {' + (req.values ?? []).map(literal).join(', ') + '});'
  } else if (op === 'clear') {
    source = clear
    call = 'clear(root);'
  } else if (op === 'insertNode') {
    source = insert
    call = 'insert(root, ' + key + ');'
  } else if (op === 'deleteValue') {
    source = bst ? orderedDelete : unorderedDelete
    call = 'erase(root, ' + key + ');'
  } else {
    print = false
    if (op === 'display' || op === 'preorder' || op === 'inorder' || op === 'postorder') {
      source = op === 'display' ? level(false) : traversal(op)
      call = op + '(root);'
    } else if (op === 'search' || op === 'bfs' || op === 'isEmpty') {
      source =
        op === 'isEmpty'
          ? 'bool isEmpty(Node* root) { return root == nullptr; }'
          : op === 'bfs'
            ? level(true)
            : bst
              ? orderedSearch
              : dfs
      call = `std::cout << std::boolalpha << ${op}(root${op === 'isEmpty' ? '' : ', ' + key});`
    } else if (op === 'height' || op === 'size' || op === 'leaves' || op === 'degree') {
      source = `int ${op}(Node* p) {
  if (!p) return ${op === 'height' ? -1 : 0};
  int left = ${op}(p->left); // @left
  int right = ${op}(p->right); // @right
  return ${formulas[op]}; // @visit
}`
      call = 'std::cout << ' + op + '(root);'
    } else throw Error('Unknown tree operation')
  }
  // Strip trace markers before showing or compiling the program.
  const lines: Record<string, number> = {}
  const clean = (text: string) =>
    text
      .split('\n')
      .map((line, i) =>
        line.replace(/ \/\/ @(\w+)$/, (_, name) => {
          lines[name] = i + 1
          return ''
        }),
      )
      .join('\n')
  const helpers = [op === 'clear' ? '' : clean(clear), print ? clean(level(false)) : '']
    .filter(Boolean)
    .join('\n\n')
  const code = clean(source)
  const nodes = s.slots.map((n) => `  Node* n${n!.id} = new Node{${literal(n!.value)}};`)
  for (const n of s.slots)
    for (const side of ['left', 'right'] as const)
      if (n?.[side]) nodes.push(`  n${n.id}->${side} = n${n[side]};`)
  const fullCode = `#include <algorithm>
#include <iostream>
#include <initializer_list>
#include <optional>
#include <queue>

using Key = ${s.type};
struct Node {
  Key data;
  Node* left = nullptr;
  Node* right = nullptr;
};

${helpers}

${code}

int main() {
${nodes.join('\n')}
  Node* root = ${s.root ? 'n' + s.root : 'nullptr'};
  ${call}${print ? '\n  display(root);' : ''}
  clear(root);
}`
  return { code, fullCode, lines }
}
