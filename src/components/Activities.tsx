import { useState, useCallback, useMemo, useEffect } from 'react'
import { ArrowRight, Check, Target, Play, X } from 'lucide-react'
import { useLab, preview, prediction } from '../store'
import { run, seed, result, example } from '../engine/run'
import { isTree, isGraph, type State, type Step, type Op } from '../engine/model'
import { byId, actionLabel, fieldsFor, type Action } from '../lessons'
import { Canvas } from './Canvas'
import { Transport, usePlayback } from './Controls'
import { IconButton, Select } from './UI'

const pairs = [
  {
    a: 'operations',
    b: 'singly',
    name: 'Array vs Linked List',
    ops: ['insertFirst', 'insert', 'delete', 'search'],
  },
  {
    a: 'singly',
    b: 'doubly',
    name: 'Singly vs Doubly Linked List',
    ops: ['deleteLast', 'insert', 'reverse', 'traverse'],
  },
  { a: 'stack', b: 'queue', name: 'Stack vs Queue', ops: ['pop', 'push', 'peek', 'display'] },
  {
    a: 'queue',
    b: 'ring',
    name: 'Simple vs Circular Queue',
    ops: ['enqueue', 'dequeue', 'display', 'isFull'],
  },
  {
    a: 'queue',
    b: 'priority',
    name: 'Simple vs Priority Queue',
    ops: ['dequeue', 'enqueue', 'display', 'peek'],
  },
  {
    a: 'binary',
    b: 'bst',
    name: 'Binary Tree vs BST',
    ops: ['search', 'insertNode', 'deleteValue', 'inorder', 'height'],
  },
  {
    a: 'graph',
    b: 'digraph',
    name: 'Undirected vs Directed',
    ops: ['degree', 'matrix', 'display', 'neighbors', 'bfs'],
  },
] as const
export function comparison(index: number, action: Action) {
  const pair = pairs[index]
  return [pair.a, pair.b].map((id) => {
    const lesson = byId(id)
    if (isGraph(lesson.kind))
      return { ...preview(example(lesson.kind), id, action), name: lesson.name }
    if (isTree(lesson.kind)) {
      const initial = seed(lesson.kind, [50, 70, 30, 20, 40, 60, 80])
      const fields = fieldsFor(initial, action)
      if (action === 'search') fields.value = '80'
      if (action === 'insertNode') fields.value = '65'
      return { ...preview(initial, id, action, fields), name: lesson.name }
    }
    let initial = seed(lesson.kind, [10, 20, 40], 5, 'int', true, [1, 2, 3])
    if (index === 3) {
      initial = seed(lesson.kind, [5, 8, 10, 20, 40], 5)
      for (let i = 0; i < 2; i++) initial = result(run(initial, { op: 'dequeue' }))
    }
    const op =
      lesson.kind === 'queue' && action === 'pop'
        ? 'dequeue'
        : lesson.kind === 'queue' && action === 'push'
          ? 'enqueue'
          : action
    return { ...preview(initial, id, op), name: id === 'operations' ? 'Static Array' : lesson.name }
  })
}
export function Compare() {
  const [index, choose] = useState(() =>
    isGraph(useLab.getState().live.kind)
      ? pairs.findIndex((p) => p.b === 'digraph')
      : isTree(useLab.getState().live.kind)
        ? pairs.findIndex((p) => p.b === 'bst')
        : 0,
  )
  const [op, change] = useState<Action>(pairs[index].ops[0])
  const [cursor, setCursor] = useState(0)
  const [playing, play] = useState(false)
  const runs = useMemo(() => comparison(index, op), [index, op])
  const length = Math.max(...runs.map((r) => r.trace.steps.length))
  const seek = useCallback(
    (n: number, p = false) => {
      setCursor(Math.min(length - 1, Math.max(0, n)))
      play(n < length - 1 && p)
    },
    [length],
  )
  usePlayback(cursor, playing, seek)
  const toggle = useCallback(
    () => (playing ? play(false) : seek(cursor === length - 1 ? 0 : cursor, true)),
    [cursor, playing, seek, length],
  )
  useEffect(() => {
    const press = (e: KeyboardEvent) => {
      if ((e.target as Element)?.closest('input,select,textarea')) return
      if (e.key === 'ArrowLeft') seek(cursor - 1)
      else if (e.key === 'ArrowRight') seek(cursor + 1)
      else if (e.key === ' ' && !(e.target as Element)?.closest('button')) toggle()
      else if (e.key === 'r') seek(0, true)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [cursor, seek, toggle])
  return (
    <div className="compare-panel">
      <div className="compare-controls">
        <Select
          label="Structures to compare"
          value={index}
          onChange={(e) => {
            const i = +e.target.value
            choose(i)
            change(pairs[i].ops[0])
            seek(0)
          }}
        >
          {pairs.map((p, i) => (
            <option value={i} key={p.name}>
              {p.name}
            </option>
          ))}
        </Select>
        <Select
          label="Comparison operation"
          value={op}
          onChange={(e) => {
            change(e.target.value as Action)
            seek(0)
          }}
        >
          {pairs[index].ops.map((a) => (
            <option key={a} value={a}>
              {a === 'search' && pairs[index].b === 'bst'
                ? 'DFS / BST search'
                : a === 'pop'
                  ? 'Pop / Dequeue'
                  : a === 'push'
                    ? 'Push / Enqueue'
                    : actionLabel(a, byId(pairs[index].a).kind)}
            </option>
          ))}
        </Select>
      </div>
      <div className="pair">
        {runs.map(({ name, entry, trace }) => {
          const i = Math.min(trace.steps.length - 1, cursor)
          const step = trace.steps[i],
            counts = step.counts
          return (
            <article className="panel" key={name}>
              <h3>
                {name}
                <code>{trace.cost.worst} worst</code>
              </h3>
              <Canvas small step={step} entry={entry} />
              <div className="compare-notes">
                <b>
                  {i + 1}/{trace.steps.length} · {step.title}
                </b>
                <p>{step.text}</p>
                <small>
                  {counts.shifts} shifts · {counts.pointers} pointer updates · {counts.traversals}{' '}
                  traversals
                </small>
              </div>
            </article>
          )
        })}
      </div>
      <Transport
        compare
        {...{ cursor, playing, length, seek, toggle }}
        replay={() => seek(0, true)}
        reset={() => seek(0)}
      />
    </div>
  )
}
export function Prediction() {
  const { entry, trace, toggle, open } = useLab()
  const quiz = prediction(entry, trace)
  const [answer, select] = useState<string>()
  return (
    <div className="quiz">
      <h3>{quiz.question}</h3>
      {quiz.options.map((o) => (
        <button
          className={
            'choice ' +
            (answer ? (o === quiz.answer ? 'correct' : o === answer ? 'incorrect' : '') : '')
          }
          key={o}
          disabled={!!answer}
          onClick={() => select(o)}
        >
          {o}
          {answer && o === quiz.answer && <Check size={17} />}
        </button>
      ))}
      {answer && (
        <p role="status">
          <b>{answer === quiz.answer ? 'Correct!' : 'The answer is ' + quiz.answer + '.'}</b>{' '}
          {quiz.explanation}
        </p>
      )}
      <button
        className="primary"
        onClick={() => {
          open(null)
          toggle(false, true)
        }}
      >
        <Play size={16} />
        {answer ? 'Watch the steps' : 'Skip and play'}
      </button>
    </div>
  )
}

interface Task {
  id: string
  lesson: string
  title: string
  goal: string
  action: Action
  start: () => State
  check: (s: State, op: Op, step: Step) => boolean
}
const sequence = (s: State) => s.slots.flatMap((x) => (x ? [x.value] : [])).join(',')
export const tasks: Task[] = [
  {
    id: 'isolate',
    lesson: 'digraph',
    title: 'Create a sink',
    goal: 'Remove the only outgoing edge of E while keeping its incoming edge from C.',
    action: 'removeEdge',
    start: () => example('digraph'),
    check: (s, op, step) =>
      op === 'removeEdge' &&
      step.status === 'success' &&
      s.edges?.length === 5 &&
      !s.edges.some((e) => e.from === 'E') &&
      s.edges.some((e) => e.to === 'E' && e.from === 'C'),
  },
  {
    id: 'build',
    lesson: 'singly',
    title: 'Build a linked list',
    goal: 'Use insertions to build 5 → 10 → 15 from an empty list.',
    action: 'insertLast',
    start: () => seed('singly', []),
    check: (s, op) => op === 'insert' && sequence(s) === '5,10,15',
  },
  {
    id: 'splice',
    lesson: 'doubly',
    title: 'Keep both links intact',
    goal: 'Insert 25 between 20 and 40. Watch the two directions reconnect.',
    action: 'insert',
    start: () => example('doubly'),
    check: (s, op) =>
      op === 'insert' &&
      sequence(s) === '10,20,25,40' &&
      s.slots[3]?.prev === s.slots[2]?.id &&
      s.slots[1]?.next === s.slots[2]?.id,
  },
  {
    id: 'wrap',
    lesson: 'ring',
    title: 'Wrap around the ring',
    goal: 'Enqueue 60 to reuse slot zero without moving the front.',
    action: 'enqueue',
    start: () => example('circularQueue'),
    check: (s, op) => op === 'enqueue' && s.rear === 0 && s.front === 2 && s.slots[0]?.value === 60,
  },
  {
    id: 'overflow',
    lesson: 'stack',
    title: 'Find the overflow',
    goal: 'Try a push that exceeds the stack capacity. Observe the failed check.',
    action: 'push',
    start: () => seed('stack', [10, 20], 3),
    check: (_, op, step) =>
      op === 'push' && step.status === 'error' && step.state.size === step.state.capacity,
  },
  {
    id: 'successor',
    lesson: 'bst',
    title: 'Replace the root',
    goal: 'Delete 50 from the BST so its in-order successor, 60, becomes the root.',
    action: 'deleteValue',
    start: () => example('bst'),
    check: (s, op, step) =>
      op === 'deleteValue' &&
      step.status === 'success' &&
      s.size === 6 &&
      s.slots.find((n) => n?.id === s.root)?.value === 60 &&
      !s.slots.some((n) => n?.value === 50) &&
      step.released?.length === 1,
  },
]
function begin(task: Task) {
  const lab = useLab.getState()
  lab.navigate(task.lesson)
  lab.configure(task.start(), task.id, task.action)
  useLab.setState({ playground: true })
}
export function Challenge() {
  const { live, challenge, trace, cursor, entry, committed, review, open } = useLab()
  const task = tasks.find((t) => t.id === challenge)
  if (!task || review) return null
  const success =
    committed &&
    cursor === trace.steps.length - 1 &&
    task.check(live, entry.req.op, trace.steps[cursor])
  return (
    <div className="challenge" role="status">
      {success ? <Check /> : <Target />}
      <div>
        <b>{success ? 'Challenge complete' : task.title}</b>{' '}
        {success ? 'You reached the goal.' : task.goal}
      </div>
      <button onClick={() => (success ? open('practice') : begin(task))}>
        {success ? 'More' : 'Restart'}
      </button>
      <IconButton
        icon={X}
        label="End challenge"
        onClick={() => useLab.setState({ challenge: '' })}
      />
    </div>
  )
}
export function Practice() {
  const [quiz, start] = useState(false)
  const [guess, set] = useState('')
  if (quiz) {
    const s = seed('stack', [10, 20], 5)
    const first = result(run(s, { op: 'pop' }))
    const second = result(run(first, { op: 'push', value: 7 }))
    const final = run(second, { op: 'pop' })
    const correct = String(final.steps.at(-1)!.output![0])
    return (
      <div className="quiz">
        <h3>Which value does the last pop return?</h3>
        <p>Start with 10 at the bottom and 20 at the top.</p>
        <code>pop() → push(7) → pop()</code>
        {['10', '20', '7'].map((o) => (
          <button
            key={o}
            className={'choice ' + (guess === o ? (o === correct ? 'correct' : 'incorrect') : '')}
            onClick={() => set(o)}
          >
            {o}
          </button>
        ))}
        {guess && (
          <p>
            {guess === correct ? 'Correct!' : 'Try tracing from the top.'} The first pop removes 20.
            The next push puts 7 above 10. The last pop removes 7.
          </p>
        )}
        <button className="secondary" onClick={() => start(false)}>
          All challenges
        </button>
      </div>
    )
  }
  return (
    <div className="choices">
      {tasks.map((t) => (
        <button className="choice" onClick={() => begin(t)} key={t.id}>
          <span>
            {t.title}
            <small>{t.goal}</small>
          </span>
          <ArrowRight />
        </button>
      ))}
      <button className="choice" onClick={() => start(true)}>
        <span>
          Predict the stack output<small>Trace a sequence of pushes and pops.</small>
        </span>
        <ArrowRight />
      </button>
    </div>
  )
}
