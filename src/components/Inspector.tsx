import { useEffect, useRef, useState, type CSSProperties } from 'react'
import {
  Braces,
  Check,
  CodeXml,
  Copy,
  Expand,
  Lightbulb,
  MemoryStick,
  Network,
  ChartNoAxesCombined,
  BookOpen,
  Box,
  ArrowRight,
  AlertTriangle,
} from 'lucide-react'
import {
  addr,
  bytes,
  hex,
  isArray,
  isLinked,
  isList,
  isQueue,
  isStack,
  isTree,
  type State,
  type Step,
  type Vars,
} from '../engine/model'
import { byId } from '../lessons'
import { isGraph } from '../engine/model'
import { GraphMemory } from '../visuals/Graphs'
import { useLab, type Tab } from '../store'
import { IconButton, Select } from './UI'
const tips: Record<string, string> = {
  '*': 'Declares a pointer, dereferences a pointer, or multiplies numbers.',
  '&': 'Takes an address, or declares a reference in a type.',
  '->': 'Access a field or method through a pointer.',
  nullptr: 'A pointer that points to no object.',
  new: 'Allocate storage and construct an object.',
  delete: 'Destroy an object and free its storage.',
  template: 'Define a function or class with generic parameters.',
}
function tokenClass(s: string) {
  if (s.startsWith('//')) return 'comment'
  if (/^(bool|char|int|string|double|void|auto|Node|float|long|T|Item|size_t|std)$/.test(s))
    return 'type'
  if (
    /^(if|for|while|return|else|const|class|delete|new|template|struct|using|private|public|break|include|typename|throw|try|catch)$/.test(
      s,
    )
  )
    return 'keyword'
  if (/^(\d+|true|false|nullptr)$/.test(s)) return 'number'
  if (/^["']/.test(s)) return 'string'
  return 'normal'
}
function Syntax({ line }: { line: string }) {
  return (
    <>
      {line
        .split(/(\/\/.*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|->|\*|&|\b\w+\b)/g)
        .map((part, i) => (
          <span key={i} className={'tok-' + tokenClass(part)} title={tips[part]}>
            {part}
          </span>
        ))}
    </>
  )
}
export function Code({
  expanded = false,
  compact = false,
}: {
  expanded?: boolean
  compact?: boolean
}) {
  const { trace, cursor, open } = useLab()
  const full = useLab((s) => s.fullCode) && !compact
  const setFull = (fullCode: boolean) => useLab.setState({ fullCode })
  const [copied, copy] = useState(false)
  const code = full ? trace.fullCode : trace.code
  const offset = full
    ? trace.fullCode.slice(0, Math.max(0, trace.fullCode.indexOf(trace.code))).split('\n').length -
      1
    : 0
  const line = trace.steps[cursor].line + offset
  const container = useRef<HTMLDivElement>(null)
  const active = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = container.current,
      row = active.current
    if (!el || !row) return
    el.scrollTop = row.offsetTop - el.clientHeight * 0.38
    el.scrollLeft = 0
  }, [line, code, compact])
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code)
    } catch {
      const textarea = document.createElement('textarea')
      textarea.value = code
      container.current?.append(textarea)
      textarea.select()
      const ok = document.execCommand('copy')
      textarea.remove()
      if (!ok) return
    }
    copy(true)
    setTimeout(() => copy(false), 1400)
  }
  return (
    <section className={'code-section ' + (expanded ? 'expanded ' : compact ? 'compact ' : '')}>
      <div className="panel-label">
        {compact ? (
          <>
            <CodeXml size={17} />
            <h3>C++ Code</h3>
          </>
        ) : (
          <Select
            label="Code view"
            value={full ? 'full' : 'method'}
            onChange={(e) => setFull(e.target.value === 'full')}
          >
            <option value="method">Operation</option>
            <option value="full">Full implementation</option>
          </Select>
        )}
        <div className="ml-auto flex items-center">
          <IconButton
            label={copied ? 'Copied' : 'Copy code'}
            icon={copied ? Check : Copy}
            size={15}
            onClick={handleCopy}
          />
          {!expanded && (
            <IconButton
              label="Expand code"
              icon={Expand}
              size={15}
              onClick={() => {
                if (compact) setFull(false)
                open('code')
              }}
            />
          )}
        </div>
      </div>
      <div ref={container} className="code-scroll" tabIndex={0} aria-label="C++17 source">
        <pre>
          {code.split('\n').map((text, i) => (
            <div
              className={'line ' + (i + 1 === line ? 'active' : '')}
              key={i}
              ref={i + 1 === line ? active : undefined}
            >
              <span className="line-no">{i + 1}</span>
              <span className="source">
                <Syntax line={expanded ? text : text.replace(/^  /, '')} />
              </span>
            </div>
          ))}
        </pre>
      </div>
    </section>
  )
}
export function variables(step: Step): Vars {
  const s = step.state,
    k = s.kind
  const extra: Vars = {}
  if (isTree(k)) {
    extra.root = addr(s.root)
    const current = s.slots.find((n) => n && addr(n.id) === step.vars?.current)
    if (current) {
      extra.degree = Number(!!current.left) + Number(!!current.right)
      let depth = 0
      let id = current.id
      while (id !== s.root) {
        const parent = s.slots.find((n) => n?.left === id || n?.right === id)
        if (!parent) break
        id = parent.id
        depth++
      }
      extra.depth = depth
    }
  }
  if (isList(k)) {
    extra.head = addr(s.head)
    extra.tail = addr(s.tail)
  }
  if (isStack(k)) extra.top = k === 'stack' ? s.top : addr(s.top)
  if (isQueue(k)) {
    extra.front = s.front
    extra.rear = s.rear
  }
  if (isGraph(k)) {
    extra.vertices = s.size
    extra.edges = s.edges!.length
  } else extra.size = s.size
  if (!isLinked(k)) extra.capacity = s.capacity
  return { ...extra, ...step.vars }
}
function Variables({ step, prev }: { step: Step; prev?: Step }) {
  const all = variables(step),
    before = prev ? variables(prev) : {}
  return (
    <section className="variables">
      <div className="panel-label">
        <Braces size={16} />
        <h3>Variables</h3>
      </div>
      <div className="var-grid">
        {Object.entries(all).map(([key, val]) => (
          <div
            title={key + ' = ' + (val ?? 'nullptr')}
            key={key}
            className={prev && before[key] !== val ? 'changed' : ''}
          >
            <code>{key}</code>
            <b className={String(val).startsWith('0x') || val === 'nullptr' ? 'ptr' : ''}>
              {String(val ?? 'nullptr')}
            </b>
          </div>
        ))}
      </div>
    </section>
  )
}
export function Narrative({
  step,
  cursor,
  length,
}: {
  step: Step
  cursor: number
  length: number
}) {
  const { open, review, playground } = useLab()
  return (
    <div className={'narrative ' + step.status} aria-live="polite">
      <div className="step-line">
        <span className="step-tag">
          <i />
          {step.status === 'success'
            ? 'Complete'
            : step.status === 'error'
              ? 'Check failed'
              : `Step ${cursor + 1} of ${length}`}
        </span>
        {!playground && !review && (
          <button className="plain guide-link" onClick={() => open('guide')}>
            <BookOpen size={14} />
            Guide
          </button>
        )}
      </div>
      <h2>{step.title}</h2>
      <p>
        {step.text
          .split(/(\b(?:\d+|index \d+|0x[A-F0-9]+|nullptr|current->next|newNode|head|tail)\b)/g)
          .map((x, i) => (i % 2 ? <code key={i}>{x}</code> : x))}
      </p>
      {step.calc && <p className="calculation">{step.calc}</p>}
    </div>
  )
}
function Complexity() {
  const { trace, cursor, open } = useLab()
  const { cost } = trace,
    counts = trace.steps[cursor].counts
  const rows = [
    ['Comparisons', counts.comparisons],
    ['Traversals', counts.traversals],
    ['Element shifts', counts.shifts],
    ['Pointer updates', counts.pointers],
    ['Allocations', counts.allocations],
  ] as const
  return (
    <div className="reading">
      <h3>
        <ChartNoAxesCombined />
        Time & space
      </h3>
      <dl>
        {[
          ['Best case', cost.best],
          ['Average case', cost.average],
          ['Worst case', cost.worst],
          ['Auxiliary space', cost.space],
        ].map(([name, c]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{c}</dd>
          </div>
        ))}
      </dl>
      <p>{cost.why}</p>
      <h3>Live counters</h3>
      <dl>
        {rows.map(([name, n]) => (
          <div key={name}>
            <dt>{name}</dt>
            <div className="bar">
              <i
                style={
                  {
                    width: (n / Math.max(1, ...Object.values(counts))) * 100 + '%',
                  } as CSSProperties
                }
              />
            </div>
            <dd>{n}</dd>
          </div>
        ))}
      </dl>
      <button className="secondary" onClick={() => open('compare')}>
        Compare structures
        <ArrowRight size={15} />
      </button>
    </div>
  )
}
function MemoryRows({
  step,
  base,
  slots,
  released,
}: {
  step: Step
  base: number
  slots: State['slots']
  released?: boolean
}) {
  const s = step.state
  const [hover, setHover] = useState('')
  const linked = isLinked(s.kind)
  const ref = (address: string) => (
    <button
      className="memory-pointer"
      onFocus={() => setHover(address)}
      onBlur={() => setHover('')}
      onMouseEnter={() => setHover(address)}
      onMouseLeave={() => setHover('')}
    >
      {address}
    </button>
  )
  return (
    <div className="memory-rows">
      {linked && (
        <div className="pointers">
          {Object.entries(variables(step)).map(([k, v]) =>
            typeof v === 'string' && v.startsWith('0x') ? (
              <span key={k}>
                {k} {ref(v)}
              </span>
            ) : null,
          )}
        </div>
      )}
      {slots.map((item, i) => {
        const address =
          linked && item
            ? addr(item.id)
            : hex(base + i * (s.kind === 'priority' ? 12 : bytes[s.type]))
        return (
          <div
            key={address}
            className={
              'memory-row ' +
              (address === hover || (item && step.focus?.includes(item.id)) ? 'highlight ' : '') +
              (released ? 'released' : '')
            }
          >
            <code>{address}</code>
            <span>{linked ? 'data' : '[' + i + ']'}</span>
            <strong>{released ? 'Released' : item ? item.value : 'Empty'}</strong>
            {linked && item && (
              <div className="pointers">
                {'prev' in item && <span>prev {ref(addr(item.prev))}</span>}
                {isTree(s.kind) ? (
                  <>
                    <span>left {ref(addr(item.left))}</span>
                    <span>right {ref(addr(item.right))}</span>
                  </>
                ) : (
                  <span>next {ref(addr(item.next))}</span>
                )}
              </div>
            )}
            {item?.priority !== undefined && (
              <small>
                Priority {item.priority} · Arrival {item.order}
              </small>
            )}
          </div>
        )
      })}
      {!slots.length && <p>No live allocations</p>}
    </div>
  )
}
function Memory({ step }: { step: Step }) {
  if (isGraph(step.state.kind)) return <GraphMemory step={step} />
  const s = step.state,
    linked = isLinked(s.kind),
    heap = linked || s.kind === 'dynamic'
  const slots = [...s.slots]
  if (
    linked &&
    step.floating &&
    step.floating.next !== undefined &&
    !slots.some((x) => x?.id === step.floating!.id)
  )
    slots.push(step.floating)
  const vars = Object.entries(variables(step))
  return (
    <div className="reading">
      <h3>
        <MemoryStick />
        Simulated memory
      </h3>
      <p>
        {linked
          ? 'Heap nodes have independent addresses. Hover or focus a pointer to locate its target.'
          : 'Adjacent elements occupy consecutive addresses.'}
      </p>
      {isArray(s.kind) && (
        <>
          <div className="formula">
            Address = BaseAddress + (Index × sizeof(DataType))
            <br />
            <b>
              {hex(s.base)} + i × {bytes[s.type]} bytes
            </b>
          </div>
          <p>
            Type sizes depend on the platform.{' '}
            {s.type === 'string'
              ? 'Each simulated string object takes 32 bytes. Its characters can occupy separate heap storage.'
              : ''}
          </p>
        </>
      )}
      <h3>
        <Network />
        {heap ? 'Heap allocations' : 'Array on the call stack'}
      </h3>
      <MemoryRows
        step={step}
        slots={slots}
        base={s.base}
        released={step.released?.includes(hex(s.base))}
      />
      {step.buffer && (
        <>
          <h3>New heap buffer</h3>
          <MemoryRows step={step} {...step.buffer} />
        </>
      )}
      {step.released?.map((address) => (
        <p key={address} className="released">
          {address} released
        </p>
      ))}
      <h3>
        <Box />
        Call stack
      </h3>
      <p>
        The function’s local variables and structure fields live here. The stack data structure is a
        separate object.
      </p>
      <dl>
        {vars.map(([name, val], i) => (
          <div key={name}>
            <code>{hex(0x7ff0 - i * 8)}</code>
            <dt>{name}</dt>
            <dd>{String(val ?? 'nullptr')}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
export function Inspector() {
  const { tab, trace, cursor } = useLab()
  const step = trace.steps[cursor]
  return (
    <aside className="inspector panel" aria-label="Lesson details">
      <div className="tabs">
        {(['Explanation', 'C++ Code', 'Complexity', 'Memory'] as Tab[]).map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => useLab.setState({ tab: t })}>
            {t}
          </button>
        ))}
      </div>
      <div className={'inspector-body ' + (tab === 'C++ Code' ? 'code-tab' : '')} key={tab}>
        {tab === 'Explanation' && (
          <Narrative step={step} cursor={cursor} length={trace.steps.length} />
        )}
        {(tab === 'Explanation' || tab === 'C++ Code') && (
          <>
            <Code compact={tab === 'Explanation'} />
            <Variables step={step} prev={trace.steps[cursor - 1]} />
          </>
        )}
        {tab === 'Memory' && <Memory step={step} />}
        {tab === 'Complexity' && <Complexity />}
      </div>
    </aside>
  )
}
export function Guide() {
  const { entry } = useLab()
  const l = byId(entry.lesson)
  return (
    <div className="reading guide">
      <p>{l.summary}</p>
      <h3>
        <BookOpen />
        How it works
      </h3>
      <p>{l.idea}</p>
      <h3>
        <Lightbulb />
        Think of it this way
      </h3>
      <p>{l.analogy}</p>
      <h3>
        <AlertTriangle />
        Common mistake
      </h3>
      <p>{l.caution}</p>
      {isList(l.kind) && (
        <p>
          Each node stores data and an address in separate fields. A pointer holds an address. In
          C++, <code>current-&gt;next</code> reads the next field in the node that current points
          to.
        </p>
      )}
      <button className="primary" onClick={() => useLab.getState().open(null)}>
        Try it
        <ArrowRight size={16} />
      </button>
    </div>
  )
}
