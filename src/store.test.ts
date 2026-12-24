import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { example, result, seed } from './engine/run'
import { empty, type DataType, type State } from './engine/model'
import { actions, fieldsFor, lessons, parseRequest, type Action } from './lessons'
import { prediction, preview, randomExample, speeds, useLab } from './store'

const lab = useLab.getState
const finish = () => lab().seek(lab().trace.steps.length - 1)
const values = (s: State) => s.slots.flatMap((x) => (x ? [x.value] : []))

beforeEach(() => {
  useLab.setState(useLab.getInitialState(), true)
  vi.stubGlobal('localStorage', { setItem: vi.fn(), getItem: vi.fn() })
})
afterEach(() => vi.unstubAllGlobals())

it('opens the first lesson under Arrays & Templates by default', () => {
  expect(lab().lesson).toBe(lessons[0])
  expect(lab().lesson).toMatchObject({ id: 'intro', chapter: 0 })
})

describe.each(lessons)('$name', (lesson) => {
  it('loads a nonempty, successful guided example', () => {
    lab().navigate(lesson.id)
    const { lesson: active, live, entry, trace } = lab()
    expect(active).toBe(lesson)
    expect(entry.action).toBe(lesson.op)
    expect(live.size).toBeGreaterThan(0)
    expect(trace.steps[0].state).toEqual(live)
    expect(trace.steps.at(-1)?.status).toBe('success')
    finish()
    expect(lab().done).toContain(lesson.id)
    expect(lab().history[0]).toEqual(entry)
  })

  it('maps every available operation to a playable C++ trace for seeded and empty states', () => {
    lab().navigate(lesson.id)
    const seeded = lab().live
    for (const s of [seeded, empty(lesson.kind, seeded.capacity, seeded.type)]) {
      for (const action of actions(lesson.kind)) {
        const context = lesson.name + ' / ' + action + ' / ' + s.size
        const before = structuredClone(s)
        const { trace, entry } = preview(s, lesson.id, action)
        expect(s, context).toEqual(before)
        expect(trace.steps[0].state, context).toEqual(before)
        expect(trace.steps.length, context).toBeGreaterThan(1)
        expect(trace.fullCode, context).toContain(trace.code)
        expect(trace.fullCode, context).toContain('#include')
        expect(trace.fullCode, context).not.toMatch(/@\w+/)
        const lines = trace.code.split('\n')
        for (const [i, step] of trace.steps.entries()) {
          expect(lines[step.line - 1]?.trim(), context + ' / ' + step.title).toBeTruthy()
          expect(step.title && step.text, context).toBeTruthy()
          if (i === 0) continue
          const prior = trace.steps[i - 1].counts
          for (const name of Object.keys(prior) as (keyof typeof prior)[]) {
            expect(step.counts[name], context).toBeGreaterThanOrEqual(prior[name])
          }
        }
        expect(trace.steps.at(-1)?.status, context).toMatch(/success|error/)
        if (trace.steps.at(-1)?.status === 'error') expect(result(trace), context).toEqual(before)
        const quiz = prediction(entry, trace)
        expect(quiz.options, context).toContain(quiz.answer)
        expect(quiz.options.length, context).toBeGreaterThan(1)
        expect(new Set(quiz.options).size, context).toBe(quiz.options.length)
        expect(quiz.answer, context).not.toContain('undefined')
      }
    }
  })

  it('can restore the lesson after a random example', () => {
    lab().navigate(lesson.id)
    const original = lab().live
    const custom = randomExample(original)
    lab().configure(custom)
    expect(lab().live).toEqual(custom)
    expect(lab().live.size).toBeGreaterThan(0)
    lab().restore()
    expect(lab().live).toEqual(original)
    expect(lab().past).toEqual([])
    expect(lab().playing).toBe(false)
  })
})

