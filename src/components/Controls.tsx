import { useEffect, type CSSProperties } from 'react'
import {
  Play,
  Pause,
  StepForward,
  StepBack,
  RotateCcw,
  RotateCw,
  Undo2,
  Redo2,
  Dices,
  ListPlus,
  Trash2,
  RefreshCcw,
  History,
  CircleAlert,
  Terminal,
} from 'lucide-react'
import { bytes, isArray, isLinked, isStack, isTree, type DataType } from '../engine/model'
import { seed } from '../engine/run'
import { isGraph } from '../engine/model'
import { vertexOps, pairOps, graphHint } from '../engine/graphData'
import { switchOrder } from '../engine/queues'
import { actions, actionLabel, needsIndex, needsValue, type Action, type Fields } from '../lessons'
import { useLab, randomExample, speeds } from '../store'
import { IconButton, Select } from './UI'

export function OperationFields({
  kind,
  action,
  fields,
  onChange,
  disabled = false,
}: {
  kind: ReturnType<typeof useLab.getState>['live']['kind']
  action: Action
  fields: Fields
  onChange: (f: Fields) => void
  disabled?: boolean
}) {
  const field = (key: keyof Fields, label: string) => (
    <label className={'field ' + key}>
      <span>{label}</span>
      <input
        autoComplete="off"
        aria-label={label}
        value={fields[key] ?? ''}
        disabled={disabled}
        placeholder={
          key === 'values'
            ? isGraph(kind)
              ? 'A, B, C'
              : kind === 'priority'
                ? '10@2, 20@1'
                : '10, 20, 40'
            : undefined
        }
        inputMode={['index', 'capacity', 'priority'].includes(key) ? 'numeric' : 'text'}
        onChange={(e) => onChange({ ...fields, [key]: e.currentTarget.value })}
      />
    </label>
  )
  if (isGraph(kind))
    return (
      <>
        {action === 'create' && field('values', 'Graph')}
        {vertexOps.includes(action) && field('value', 'Vertex')}
        {pairOps.includes(action) && (
          <>
            {field('value', 'From')}
            {field('target', 'To')}
          </>
        )}
        {kind === 'weighted' && action === 'addEdge' && field('priority', 'Weight')}
      </>
    )
  return (
    <>
      {action === 'create' && field('values', 'Values')}
      {needsValue(action) && field('value', 'Value')}
      {needsIndex(action) && field('index', 'Index')}
      {kind === 'priority' &&
        (action === 'enqueue' || action === 'changePriority') &&
        field('priority', 'Priority')}
      {(action === 'resize' || (action === 'create' && !isLinked(kind))) &&
        field('capacity', 'Capacity')}
    </>
  )
}
export function Toolbar() {
  const {
    entry: { fields, action },
    lesson,
    live,
    error,
    playing,
    change,
    toggle,
    configure,
    review,
    playground,
    open,
    restore,
    navigate,
    pref,
    prefs,
    committed,
  } = useLab()
  const k = live.kind
  if (review) return null
  function submit() {
    if (playing || error) return
    if (committed) {
      change(action, fields)
      if (useLab.getState().error) return
    }
    toggle(useLab.getState().cursor !== 0)
  }
  const switchPriority = () => {
    configure(switchOrder(live), '', action)
    if (!error && action !== 'create') change(action, fields)
  }
  const changeStack = (target: string) => {
    if (target === k) return
    navigate(target === 'stack' ? 'stack' : 'linked-stack')
    configure(
      seed(
        target === 'stack' ? 'stack' : 'linkedStack',
        live.slots.flatMap((x) => (x ? [x.value] : [])),
        Math.max(live.capacity, live.size),
      ),
      undefined,
      action === 'isFull' ? 'size' : action,
    )
  }
  return (
    <>
      <form
        className="operation"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <Select
          label="Operation"
          className="op-select"
          value={action}
          disabled={playing}
          onChange={(e) => change(e.target.value as Action)}
        >
          {actions(k).map((a) => (
            <option key={a} value={a}>
              {actionLabel(a, k)}
            </option>
          ))}
        </Select>
        <OperationFields
          kind={k}
          action={action}
          fields={fields}
          disabled={playing}
          onChange={(f) => change(action, f)}
        />
        <button type="submit" className="primary run" disabled={playing || !!error}>
          <Play size={15} fill="currentColor" />
          Run
        </button>
      </form>
      {error && (
        <p className="form-note error" role="alert">
          <CircleAlert size={15} />
          {error}
        </p>
      )}
      {action === 'create' && k === 'priority' && (
        <p className="form-note">Use value@priority in arrival order, separated by commas.</p>
      )}
      {action === 'create' && isGraph(k) && !error && <p className="form-note">{graphHint(k)}</p>}
      {action === 'create' && isTree(k) && !error && (
        <p className="form-note">
          {k === 'bst'
            ? 'Enter unique keys in insertion order.'
            : 'Enter values in level order. Use null to skip a child.'}
        </p>
      )}
      {(isArray(k) || isTree(k) || k === 'priority' || isStack(k) || playground) && (
        <div className="extras">
          {(isArray(k) || isTree(k)) && (
            <>
              <span>Type</span>
              <Select
                label="Data type"
                value={live.type}
                disabled={playing}
                onChange={(e) => {
                  const tab = useLab.getState().tab
                  navigate(lesson.id, action, e.target.value as DataType)
                  useLab.setState({ tab })
                }}
              >
                {(isTree(k) ? ['int', 'char'] : ['int', 'float', 'double', 'char', 'string']).map(
                  (t) => (
                    <option key={t}>{t}</option>
                  ),
                )}
              </Select>
              <span title="Simulated sizes can vary by platform">
                {bytes[live.type]} {bytes[live.type] === 1 ? 'byte' : 'bytes'}
              </span>
            </>
          )}
          {isStack(k) && (
            <Select
              label="Stack implementation"
              value={k}
              disabled={playing}
              onChange={(e) => changeStack(e.target.value)}
            >
              <option value="stack">Array stack</option>
              <option value="linkedStack">Linked stack</option>
            </Select>
          )}
          {k === 'priority' && (
            <Select
              label="Priority direction"
              value={live.highFirst ? 'high' : 'low'}
              disabled={playing}
              onChange={switchPriority}
            >
              <option value="high">Larger first</option>
              <option value="low">Smaller first</option>
            </Select>
          )}
          {playground && (
            <>
              <button className="plain" disabled={playing} onClick={() => open('setup')}>
                <ListPlus size={16} />
                Edit data
              </button>
              <IconButton
                icon={Dices}
                label="Random values"
                disabled={playing}
                onClick={() => configure(randomExample(live))}
              />
              <IconButton
                icon={Trash2}
                label="Clear structure"
                disabled={playing}
                onClick={() => {
                  change('clear')
                  toggle()
                }}
              />
              <IconButton icon={RefreshCcw} label="Restore default example" onClick={restore} />
              <button
                className="plain predict-btn"
                aria-pressed={prefs.predict}
                onClick={() => pref({ predict: !prefs.predict })}
              >
                <Terminal size={16} />
                Predict
              </button>
            </>
          )}
        </div>
      )}
    </>
  )
}
export function usePlayback(
  cursor: number,
  playing: boolean,
  seek: (n: number, play?: boolean) => void,
) {
  const speed = useLab((s) => s.prefs.speed)
  useEffect(() => {
    if (!playing) return
    const id = window.setTimeout(() => seek(cursor + 1, true), 1600 / speed)
    return () => window.clearTimeout(id)
  }, [cursor, playing, seek, speed])
}
export interface TransportProps {
  cursor: number
  playing: boolean
  length: number
  seek: (n: number, p?: boolean) => void
  toggle: () => void
  replay: () => void
  reset: () => void
  compare?: boolean
}
export function Transport({
  cursor,
  playing,
  length,
  seek,
  toggle,
  replay,
  reset,
  compare,
}: TransportProps) {
  const { prefs, pref, open, undo, past, future, review, error } = useLab()
  const disabled = !compare && !!error
  const progress = (cursor / Math.max(1, length - 1)) * 100 + '%'
  return (
    <div className="transport">
      <div className="timeline">
        <span>
          Step <b>{cursor + 1}</b> <i>/</i> {length}
        </span>
        <input
          aria-label="Timeline"
          type="range"
          min={1}
          max={Math.max(1, length)}
          step={1}
          value={cursor + 1}
          style={{ '--progress': progress } as CSSProperties}
          onChange={(e) => seek(+e.target.value - 1)}
          disabled={disabled}
        />
        <Select
          label="Animation speed"
          value={prefs.speed}
          className="speed"
          onChange={(e) => pref({ speed: Number(e.target.value) })}
        >
          {speeds.map((n) => (
            <option key={n} value={n}>
              {n}x
            </option>
          ))}
        </Select>
      </div>
      <div className="controller">
        {!compare && !review && (
          <div className="undo-group">
            <IconButton
              icon={Undo2}
              label="Undo (Ctrl Z)"
              disabled={!past.length}
              onClick={() => undo()}
            />
            <IconButton
              icon={Redo2}
              label="Redo (Ctrl Y)"
              disabled={!future.length}
              onClick={() => undo(true)}
            />
          </div>
        )}
        <div className="play-buttons">
          <IconButton icon={RotateCcw} size={17} label="Reset" onClick={reset} />
          <IconButton
            icon={StepBack}
            size={20}
            label="Previous step"
            disabled={!cursor || disabled}
            onClick={() => seek(cursor - 1)}
          />
          <button
            type="button"
            title={playing ? 'Pause (Space)' : 'Play (Space)'}
            aria-label={playing ? 'Pause' : 'Play'}
            disabled={disabled}
            className="play"
            onClick={toggle}
          >
            {playing ? (
              <Pause size={20} fill="currentColor" />
            ) : (
              <Play size={20} fill="currentColor" />
            )}
          </button>
          <IconButton
            icon={StepForward}
            size={20}
            label="Next step"
            disabled={cursor === length - 1 || disabled}
            onClick={() => seek(cursor + 1)}
          />
          <IconButton
            icon={RotateCw}
            size={17}
            label="Replay (R)"
            disabled={disabled}
            onClick={replay}
          />
        </div>
        {!compare && (
          <button
            className="plain history-button"
            title="Operation history"
            aria-label="Operation history"
            onClick={() => open('history')}
          >
            <History size={17} />
            <span>History</span>
          </button>
        )}
      </div>
    </div>
  )
}
export function Playback() {
  const { cursor, playing, trace, seek, toggle, reset } = useLab()
  usePlayback(cursor, playing, seek)
  return (
    <Transport
      cursor={cursor}
      playing={playing}
      length={trace.steps.length}
      seek={seek}
      toggle={() => toggle()}
      replay={() => toggle(true)}
      reset={reset}
    />
  )
}
