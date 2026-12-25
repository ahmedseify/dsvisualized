import {
  type Kind,
  type Op,
  type State,
  type Request,
  isArray,
  isStack,
  isList,
  isLinked,
  isTree,
} from './engine/model'
import { treeValues, validateTree } from './engine/treeData'
import { Columns3, Workflow, Layers3, ListOrdered, Network, Share2 } from 'lucide-react'
import { isGraph } from './engine/model'
import { graphFields, graphRequest, graphActions, edgeToken } from './engine/graphData'

export const chapters = [
  { name: 'Arrays & Templates', icon: Columns3, color: 'blue' },
  { name: 'Linked Lists', icon: Workflow, color: 'violet' },
  { name: 'Stacks', icon: Layers3, color: 'orange' },
  { name: 'Queues', icon: ListOrdered, color: 'pink' },
  { name: 'Trees', icon: Network, color: 'mint' },
  { name: 'Graphs', icon: Share2, color: 'cyan' },
]
export interface Lesson {
  id: string
  name: string
  chapter: number
  kind: Kind
  op: Op
  summary: string
  idea: string
  analogy: string
  caution: string
}
function lesson(
  id: string,
  name: string,
  chapter: number,
  kind: Kind,
  op: Op,
  summary: string,
  idea: string,
  analogy: string,
  caution: string,
): Lesson {
  return { id, name, chapter, kind, op, summary, idea, analogy, caution }
}
export const lessons = [
  lesson(
    'intro',
    'Introduction to Arrays',
    0,
    'array',
    'access',
    'An array stores elements of the same type in consecutive memory locations.',
    'Every cell has the same width. Knowing where the first one starts lets us jump directly to any index. A static array has a fixed capacity. Its logical size counts only the elements in use.',
    'Picture numbered mailboxes in a row. Box zero is the first one.',
    'An array with n values ends at index n − 1. Reading index n goes past the last value.',
  ),
  lesson(
    'operations',
    'Array Operations',
    0,
    'array',
    'insert',
    'Follow elements as they shift to make room or close a gap.',
    'Direct access is fast. Inserting in the middle costs more because each later element moves one slot to the right. Deleting reverses that process.',
    'Imagine sliding books along a shelf to fit a new volume in order.',
    'Shift right starting at the end. Starting at the insertion point overwrites a value you still need.',
  ),
  lesson(
    'dynamic',
    'Dynamic Arrays',
    0,
    'dynamic',
    'insert',
    'A dynamic array can grow by allocating a larger block and copying its elements.',
    'When the block fills up, doubling capacity leaves room for future inserts. The base address changes when the old block is released.',
    'Move your books to a longer shelf, keeping them in order.',
    'Pointers into the old block become invalid after it is freed.',
  ),
  lesson(
    'templates',
    'C++ Templates',
    0,
    'array',
    'access',
    'Choose a type to see one generic array class work with different values.',
    'A template uses T as a type parameter. A function template describes an operation for many types. A class template also describes the storage. Instantiation substitutes a concrete type such as double for T. Open the full C++ implementation to see both.',
    'One ice tray can make cubes of juice or water. The shape stays the same while the contents change.',
    'Type sizes vary by platform. sizeof(std::string) measures the object. Longer text can live in separate storage on the heap.',
  ),
  lesson(
    'singly',
    'Singly Linked List',
    1,
    'singly',
    'insert',
    'Each node stores a value and a pointer to the next node in the list.',
    'The head points to the first node and the tail to the last. Each new node gets its own heap address. Use current->next to read the next field through a pointer. nullptr marks the end. A temporary pointer keeps a node reachable while links change.',
    'Think of a treasure hunt. Each clue tells you where to find the next one.',
    'Save the link to the rest of the chain before replacing it. Otherwise those nodes can become unreachable.',
  ),
  lesson(
    'doubly',
    'Doubly Linked List',
    1,
    'doubly',
    'insert',
    'Each node links to both its previous and next neighbors.',
    'A prev field enables backward travel and direct access to the predecessor of the tail. That flexibility takes an extra pointer per node. At the ends, the outward pointers hold nullptr.',
    'In a train, each carriage is coupled to the ones before and after it.',
    'After changing next, check the opposite prev link too.',
  ),
  lesson(
    'circular-singly',
    'Circular Singly List',
    1,
    'circularSingly',
    'traverse',
    'The tail links back to the head, forming a one-way loop.',
    'A circular list supports repeating turns. Start with head and follow next until you return to head, or count size nodes. An empty ring has a null head.',
    'After the last player takes a turn, the first player goes again.',
    'Waiting for nullptr in a nonempty ring makes traversal run forever.',
  ),
  lesson(
    'circular-doubly',
    'Circular Doubly List',
    1,
    'circularDoubly',
    'reverse',
    'A two-way ring lets you travel in either direction from any node.',
    'The head has the tail as its predecessor and the tail has the head as its successor. Reversing the ring swaps the two directions at each node and exchanges its endpoints.',
    'A looping playlist lets you skip forward from the last song or backward from the first.',
    'A one-node ring points to itself in both directions. Always handle the last deletion separately.',
  ),
  lesson(
    'stack',
    'Array Stack',
    2,
    'stack',
    'push',
    'A stack removes the last value added first. This is last in, first out (LIFO).',
    'Only the top is accessible. Push adds a value, pop removes it, and peek reads it. An array stack has a fixed capacity and an index for the top slot.',
    'Add and remove plates at the top of a pile.',
    'Pushing onto a full stack causes overflow. Popping an empty one causes underflow.',
  ),
  lesson(
    'linked-stack',
    'Linked Stack',
    2,
    'linkedStack',
    'pop',
    'A linked stack keeps a top pointer to the most recently added node.',
    'Push allocates a node whose next field points at the old top. Pop moves top down one link and frees the old node. The stack grows while memory is available.',
    'A chain of paper clips grows or shrinks at one end.',
    'Read the value and next pointer before deleting the old top.',
  ),
  lesson(
    'queue',
    'Simple Queue',
    3,
    'queue',
    'dequeue',
    'First in, first out (FIFO) means the oldest value leaves first.',
    'Enqueue adds at the rear and dequeue removes from the front. This linear implementation moves the front index instead of shifting every value. Unused space before front is wasted until the queue empties.',
    'Customers join the back of a line and leave from the front.',
    'The rear can reach the final slot while there are holes at the beginning. A circular queue can reuse those holes.',
  ),
  lesson(
    'ring',
    'Circular Queue',
    3,
    'circularQueue',
    'enqueue',
    'Wrap the rear back to the start to reuse empty array positions.',
    'The next index is the remainder after dividing index + 1 by capacity. Front moves the same way. Size tells us whether the ring is empty or full, so every slot is usable.',
    'A clock hand moves from the last mark back to the first.',
    'Comparing front and rear alone can confuse a full ring with an empty ring.',
  ),
  lesson(
    'priority',
    'Priority Queue',
    3,
    'priority',
    'enqueue',
    'Priority determines who leaves first. Equal priorities keep arrival order.',
    'A sorted array puts the highest-priority item first. Insertion compares priorities and shifts items to make room. A later arrival can outrank everyone ahead of it.',
    'An urgent print job can go ahead of ordinary jobs. Equal jobs print in arrival order.',
    'Keep each item’s original arrival number when changing its priority.',
  ),
  lesson(
    'binary',
    'Binary Tree',
    4,
    'binary',
    'height',
    'Follow left and right links from the root to measure paths, count nodes and find leaves.',
    'In a tree, every node except the root has one parent. Children with the same parent are siblings. A node with children is internal. Its degree counts its children. A binary node has at most two, each the root of its own subtree. Depth counts edges from the root. Height counts the longest downward path to a leaf.',
    'A folder can contain many folders. In a binary tree each folder has just two possible branches, left and right. Trees with the same shape are similar. Copies also match in data.',
    'A leaf has height zero. We use −1 for an empty tree. Insert fills the first free link in level order. Delete replaces the first match with the deepest rightmost value and removes that last node.',
  ),
  lesson(
    'traversals',
    'Tree Traversals',
    4,
    'binary',
    'preorder',
    'Visit the same tree in different orders using recursion or a queue.',
    'Pre-order visits the root before both subtrees. In-order visits it between left and right. Post-order visits it after both. These depth-first walks use the call stack. Breadth-first search (BFS) holds the next nodes in a queue and visits one level at a time.',
    'Walk through a hierarchy of folders. Print each folder name as you enter it for pre-order, or as you leave it for post-order.',
    'Arriving at a node and printing it can happen at different times. Try in-order on the lecture example. D comes first, even though A is the root.',
  ),
  lesson(
    'bst',
    'Binary Search Tree',
    4,
    'bst',
    'insertNode',
    'Compare keys to follow one branch at a time. In-order traversal gives sorted values.',
    'A binary search tree (BST) has smaller keys throughout the left subtree and larger keys throughout the right. Insert at an empty link. A leaf can be removed directly. A single child takes its parent’s place. With two children, copy the smallest key from the right subtree, then remove its original node.',
    'Look up a name in an ordered directory. Each comparison rules out a whole section. Try creating the lecture tree with 43, 10, 79, 90, 12, 54, 11, 9, 50.',
    'Keys are unique here. Inserting sorted keys produces a chain, so a search can take linear time. Delete 50 in the default tree to see its in-order successor.',
  ),
  lesson(
    'graph',
    'Undirected Graph',
    5,
    'graph',
    'matrix',
    'Explore vertices and edges, then match each connection to a symmetric matrix.',
    'A graph G = (V, E) connects vertices in V with edges in E. Adjacent vertices are neighbors. Degree counts incident edge ends. A loop contributes two. Equal degrees make a regular graph. A connected graph has a path between every pair.',
    'A two-way street adds a connection in both directions. Follow a sequence of streets to trace a path. A simple path has no repeated vertices. A simple cycle returns to its start without repeating an edge or any other vertex.',
    'Size counts edges. Order counts vertices. A simple complete graph on n vertices has n(n − 1)/2 edges. A clique is a subset with every pair connected.',
  ),
  lesson(
    'digraph',
    'Directed Graph',
    5,
    'digraph',
    'degree',
    'Follow arrows from origin to destination and compare in-degree with out-degree.',
    'A directed edge goes from a predecessor to a successor. A source has outgoing edges only. A sink has incoming edges only. A vertex of degree zero is isolated. Degree one makes it pendant. Removing a cut vertex increases the number of connected components.',
    'One-way roads can connect two places without providing a return route. Try Reachability in both directions after deleting D → A.',
    'Strong connectivity requires paths both ways between every pair. Unilateral connectivity requires at least one direction for each pair. Weak connectivity ignores directions.',
  ),
  lesson(
    'weighted',
    'Weighted Graph',
    5,
    'weighted',
    'matrix',
    'Read positive edge costs from the weighted digraph in Lecture 7.',
    'Each directed edge stores a weight. Matrix row u and column v hold the cost of u → v. Zero means no edge. Parallel edges remain separate in the linked lists and the matrix shows their minimum cost.',
    'The five airports in this example have one-way flights. The number on each arrow is its fare. To try the different weights from slide 29, create A, B, C, D, E, AB:5, BC:2, BD:8, CE:4, DA:7, ED:10 and choose Print lists.',
    'Breadth-first search finds a path with the fewest edges. That route can still cost more than a longer route.',
  ),
  lesson(
    'adjacency',
    'Adjacency Lists',
    5,
    'digraph',
    'display',
    'Build, print and delete a linked list of neighbors for each vertex.',
    'Each vertex owns a list head. Append an entry for every outgoing edge. Follow next until nullptr to print a row. Clearing releases each list. Compare the matrix and lists in Memory.',
    'A contact list stores only the people you can reach directly. An empty list needs no neighbor records.',
    'Parallel edges and loops are allowed. Each directed edge contributes one list entry. An undirected edge is stored in both rows, with a loop stored once.',
  ),
]
export const byId = (id: string) => lessons.find((l) => l.id === id) ?? lessons[0]
export const opLabels: Record<Op, string> = {
  create: 'Create',
  access: 'Access',
  update: 'Update',
  insert: 'Insert at index',
  delete: 'Delete at index',
  deleteValue: 'Delete by value',
  traverse: 'Traverse',
  search: 'Linear search',
  display: 'Display',
  reverse: 'Reverse',
  clear: 'Clear',
  resize: 'Resize',
  push: 'Push',
  pop: 'Pop',
  peek: 'Peek',
  isEmpty: 'Is empty',
  isFull: 'Is full',
  size: 'Get size',
  enqueue: 'Enqueue',
  dequeue: 'Dequeue',
  peekRear: 'Peek rear',
  changePriority: 'Change priority',
  insertNode: 'Insert node',
  preorder: 'Pre-order',
  inorder: 'In-order',
  postorder: 'Post-order',
  bfs: 'BFS search',
  height: 'Tree height',
  leaves: 'Leaf count',
  degree: 'Tree degree',
  addVertex: 'Add vertex',
  removeVertex: 'Delete vertex',
  addEdge: 'Add edge',
  removeEdge: 'Delete edge',
  neighbors: 'Neighbors',
  matrix: 'Adjacency matrix',
  reachable: 'Reachability',
  dfs: 'DFS traversal',
}
export type Action = Op | 'insertFirst' | 'insertLast' | 'deleteFirst' | 'deleteLast'
const extra = {
  insertFirst: 'Insert at start',
  insertLast: 'Insert at end',
  deleteFirst: 'Delete first',
  deleteLast: 'Delete last',
}
export const labels: Record<Action, string> = { ...opLabels, ...extra }
export function actions(k: Kind): Action[] {
  if (isGraph(k)) return graphActions
  if (isTree(k))
    return [
      'create',
      'insertNode',
      'deleteValue',
      'search',
      'bfs',
      'preorder',
      'inorder',
      'postorder',
      'display',
      'size',
      'height',
      'leaves',
      'degree',
      'isEmpty',
      'clear',
    ]
  if (isArray(k) || isList(k))
    return [
      'create',
      ...(isArray(k) ? (['access', 'update'] as const) : []),
      'insertFirst',
      'insertLast',
      'insert',
      'deleteFirst',
      'deleteLast',
      'delete',
      ...(isList(k) ? (['deleteValue', 'reverse'] as const) : []),
      'search',
      'traverse',
      'display',
      ...(k === 'dynamic' ? (['resize'] as const) : []),
      'clear',
    ]
  return [
    'create',
    ...(isStack(k)
      ? (['push', 'pop', 'peek'] as const)
      : (['enqueue', 'dequeue', 'peek', 'peekRear'] as const)),
    ...(k === 'priority' ? (['changePriority'] as const) : []),
    'display',
    'isEmpty',
    ...(!isLinked(k) ? (['isFull'] as const) : []),
    'size',
    'clear',
  ]
}
export function actionLabel(action: Action, k: Kind) {
  if (isGraph(k))
    return (
      (
        {
          display: 'Print lists',
          size: 'Edge count',
          clear: 'Delete graph',
          degree: 'Vertex degree',
          bfs: 'BFS traversal',
        } as Partial<Record<Action, string>>
      )[action] ?? labels[action]
    )
  if (isTree(k)) {
    if (action === 'search') return k === 'bst' ? 'BST search' : 'DFS search'
    if (action === 'display') return 'Level-order'
    if (action === 'size') return 'Node count'
    if (action === 'deleteValue') return 'Delete node'
  }
  if (action === 'peek' && !isStack(k) && k !== 'priority') return 'Peek front'
  if (action === 'search' && isList(k)) return 'Search'
  return labels[action]
}
export const needsIndex = (a: Action) =>
  ['access', 'insert', 'update', 'delete', 'changePriority'].includes(a)
