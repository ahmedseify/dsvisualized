import { create } from 'zustand'
import { isGraph, empty } from './engine/model'
import { graphExample } from './engine/graphData'
import {
  addr,
  type State,
  type DataType,
  type Trace,
  type Request,
  isArray,
  isStack,
  isList,
  isTree,
  isLinked,
} from './engine/model'
import { example, result, run, seed } from './engine/run'
import { byId, fieldsFor, parseRequest, type Action, type Fields, type Lesson } from './lessons'

const read = <T>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback
  try {
    return JSON.parse(localStorage.getItem('ds.' + key) ?? 'null') ?? fallback
  } catch {
    return fallback
  }
}
function save(key: string, value: unknown) {
  try {
    localStorage.setItem('ds.' + key, JSON.stringify(value))
  } catch {
    /* Storage may be disabled. */
  }
}
export const speeds = [0.25, 0.5, 1, 1.5, 2, 4]
export type Preferences = {
  light: boolean
  speed: number
  reduced: boolean
  predict: boolean
  addresses: boolean
  collapse: boolean
}
export type Tab = 'Explanation' | 'C++ Code' | 'Complexity' | 'Memory'
export type Modal =
  | 'search'
  | 'operations'
  | 'settings'
  | 'shortcuts'
  | 'history'
  | 'code'
  | 'compare'
  | 'practice'
  | 'prediction'
  | 'guide'
  | 'setup'
  | null
