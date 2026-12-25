import { useEffect, useId, useRef, useState, type CSSProperties } from 'react'
import { Minus, Plus, Scan, Box, CircleAlert } from 'lucide-react'
import { useReducedMotion, motion } from 'framer-motion'
import { isLinked, isList, isQueue, isStack, isTree, type Step } from '../engine/model'
import { TreeDrawing, treeDimensions } from '../visuals/Trees'
import { isGraph } from '../engine/model'
import { GraphDrawing, graphDimensions } from '../visuals/Graphs'
import { useLab, type Entry } from '../store'
import { ListDrawing, listDimensions } from '../visuals/Lists'
import { ArrayDrawing, arrayDimensions } from '../visuals/Arrays'
import { QueueDrawing, queueDimensions } from '../visuals/Queues'
import { Definitions } from '../visuals/shared'
import { IconButton } from './UI'

export function Canvas({
  step,
  entry,
  small = false,
}: {
  step: Step
  entry: Entry
  small?: boolean
}) {
  const { state: s } = step,
    k = s.kind
  const { addresses, reduced, speed } = useLab((s) => s.prefs)
  const [zoom, setZoom] = useState(1)
  const [fit, setFit] = useState(false)
  const marker = useId().replace(/[^a-zA-Z0-9]/g, '')
  const view = useRef<HTMLDivElement>(null)
  const system = useReducedMotion()
  const duration = system || reduced ? 0 : Math.min(0.65, 0.55 / speed)
  const graph = isGraph(k)
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const el = view.current
    if (!graph || !el) return
    const observer = new ResizeObserver(([e]) =>
      setNarrow(e.contentRect.width < 510 && e.contentRect.height > 230),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [graph])
  const p = { step, initial: entry.initial, req: entry.req, marker, addresses, duration, narrow }
  const list = isList(k)
  const tree = isTree(k)
  const { w, h } = (
    graph
      ? graphDimensions
      : tree
        ? treeDimensions
        : list
          ? listDimensions
          : isQueue(k)
            ? queueDimensions
            : arrayDimensions
  )(p)
  const Diagram = graph
    ? GraphDrawing
    : tree
      ? TreeDrawing
      : list
        ? ListDrawing
        : isQueue(k)
          ? QueueDrawing
          : ArrayDrawing
  const minW = fit || w < (tree ? 630 : 880) ? 0 : Math.round(w * (small ? 0.53 : 0.64))
  const minH =
    fit || h < (graph ? 680 : tree ? 530 : 520) ? 0 : Math.round(h * (small ? 0.48 : 0.6))
  const orig = useRef<{ x: number; y: number; left: number; top: number } | null>(null)
  useEffect(() => {
    const el = view.current
    if (!el) return
    el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
    el.scrollTop = tree && zoom === 1 ? 0 : (el.scrollHeight - el.clientHeight) / 2
  }, [zoom, fit, k])
  useEffect(() => {
    const el = view.current
    if (!el || orig.current || (!list && !tree) || zoom !== 1 || fit) return
    const id = step.focus?.at(-1) ?? (tree ? s.root : undefined)
    const pos = id && (tree ? treeDimensions(p) : listDimensions(p)).goal[id]
    if (tree && pos) {
      const scale = Math.min(el.scrollWidth / w, el.scrollHeight / h, 1.38)
      const x = el.scrollWidth / 2 + (pos.x - w / 2) * scale
      const y = el.scrollHeight / 2 + (pos.y - h / 2) * scale
      if (
        x - el.scrollLeft < 48 ||
        x - el.scrollLeft > el.clientWidth - 48 ||
        y - el.scrollTop < 45 ||
        y - el.scrollTop > el.clientHeight - 55
      )
        el.scrollTo({
          left: x - el.clientWidth / 2,
          top: y - el.clientHeight / 2,
          behavior: duration ? 'smooth' : 'auto',
        })
      return
    }
    if (pos && el.scrollWidth > el.clientWidth) {
      const x = (pos.x / w) * el.scrollWidth
      if (x - el.scrollLeft > el.clientWidth - 65 || x - el.scrollLeft < 65)
        el.scrollTo({ left: x - el.clientWidth / 2, behavior: duration ? 'smooth' : 'auto' })
    }
  }, [step, addresses, fit, zoom])
  const legends = [
    ['selected', graph ? 'Vertex' : list ? 'Data' : 'Value'],
    [
      'pointer',
      graph
        ? k === 'graph'
          ? 'Edge'
          : 'Directed edge'
        : tree
          ? 'Child link'
          : list
            ? k === 'doubly' || k === 'circularDoubly'
              ? 'Prev / next'
              : 'Next pointer'
            : isLinked(k)
              ? 'Link'
              : 'Pointer',
    ],
    ...((tree || graph) && step.visited?.length && step.tone !== 'deleted'
      ? [['inserted', 'Visited']]
      : step.tone === 'deleted'
        ? [['deleted', 'Removed']]
        : step.tone === 'examined'
          ? [['examined', 'Examining']]
          : step.tone === 'inserted' ||
              ['insert', 'push', 'enqueue', 'create', 'insertNode'].includes(entry.req.op)
            ? [['inserted', list || tree ? 'New node' : 'Inserted']]
            : []),
  ]
  const readout = step.status === 'error' || !!step.output?.length || !!step.calc
  return (
    <div
      className={
        'canvas ' +
        (graph && !small && ['matrix', 'display'].includes(entry.req.op) ? 'graph-panel ' : '') +
        (small ? 'small ' : '') +
        (step.status === 'error' ? 'failed ' : '') +
        ((tree && w < 630 && h < 530 && zoom === 1) ||
        isStack(k) ||
        k === 'circularQueue' ||
        step.buffer
          ? 'tall'
          : '')
      }
    >
      <div className="canvas-top">
        <div className="size-info" title={isLinked(k) ? 'Number of elements' : 'Size / capacity'}>
          <Box size={15} />
          <span>{graph ? 'V' : 'Size'}</span>
          <b>{s.size}</b>
          {graph && (
            <>
              <span>E</span>
              <b>{s.edges!.length}</b>
            </>
          )}
          {!isLinked(k) && (
            <>
              <span className="separator">/</span>
              <b>{s.capacity}</b>
            </>
          )}
        </div>
        {!small && addresses && k !== 'stack' && (
          <button
            className="sim-note"
            title="Open simulated memory"
            onClick={() => useLab.setState({ tab: 'Memory', full: false })}
          >
            Simulated addresses
          </button>
        )}
        <div className="zoom">
          <IconButton
            size={16}
            label="Zoom out"
            icon={Minus}
            disabled={zoom <= 0.55}
            onClick={() => setZoom((z) => z - 0.15)}
          />
          <span>{Math.round(zoom * 100)}%</span>
          <IconButton
            size={16}
            label="Zoom in"
            icon={Plus}
            disabled={zoom >= 2.35}
            onClick={() => setZoom((z) => z + 0.15)}
          />
          <i />
          <IconButton
            size={16}
            label="Fit to screen"
            icon={Scan}
            onClick={() => {
              setZoom(1)
              setFit(true)
            }}
          />
        </div>
      </div>
      <div
        className="viewport"
        ref={view}
        onPointerDown={(e) => {
          if (!view.current || e.pointerType === 'touch') return
          const el = view.current
          el.setPointerCapture(e.pointerId)
          orig.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop }
        }}
        onPointerMove={(e) => {
          if (!orig.current || !view.current) return
          view.current.scrollLeft = orig.current.left + orig.current.x - e.clientX
          view.current.scrollTop = orig.current.top + orig.current.y - e.clientY
        }}
        onLostPointerCapture={() => (orig.current = null)}
        onPointerUp={() => (orig.current = null)}
      >
        <div
          className="artboard"
          style={
            {
              width: Math.max(1, zoom) * 100 + '%',
              height: Math.max(1, zoom) * 100 + '%',
              minWidth: minW * zoom,
              minHeight: minH * zoom,
              '--diagram-width': Math.min(1, zoom) * 100 + '%',
              '--diagram-max-width': w * 1.38 * zoom + 'px',
              '--diagram-max-height': h * 1.38 * zoom + 'px',
            } as CSSProperties
          }
        >
          <motion.svg
            className="diagram"
            role="img"
            aria-label={step.title + '. ' + step.text}
            initial={false}
            animate={{ viewBox: `0 0 ${w} ${h}` }}
            transition={{ duration, ease: [0.22, 0.72, 0.25, 1] }}
          >
            <Definitions id={marker} />
            <Diagram {...p} />
          </motion.svg>
        </div>
      </div>
      {(!small || readout) && (
        <div className="canvas-caption">
          {step.status === 'error' ? (
            <div role="alert" className="canvas-readout error">
              <CircleAlert size={15} />
              {step.title}
            </div>
          ) : step.output?.length || step.calc ? (
            <div className="canvas-readout">
              {graph && entry.req.op === 'degree' && step.output?.length === 3
                ? 'In ' + step.output[0] + ' · Out ' + step.output[1] + ' · Total ' + step.output[2]
                : graph && entry.req.op === 'matrix' && step.status === 'success'
                  ? s.size + ' × ' + s.size + ' matrix'
                  : graph && entry.req.op === 'display' && step.status === 'success'
                    ? 'Printed ' + s.size + ' lists'
                    : step.output?.length
                      ? 'Output  ' + step.output.join('  ')
                      : step.calc}
            </div>
          ) : null}
          {!small && !readout && (
            <div className="legend">
              {legends.map(([key, label]) => (
                <span className={key} key={label}>
                  <i />
                  {label}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
