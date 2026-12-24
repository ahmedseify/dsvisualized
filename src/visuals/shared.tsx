import { motion } from 'framer-motion'
import type { Step, State, Request, Tone, Value } from '../engine/model'
export interface Drawing {
  step: Step
  initial: State
  req: Request
  marker: string
  addresses: boolean
  duration: number
}
export function ValueText({
  x,
  y,
  value,
  size = 23,
  max = 58,
}: {
  x: number
  y: number
  value: Value
  size?: number
  max?: number
}) {
  const v = String(value)
  const label = v.length > 9 ? v.slice(0, 7) + '…' : v
  return (
    <text
      className="svg-value"
      textAnchor="middle"
      x={x}
      y={y}
      dy=".34em"
      fontSize={Math.min(size, max / (label.length * 0.61))}
    >
      {label}
      <title>{v}</title>
    </text>
  )
}
export function Arrow({
  d,
  color = 'pointer',
  marker,
  dash = false,
  duration,
}: {
  d: string
  color?: Tone
  marker: string
  dash?: boolean
  duration: number
}) {
  return (
    <motion.path
      d={d}
      fill="none"
      className={color}
      stroke="var(--tone)"
      strokeWidth={dash ? 2.2 : 2.8}
      strokeLinecap="round"
      strokeDasharray={dash ? '6 7' : undefined}
      markerEnd={`url(#${marker}-${color})`}
      initial={duration ? { pathLength: dash ? undefined : 0, opacity: 0 } : false}
      animate={{ pathLength: dash ? undefined : 1, opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: duration * 0.78 }}
    />
  )
}
export function Definitions({ id }: { id: string }) {
  return (
    <defs>
      {['pointer', 'examined', 'inserted', 'selected', 'deleted'].map((c) => (
        <marker
          key={c}
          id={id + '-' + c}
          className={c}
          viewBox="0 0 12 12"
          refX="9"
          refY="6"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path
            d="M2 1 L9 6 L2 11"
            fill="none"
            stroke="var(--tone)"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </marker>
      ))}
      <linearGradient id={id + '-shine'} x2="0" y2="1">
        <stop stopColor="white" stopOpacity=".09" />
        <stop offset="1" stopColor="white" stopOpacity="0" />
      </linearGradient>
    </defs>
  )
}
export function Tag({
  x,
  y,
  label,
  marker,
  end,
}: {
  x: number
  y: number
  label: string
  marker: string
  end: number
}) {
  const width = label.length * 9 + 26
  return (
    <g className="pointer">
      <rect x={x - width / 2} y={y - 16} width={width} height={31} rx={8} className="tag" />
      <text x={x} y={y + 5} className="tag-label" textAnchor="middle">
        {label}
      </text>
      <path
        d={`M${x} ${y + Math.sign(end - y) * 17} V${end}`}
        stroke="var(--tone)"
        strokeWidth="2"
        markerEnd={`url(#${marker}-pointer)`}
      />
    </g>
  )
}