export interface Entry {
  lesson: string
  initial: State
  req: Request
  action: Action
  fields: Fields
  failure?: string
}
interface Frame {
  trace: Trace
  entry: Entry
  cursor: number
  playing: boolean
  committed: boolean
  error: string
}
export function preview(
  initial: State,
  lesson: string,
  action: Action,
  fields = fieldsFor(initial, action),
): Frame {
  const req = parseRequest(initial, action, fields)
  const trace = run(initial, req)
  const last = trace.steps.at(-1)!
  const failure = last.status === 'error' ? last.title : undefined
  return {
    trace,
    entry: { initial, req, lesson, action, fields, failure },
    cursor: 0,
    playing: false,
    committed: false,
    error: '',
  }
}
const start = (
  lesson: Lesson,
  type: DataType = lesson.id === 'traversals'
    ? 'char'
    : lesson.id === 'templates'
      ? 'double'
      : 'int',
) => {
  const live = example(lesson.kind, type)
  return {
    lesson,
    live,
    ...preview(live, lesson.id, lesson.op),
    past: [] as Entry[],
    future: [] as Entry[],
    review: false,
    challenge: '',
  }
}
interface Workbench extends Frame {
  live: State
  lesson: Lesson
  past: Entry[]
  future: Entry[]
  history: Entry[]
  review: boolean
  prefs: Preferences
  done: string[]
  tab: Tab
  modal: Modal
  full: boolean
  fullCode: boolean
  playground: boolean
  challenge: string
  navigate: (id: string, a?: Action, type?: DataType) => void
  pref: (p: Partial<Preferences>) => void
  open: (m: Modal) => void
  change: (a: Action, f?: Fields) => void
  seek: (n: number, play?: boolean) => void
  toggle: (restart?: boolean, bypass?: boolean) => void
  reset: () => void
  undo: (redo?: boolean) => void
  restore: () => void
  configure: (s: State, challenge?: string, action?: Action) => void
  reviewEntry: (e?: Entry) => void
}
const initialId = typeof location === 'undefined' ? '' : location.hash.slice(2)
const initial = byId(initialId)
export const useLab = create<Workbench>((set, get) => ({
  ...start(initial),
  prefs: {
    light: false,
    speed: 1,
    reduced: false,
    predict: false,
    addresses: true,
    collapse: false,
    ...read('preferences', {}),
  },
  history: [],
  done: read('done', []),
  tab: 'Explanation',
  modal: null,
  full: false,
  fullCode: false,
  playground: false,
  navigate(id, a, type) {
    const lesson = byId(id)
    const data = start(lesson, type)
    set({
      ...data,
      modal: null,
      tab: 'Explanation',
      full: false,
      ...(a ? preview(data.live, id, a) : {}),
    })
    if (typeof location !== 'undefined' && location.hash !== '#/' + lesson.id)
      location.hash = '/' + lesson.id
  },
  pref(p) {
    const prefs = { ...get().prefs, ...p }
    set({ prefs })
    save('preferences', prefs)
  },
  open(modal) {
    set({ modal, ...(modal ? { playing: false } : {}) })
  },
  change(action, fields) {
    const { live, lesson, playing } = get()
    if (playing) return
    const next = fields ?? fieldsFor(live, action)
    try {
      set({ ...preview(live, lesson.id, action, next), review: false })
    } catch (e) {
      set({ error: (e as Error).message, entry: { ...get().entry, action, fields: next } })
    }
  },
  seek(n, play = false) {
    const w = get()
    if (w.error) return
    const end = w.trace.steps.length - 1,
      cursor = Math.max(0, Math.min(n, end))
    const move = { cursor, playing: play && cursor < end }
    if (cursor !== end || w.committed || w.review) return set(move)
    const success = w.trace.steps[end].status !== 'error'
    const live = success ? result(w.trace) : w.live
    const done = success ? [...new Set([...w.done, w.lesson.id])] : w.done
    save('done', done)
    const changed = success && JSON.stringify(live) !== JSON.stringify(w.live)
    set({
      ...move,
      live,
      done,
      committed: true,
      history: [w.entry, ...w.history].slice(0, 60),
      ...(changed ? { past: [...w.past.slice(-39), w.entry], future: [] } : {}),
    })
  },
  toggle(restart = false, bypass = false) {
    const w = get()
    if (w.error) return
    if (w.playing && !restart) return set({ playing: false })
    if (
      !bypass &&
      w.prefs.predict &&
      !w.committed &&
      !w.review &&
      !w.cursor &&
      !restart &&
      w.trace.steps.length > 1
    ) {
      return w.open('prediction')
    }
    w.seek(restart || w.cursor === w.trace.steps.length - 1 ? 0 : w.cursor, true)
  },
  reset() {
    const { review, reviewEntry, entry, error, change } = get()
    if (review) return reviewEntry()
    if (error) return change(entry.action)
    set({ cursor: 0, playing: false })
  },
  undo(redo = false) {
    const { past, future, lesson } = get()
    const e = (redo ? future : past).at(-1)
    if (!e) return
    const frame = preview(e.initial, lesson.id, e.action, e.fields)
    set({
      ...frame,
      review: false,
      committed: redo,
      cursor: redo ? frame.trace.steps.length - 1 : 0,
      live: redo ? result(frame.trace) : e.initial,
      past: redo ? [...past, e] : past.slice(0, -1),
      future: redo ? future.slice(0, -1) : [...future, e],
    })
  },
  restore() {
    const { lesson, live } = get()
    set(start(lesson, live.type))
  },
  configure(live, challenge = '', a) {
    const lesson = get().lesson
    const action = a ?? lesson.op
    const limited =
      live.size >= 16 &&
      (action === 'push' || action.startsWith('insert')) &&
      (isLinked(live.kind) || live.kind === 'dynamic')
    set({
      live,
      challenge,
      modal: null,
      review: false,
      past: [],
      future: [],
      ...preview(live, lesson.id, limited ? 'display' : action),
    })
  },
  reviewEntry(e) {
    const w = get()
    if (!e)
      return set({
        ...preview(w.live, w.lesson.id, w.live.size >= 16 ? 'display' : w.lesson.op),
        review: false,
        modal: null,
      })
    set({
      ...preview(e.initial, e.lesson, e.action, e.fields),
      review: true,
      modal: null,
      playing: true,
      tab: 'Explanation',
    })
  },
}))
export function randomExample(s: State) {
  if (isGraph(s.kind)) return result(run(empty(s.kind, 16, 'char'), graphExample(s.kind, true)))
  if (isTree(s.kind)) {
    const pool = Array.from({ length: s.type === 'char' ? 26 : 90 }, (_, i) =>
      s.type === 'char' ? String.fromCharCode(65 + i) : 10 + i,
    )
    return seed(
      s.kind,
      Array.from({ length: 7 }, () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0]),
      16,
      s.type,
    )
  }
  const size = isLinked(s.kind) ? 4 : Math.min(5, Math.max(1, s.capacity - 1))
  const values = Array.from({ length: size }, () => {
    const n = Math.floor(Math.random() * 90) + 10
    if (s.type === 'char') return String.fromCharCode(65 + (n % 26))
    if (s.type === 'string') return ['dog', 'cat', 'owl', 'ant', 'fox', 'bee'][n % 6]
    return s.type === 'int' ? n : n / 10
  })
  return seed(
    s.kind,
    values,
    s.capacity,
    s.type,
    s.highFirst,
    values.map(() => Math.floor(Math.random() * 5) + 1),
  )
}
export function prediction(entry: Entry, trace: Trace) {
  const s = entry.initial,
    end = result(trace)
  const first = s.slots.filter((x) => x !== null)
  const resultValues = end.slots.flatMap((x) => (x ? [x.value] : []))
  const invalid = trace.steps.at(-1)?.status === 'error'
  let explanation = trace.steps.at(-1)!.text
  let question = 'What will the size be after this operation?',
    answer = String(end.size),
    distractors = [s.size, s.size + 1, Math.max(0, s.size - 1), s.size + 2].map(String)
  const op = entry.req.op
  if (isGraph(s.kind)) {
    const count = end.edges!.length
    question = 'How many edges will remain?'
    answer = String(count)
    distractors = [count + 1, count > 0 ? count - 1 : 2].map(String)
    if (!invalid && op === 'degree') {
      const degree = Number(trace.steps.at(-1)!.output!.at(-1))
      question = 'What is the total degree of ' + entry.req.value + '?'
      answer = String(degree)
      distractors = [degree + 1, degree > 0 ? degree - 1 : 2].map(String)
    }
    if (!invalid && op === 'reachable') {
      question = 'Can ' + entry.req.value + ' reach ' + entry.req.to + '?'
      answer = String(trace.steps.at(-1)!.output![0])
      distractors = ['true', 'false']
    }
  }
  if (!invalid) {
    if (
      isTree(s.kind) &&
      ['preorder', 'inorder', 'postorder', 'display'].includes(op) &&
      first.length > 1
    ) {
      question = 'Which node value will be printed first?'
      answer = String(trace.steps.at(-1)!.output![0])
      distractors = [...first.map((n) => String(n.value)), 'No values']
      explanation = trace.steps[0].text
    } else if (isTree(s.kind) && ['height', 'leaves', 'degree'].includes(op)) {
      question = 'What is the ' + (op === 'leaves' ? 'leaf count' : 'tree ' + op) + '?'
      const n = Number(trace.steps.at(-1)!.output![0])
      answer = String(n)
      distractors = [String(n + 1), String(n > 0 ? n - 1 : n + 2)]
      explanation = trace.steps[0].text
    } else if (op === 'pop' || op === 'dequeue') {
      question = 'Which value will be removed?'
      answer = String((isStack(s.kind) ? first.at(-1) : s.slots[s.front])?.value)
      explanation = isStack(s.kind)
        ? 'Pop removes the top value, which was pushed last.'
        : s.kind === 'priority'
          ? 'The sorted array keeps the highest priority at the front.'
          : 'Dequeue removes the oldest value at the front.'
      distractors = [...first.map((x) => String(x.value)), 'Nothing', 'Underflow']
    } else if (op === 'push' && s.kind === 'stack') {
      question = 'What will the TOP index become?'
      answer = String(end.top)
      explanation =
        'Push increments the top index from ' +
        s.top +
        ' to ' +
        end.top +
        ' before storing the value.'
    } else if (op === 'enqueue' && s.kind !== 'priority') {
      question = 'Where will REAR move?'
      answer = String(end.rear)
      distractors = [s.rear, s.front, s.rear + 1, 0, 1].map(String)
      const update = trace.steps.find((step) => step.calc?.startsWith('rear ='))
      if (update) explanation = update.calc + '. ' + update.text
    } else if (isList(s.kind) && op === 'insert') {
      const item = end.slots[entry.req.index!]!
      question = 'What will the new node’s next pointer reference?'
      const name = (id: number) =>
        'Node ' + end.slots.find((x) => x?.id === id)?.value + ' at ' + addr(id)
      answer = item.next ? name(item.next) : 'nullptr'
      explanation = item.next
        ? 'The new node keeps a link to its successor so the rest of the list stays reachable.'
        : 'This is the new tail. A linear list ends with a null link.'
      distractors = ['nullptr', ...first.map((x) => name(x.id)), name(item.id), 'The size counter']
    } else if (
      (isArray(s.kind) || isList(s.kind)) &&
      ['reverse', 'update', 'delete', 'insert'].includes(op)
    ) {
      question = 'Which sequence will remain?'
      const list = (xs: unknown[]) => '[' + xs.join(', ') + ']'
      answer = list(resultValues)
      distractors = [
        list(first.map((x) => x.value)),
        list([...resultValues].reverse()),
        list([]),
        list([...resultValues, 0]),
      ]
    }
  }
  const others = [...new Set(distractors)].filter((x) => x !== answer).slice(0, 2)
  others.splice(trace.steps.length % (others.length + 1), 0, answer)
  return { question, answer, options: others, explanation }
}
