import { arrays } from './arrays'
import { lists } from './lists'
import { queues } from './queues'
import { stacks } from './stacks'
import { trees } from './trees'
import { graphs } from './graphs'
import { graphExample } from './graphData'
import {
  empty,
  isTree,
  isGraph,
  isArray,
  isList,
  isStack,
  type State,
  type Kind,
  type Trace,
  type Request,
  type DataType,
  type Value,
} from './model'

export function run(state: State, request: Request): Trace {
  if (isGraph(state.kind)) return graphs(state, request)
  if (isTree(state.kind)) return trees(state, request)
  const execute = isList(state.kind)
    ? lists
    : isArray(state.kind)
      ? arrays
      : isStack(state.kind)
        ? stacks
        : queues
  return execute(state, request)
}
export function result(t: Trace) {
  return t.steps.at(-1)!.state
}
export function seed(
  kind: Kind,
  values: Value[],
  capacity = 6,
  type: DataType = 'int',
  highFirst = true,
  priorities?: number[],
) {
  return result(
    run(empty(kind, capacity, type, highFirst), { op: 'create', values, capacity, priorities }),
  )
}
export function example(kind: Kind, type: DataType = 'int') {
  if (isGraph(kind)) return result(run(empty(kind, 16, 'char'), graphExample(kind)))
  if (isTree(kind)) {
    const values =
      type === 'char'
        ? kind === 'bst'
          ? ['D', 'B', 'F', 'A', 'C', 'E', 'G']
          : ['A', 'B', 'C', 'D', 'E', 'G', 'F']
        : kind === 'bst'
          ? [50, 30, 70, 20, 40, 60, 80]
          : [1, 2, 3, 4, 5, 6, 7]
    return seed(kind, values, 16, type)
  }
  const initial =
    type === 'char'
      ? ['A', 'B', 'D', 'E']
      : type === 'string'
        ? ['red', 'blue', 'lime', 'pink']
        : type === 'float' || type === 'double'
          ? [1.5, 2.5, 4.5, 5.5]
          : [10, 20, 40, 50]
  if (kind === 'circularQueue') {
    let s = seed(kind, [5, 8, 10, 20, 40], 5)
    for (let i = 0; i < 2; i++) s = result(run(s, { op: 'dequeue' }))
    return s
  }
  const values =
    isList(kind) || isStack(kind) || kind === 'queue' || kind === 'priority'
      ? initial.slice(0, 3)
      : initial
  return seed(kind, values, kind === 'dynamic' ? 4 : 6, type, true, [2, 1, 3])
}