export const needsValue = (a: Action) =>
  [
    'insertNode',
    'bfs',
    'insert',
    'insertFirst',
    'insertLast',
    'update',
    'search',
    'deleteValue',
    'push',
    'enqueue',
  ].includes(a)
export interface Fields {
  target?: string
  value: string
  index: string
  priority: string
  values: string
  capacity: string
}
export function fieldsFor(s: State, action: Action): Fields {
  if (isGraph(s.kind)) return graphFields(s, action)
  const match = action === 'search' || action === 'deleteValue' || action === 'bfs'
  let val = match ? s.slots.find((x, i) => i > 0 && x)?.value : undefined
  if (isTree(s.kind)) {
    const target =
      action === 'deleteValue'
        ? s.slots.find((n) => n?.id === s.root)
        : (s.slots.at(-2) ?? s.slots[0])
    const suggested = s.type === 'char' ? 'H' : s.kind === 'bst' ? 35 : 8
    val = match ? (target?.value ?? (s.type === 'char' ? 'A' : 50)) : suggested
  }
  const ordered =
    s.kind === 'circularQueue'
      ? [...s.slots.slice(s.front), ...s.slots.slice(0, s.front)]
      : s.kind === 'priority'
        ? [...s.slots].sort((a, b) => (a?.order ?? 0) - (b?.order ?? 0))
        : s.slots
  const vals = ordered.flatMap((item) =>
    item ? [s.kind === 'priority' ? item.value + '@' + item.priority : item.value] : [],
  )
  return {
    value: String(
      val ?? (s.type === 'char' ? 'C' : s.type === 'string' ? 'gold' : s.type === 'int' ? 30 : 3.5),
    ),
    index: String(Math.max(0, Math.min(action === 'insert' ? s.size : s.size - 1, 2))),
    priority: '4',
    values: (isTree(s.kind) ? treeValues(s) : vals).join(', '),
    capacity: String(action === 'resize' ? Math.max(1, Math.min(16, s.capacity * 2)) : s.capacity),
  }
}
function integer(raw: string, name: string) {
  if (!/^[+-]?\d+$/.test(raw.trim()) || Number(raw) < -2147483648 || Number(raw) > 2147483647)
    throw Error('Enter a whole number in the 32-bit int range for ' + name + '.')
  return Number(raw)
}
function parseValue(raw: string, s: State) {
  const v = raw.trim()
  if (!v) throw Error('Enter a value first.')
  if (s.type === 'char') {
    if (isTree(s.kind) && v === ',')
      throw Error('Choose a character other than the comma separator.')
    if (!/^[\x21-\x7e]$/.test(v)) throw Error('Use one printable ASCII character.')
    return v
  }
  if (s.type === 'string') {
    if (v.length > 24 || /[\r\n]/.test(v)) throw Error('Use up to 24 characters per string.')
    return v
  }
  if (s.type === 'int') return integer(v, 'value')
  if (
    !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(v) ||
    !Number.isFinite(Number(v)) ||
    (s.type === 'float' && !Number.isFinite(Math.fround(Number(v))))
  )
    throw Error('Enter a finite decimal number for ' + s.type + '.')
  return Number(v)
}
export function parseRequest(s: State, a: Action, f: Fields): Request {
  if (isGraph(s.kind)) return graphRequest(s, a as Op, f)
  const op: Op =
    a === 'insertFirst' || a === 'insertLast'
      ? 'insert'
      : a === 'deleteFirst' || a === 'deleteLast'
        ? 'delete'
        : a
  const req: Request = { op }
  if (needsValue(a)) req.value = parseValue(f.value, s)
  if (needsIndex(a)) req.index = integer(f.index, 'index')
  if (a.endsWith('First')) req.index = 0
  if (a.endsWith('Last')) req.index = op === 'insert' ? s.size : s.size - 1
  if (s.kind === 'priority' && (op === 'enqueue' || op === 'changePriority'))
    req.priority = integer(f.priority, 'priority')
  if (op === 'create' || op === 'resize') {
    if (!isLinked(s.kind)) {
      req.capacity = integer(f.capacity, 'capacity')
      const max = s.kind === 'dynamic' ? Math.max(s.capacity, 16) : 16
      if (req.capacity < 1 || req.capacity > max)
        throw Error('Choose a capacity between 1 and ' + max + ' for the visualization.')
    }
    if (op === 'create') {
      const items = f.values.trim() ? f.values.split(',') : []
      if (!isTree(s.kind) && items.length > 16)
        throw Error('The visualization supports up to 16 items.')
      if (s.kind === 'priority') {
        if (items.some((x) => x.split('@').length > 2))
          throw Error('Use value@priority for each item.')
        req.priorities = items.map((x) => integer(x.split('@')[1] ?? '0', 'priority'))
      }
      req.values = items.map((x) =>
        s.kind === 'binary' && x.trim().toLowerCase() === 'null'
          ? 'null'
          : parseValue(s.kind === 'priority' ? x.split('@')[0] : x, s),
      )
      if (isTree(s.kind)) validateTree(s.kind, req.values)
      if (req.capacity && req.values.length > req.capacity)
        throw Error('Choose enough capacity to hold your starting values.')
    }
  }
  if (
    s.size >= 16 &&
    (op === 'insert' || op === 'insertNode' || op === 'push') &&
    (isLinked(s.kind) || s.kind === 'dynamic')
  )
    throw Error('This view supports up to 16 items. Delete one to make room.')
  return req
}
export function describe(req: Request) {
  if (req.edges)
    return (
      'Create graph ' +
      [...(req.values ?? []), ...req.edges.map((e) => edgeToken(e, e.weight !== 1))].join(', ')
    )
  if (req.to)
    return (
      opLabels[req.op] +
      ' ' +
      req.value +
      ' → ' +
      req.to +
      (req.weight ? ' (' + req.weight + ')' : '')
    )
  if (req.op === 'insert') return 'Insert ' + req.value + ' at index ' + req.index
  if (req.op === 'update') return 'Set index ' + req.index + ' to ' + req.value
  if (req.op === 'search') return 'Search for ' + req.value
  if (req.op === 'deleteValue') return 'Delete the first ' + req.value
  if (req.op === 'create')
    return (
      'Create [' +
      (req.values ?? [])
        .map((v, i) => (req.priorities ? v + '@' + req.priorities[i] : v))
        .join(', ') +
      ']'
    )
  return [
    opLabels[req.op],
    req.index,
    req.value === undefined ? '' : '· ' + req.value,
    req.priority === undefined ? '' : '(priority ' + req.priority + ')',
    req.values ? '[' + req.values.join(', ') + ']' : '',
    req.op === 'resize' ? req.capacity : '',
  ]
    .filter((x) => x !== undefined && x !== '')
    .join(' ')
}