describe('playback and history', () => {
  beforeEach(() => lab().navigate('singly'))

  it('selects exact snapshots in either direction and commits once at the end', () => {
    const { live, trace } = lab()
    const snapshots = structuredClone(trace.steps)
    const end = trace.steps.length - 1
    lab().seek(-3)
    expect(lab().cursor).toBe(0)
    for (const i of [1, 2, 5, end - 1, 3, 1, 0, end - 2]) {
      lab().seek(i)
      expect(lab().trace.steps[lab().cursor]).toEqual(snapshots[i])
      expect(lab().live).toEqual(live)
      expect(lab().committed).toBe(false)
    }
    lab().seek(end + 5, true)
    expect(lab().cursor).toBe(end)
    expect(lab().playing).toBe(false)
    const after = lab().live
    expect(values(after)).toEqual([10, 20, 30, 40])
    lab().seek(3)
    expect(lab().live).toEqual(after)
    expect(lab().trace.steps[lab().cursor]).toEqual(snapshots[3])
    finish()
    lab().toggle(true)
    expect(lab().playing).toBe(true)
    expect(lab().cursor).toBe(0)
    finish()
    expect(lab().live).toEqual(after)
    expect(lab().history).toHaveLength(1)
    expect(lab().past).toHaveLength(1)
  })

  it('pauses, ignores competing edits and safely cancels a half-finished insertion', () => {
    const { entry, live } = lab()
    lab().toggle()
    lab().seek(8, true)
    lab().change('clear')
    expect(lab().entry).toBe(entry)
    lab().toggle()
    expect(lab().playing).toBe(false)
    expect(lab().cursor).toBe(8)
    lab().toggle()
    expect(lab().playing).toBe(true)
    lab().reset()
    expect(lab()).toMatchObject({ playing: false, cursor: 0, committed: false, history: [], live })
    lab().change('reverse')
    finish()
    expect(values(lab().live)).toEqual([40, 20, 10])
  })

  it('undoes and redoes multiple edits, preserving IDs and invalidating an abandoned branch', () => {
    const original = lab().live
    finish()
    const first = lab().live
    lab().change('deleteFirst')
    finish()
    const second = lab().live
    lab().undo()
    expect(lab().live).toEqual(first)
    lab().undo()
    expect(lab().live).toEqual(original)
    lab().undo(true)
    expect(lab().live).toEqual(first)
    lab().undo(true)
    expect(lab().live).toEqual(second)
    lab().undo()
    lab().change('display')
    finish()
    expect(lab().future).toHaveLength(1)
    lab().change('reverse')
    finish()
    expect(lab().future).toEqual([])
    lab().undo(true)
    expect(values(lab().live)).toEqual([40, 30, 20, 10])
  })

  it('replays a previous lesson without writing into the current structure or undo stack', () => {
    finish()
    const old = lab().history[0]
    lab().navigate('stack')
    finish()
    const { live, history, past, done } = lab()
    lab().reviewEntry(old)
    expect(lab().review).toBe(true)
    expect(lab().trace.steps[0].state).toEqual(old.initial)
    finish()
    expect(lab()).toMatchObject({ live, history, past, done })
    lab().reset()
    expect(lab().review).toBe(false)
    expect(lab().trace.steps[0].state).toEqual(live)
  })

  it('rejects a malformed field, recovers on correction, and keeps out-of-bounds results out of undo', () => {
    const { entry, live } = lab()
    lab().change('insert', { ...entry.fields, index: '1.5' })
    expect(lab().error).toBeTruthy()
    lab().toggle()
    finish()
    expect(lab()).toMatchObject({ playing: false, live, history: [] })
    lab().change('insert', { ...entry.fields, index: '-1' })
    expect(lab().error).toBe('')
    finish()
    expect(lab().trace.steps.at(-1)?.status).toBe('error')
    expect(lab()).toMatchObject({ live, past: [], done: [] })
    lab().change('insert', { ...entry.fields, index: '0', value: '-10' })
    finish()
    expect(values(lab().live)).toEqual([-10, 10, 20, 40])
  })

  it('handles a full custom list without starting an unsupported insertion', () => {
    const full = seed(
      'singly',
      Array.from({ length: 16 }, (_, i) => i),
    )
    lab().configure(full)
    expect(lab().trace.steps[0].state).toEqual(full)
    lab().change('insertLast')
    expect(lab().error).toBeTruthy()
    lab().change('deleteLast')
    finish()
    expect(lab().live.size).toBe(15)
  })

  it('asks a pointer prediction before playback, then pauses on opening a panel', () => {
    lab().pref({ predict: true })
    lab().toggle()
    expect(lab()).toMatchObject({ modal: 'prediction', playing: false, cursor: 0 })
    expect(prediction(lab().entry, lab().trace).answer).toContain('40')
    lab().open(null)
    lab().toggle(false, true)
    expect(lab().playing).toBe(true)
    lab().open('settings')
    expect(lab().playing).toBe(false)
  })

  it('persists settings and deduplicated progress while tolerating unavailable storage', () => {
    expect(speeds).toEqual([0.25, 0.5, 1, 1.5, 2, 4])
    lab().pref({ light: true, speed: 4, reduced: true })
    expect(localStorage.setItem).toHaveBeenCalledWith('ds.preferences', JSON.stringify(lab().prefs))
    finish()
    expect(localStorage.setItem).toHaveBeenCalledWith('ds.done', JSON.stringify(['singly']))
    vi.mocked(localStorage.setItem).mockImplementation(() => {
      throw Error('Storage disabled')
    })
    lab().pref({ speed: 0.25 })
    lab().change('display')
    finish()
    expect(lab().done).toEqual(['singly'])
    expect(lab().prefs.speed).toBe(0.25)
  })
})

it.each(['int', 'float', 'double', 'char', 'string'] as DataType[])(
  'supports %s template examples and rejects invalid values',
  (type) => {
    lab().navigate('templates', undefined, type)
    expect(lab().live.type).toBe(type)
    for (const action of actions('array')) {
      lab().change(action)
      expect(lab().error).toBe('')
      expect(lab().trace.steps.at(-1)?.status).toBe('success')
    }
    const bad = { int: '2147483648', float: '1e100', double: 'NaN', char: 'ab', string: '' }
    const s = example('array', type)
    expect(() => parseRequest(s, 'insert', { ...fieldsFor(s, 'insert'), value: bad[type] })).toThrow()
  },
)

it('maps shortcuts to real zero-based positions and validates list and queue inputs', () => {
  const s = example('singly')
  for (const [action, expected] of Object.entries({
    insertFirst: 0,
    insertLast: 3,
    deleteFirst: 0,
    deleteLast: 2,
  })) {
    expect(preview(s, 'singly', action as Action).entry.req.index).toBe(expected)
  }
  const q = example('priority')
  const f = fieldsFor(q, 'create')
  expect(parseRequest(q, 'create', { ...f, values: '-4@3, 1@-2' })).toMatchObject({
    values: [-4, 1],
    priorities: [3, -2],
  })
  expect(() => parseRequest(q, 'create', { ...f, values: '4@x' })).toThrow()
  expect(() => parseRequest(q, 'create', { ...f, capacity: '1', values: '1,2' })).toThrow()
  expect(() => parseRequest(s, 'create', { ...f, values: '1,,2' })).toThrow()
})
