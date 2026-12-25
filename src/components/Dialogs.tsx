import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Search, X, Play, Keyboard, History } from 'lucide-react'
import { useLab, speeds, type Modal } from '../store'
import {
  lessons,
  byId,
  chapters,
  actions,
  actionLabel,
  describe,
  fieldsFor,
  parseRequest,
} from '../lessons'
import { result, run } from '../engine/run'
import { isGraph } from '../engine/model'
import { graphHint } from '../engine/graphData'
import { Code, Guide } from './Inspector'
import { Compare, Practice, Prediction } from './Activities'
import { OperationFields } from './Controls'
import { IconButton, Shortcut, Select } from './UI'

function TopicSearch({ current = false }: { current?: boolean }) {
  const { navigate, lesson, open, change } = useLab()
  const [query, set] = useState('')
  const terms = query.trim().toLowerCase().split(/\s+/)
  const match = (str: string) => terms.every((t) => str.toLowerCase().includes(t))
  const items = current
    ? actions(lesson.kind)
        .filter((a) => match(a + ' ' + actionLabel(a, lesson.kind)))
        .map((a) => ({
          title: actionLabel(a, lesson.kind),
          group: lesson.name,
          go: () => {
            open(null)
            change(a)
          },
        }))
    : lessons.flatMap((l) => {
        const chapter = chapters[l.chapter].name
        const name = chapter + ' ' + l.name
        const guide = match(name + ' ' + l.summary + ' ' + l.idea + ' ' + l.caution)
          ? [{ title: l.name, group: chapter, go: () => navigate(l.id) }]
          : []
        const ops = query.trim()
          ? actions(l.kind)
              .filter((a) => match(name + ' ' + a + ' ' + actionLabel(a, l.kind)) && !match(name))
              .map((a) => ({
                title: actionLabel(a, l.kind),
                group: l.name,
                go: () => navigate(l.id, a),
              }))
          : []
        return [...guide, ...ops]
      })
  return (
    <div className="finder">
      <label>
        <Search size={17} />
        <input
          autoFocus
          aria-label="Search topics and operations"
          placeholder="Search topics and operations…"
          value={query}
          onChange={(e) => set(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') items[0]?.go()
          }}
        />
      </label>
      <div className="results">
        {items.map(({ title, group, go }) => (
          <button key={title + group} className="choice" onClick={go}>
            <span>
              {title}
              <small>{group}</small>
            </span>
            <ArrowRight size={16} />
          </button>
        ))}
        {!items.length && <p>No matching lessons. Try “insert”, “stack” or “pointer”.</p>}
      </div>
    </div>
  )
}
function Settings() {
  const { prefs, pref, open } = useLab()
  return (
    <div className="settings">
      {(
        [
          ['light', 'Light theme'],
          ['addresses', 'Show simulated addresses'],
          ['reduced', 'Reduce motion'],
          ['predict', 'Ask for predictions before playback'],
        ] as const
      ).map(([key, name]) => (
        <button
          key={key}
          role="switch"
          aria-checked={prefs[key]}
          onClick={() => pref({ [key]: !prefs[key] })}
        >
          {name}
          <i />
        </button>
      ))}
      <div>
        Animation speed
        <Select
          label="Playback speed"
          value={prefs.speed}
          onChange={(e) => pref({ speed: +e.target.value })}
        >
          {speeds.map((n) => (
            <option key={n} value={n}>
              {n}x
            </option>
          ))}
        </Select>
      </div>
      <button onClick={() => open('shortcuts')}>
        Keyboard shortcuts
        <Keyboard size={18} />
      </button>
    </div>
  )
}
function Shortcuts() {
  return (
    <div className="settings">
      {[
        ['Space', 'Play or pause'],
        ['← / →', 'Previous or next step'],
        ['R', 'Replay'],
        ['F', 'Toggle fullscreen'],
        ['Ctrl K', 'Search topics'],
        ['Esc', 'Close dialog or exit fullscreen'],
        ['Ctrl Z', 'Undo operation'],
        ['Ctrl Y', 'Redo operation'],
      ].map(([key, desc]) => (
        <div key={key}>
          {desc}
          <Shortcut>{key}</Shortcut>
        </div>
      ))}
    </div>
  )
}
function Log() {
  const { history, reviewEntry } = useLab()
  if (!history.length)
    return (
      <div className="empty">
        <History />
        <h3>No operations yet</h3>
        <p>Finish an operation to save its steps for replay in this session.</p>
      </div>
    )
  return (
    <div className="choices">
      {history.map((e, i) => (
        <button className="choice" key={i} onClick={() => reviewEntry(e)}>
          <span>
            {isGraph(e.initial.kind)
              ? e.req.op === 'create'
                ? 'Create graph ' + e.fields.values
                : actionLabel(e.action, e.initial.kind) +
                  [e.req.value, e.req.to, e.req.weight]
                    .filter((x) => x !== undefined)
                    .map((x) => ' · ' + x)
                    .join('')
              : describe(e.req)}
            <small>
              {byId(e.lesson).name}
              {e.failure && <span className="error"> · {e.failure}</span>}
            </small>
          </span>
          <Play size={17} />
        </button>
      ))}
    </div>
  )
}
function Setup() {
  const { live, configure } = useLab()
  const [fields, set] = useState(() => fieldsFor(live, 'create'))
  const [issue, warn] = useState('')
  return (
    <form
      className="setup"
      onSubmit={(event) => {
        event.preventDefault()
        try {
          const req = parseRequest(live, 'create', fields)
          const trace = run(live, req)
          if (trace.steps.at(-1)!.status === 'error') return warn(trace.steps.at(-1)!.text)
          configure(result(trace))
        } catch (e) {
          warn((e as Error).message)
        }
      }}
    >
      {isGraph(live.kind) ? (
        <p>{graphHint(live.kind)} This starts a new undo history.</p>
      ) : (
        <p>
          Enter{' '}
          {live.kind === 'bst'
            ? 'unique keys in insertion order'
            : live.kind === 'binary'
              ? 'level-order values (use null for a missing child)'
              : live.kind === 'priority'
                ? 'value@priority pairs in arrival order'
                : 'values'}{' '}
          separated by commas. Leave the list blank to start empty. This starts a new undo history.
        </p>
      )}
      <OperationFields action="create" kind={live.kind} fields={fields} onChange={set} />
      {issue && (
        <p role="alert" className="error">
          {issue}
        </p>
      )}
      <button type="submit" className="primary">
        Set starting data
        <ArrowRight size={16} />
      </button>
    </form>
  )
}
const titles: Record<NonNullable<Modal>, string> = {
  operations: 'Choose an operation',
  setup: 'Edit starting data',
  search: 'Find a lesson',
  practice: 'Practice',
  settings: 'Settings',
  prediction: 'Make a prediction',
  compare: 'Compare structures',
  history: 'Operation history',
  code: 'C++17 source',
  shortcuts: 'Keyboard shortcuts',
  guide: 'Lesson guide',
}
export function Dialogs() {
  const { modal, open, lesson } = useLab()
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!modal) return
    const el = ref.current!
    el.showModal()
    el.querySelector<HTMLInputElement>('input:not([type=range])')?.focus()
    return () => el.close()
  }, [modal])
  if (!modal) return null
  return (
    <dialog
      ref={ref}
      className={'dialog ' + modal + '-modal'}
      aria-labelledby="dialog-title"
      onCancel={(e) => {
        e.preventDefault()
        open(null)
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) open(null)
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-heading">
          <h2 id="dialog-title">{modal === 'guide' ? lesson.name : titles[modal]}</h2>
          <IconButton icon={X} label="Close" onClick={() => open(null)} />
        </div>
        {modal === 'search' && <TopicSearch />}
        {modal === 'operations' && <TopicSearch current />}
        {modal === 'settings' && <Settings />}
        {modal === 'shortcuts' && <Shortcuts />}
        {modal === 'history' && <Log />}
        {modal === 'code' && <Code expanded />}
        {modal === 'guide' && <Guide />}
        {modal === 'setup' && <Setup />}
        {modal === 'compare' && <Compare />}
        {modal === 'prediction' && <Prediction />}
        {modal === 'practice' && <Practice />}
      </div>
    </dialog>
  )
}
