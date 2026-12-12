/**
 * Small dependency-free SVG charts for the Analytics page.
 * Specs: 2px lines, ≤24px bars with 4px rounded data-ends, hairline solid grid,
 * hover/focus tooltips, and a table view for every chart.
 */
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

const SURFACE = '#fffaf6'
const GRID = '#efe3dc'
const AXIS_TEXT = '#7d5b59'
const TEXT = '#5b3a39'

/** Categorical series colours (validated for colour-vision deficiency against the paper surface). */
export const TYPE_COLORS = { feed: '#c46a74', story: '#7d6bc4', carousel: '#b8861c', reel: '#3a87c4' } as const
export const ACCENT = '#c46a74'

export const compact = (v: number) =>
  Math.abs(v) >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : Math.abs(v) >= 1e4 ? `${+(v / 1e3).toFixed(1)}K` : Math.round(v).toLocaleString('en-US')

function niceTicks(max: number, min = 0, count = 4): number[] {
  const span = Math.max(1, max - min)
  const raw = span / count
  const mag = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) ?? raw
  const start = Math.floor(min / step) * step
  const ticks: number[] = []
  for (let v = start; v <= max + step * 0.001; v += step) ticks.push(Math.round(v * 1e6) / 1e6)
  if (ticks.at(-1)! < max) ticks.push(ticks.at(-1)! + step)
  return ticks
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(600)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.floor(e.contentRect.width))))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function Tooltip({ x, y, width, children }: { x: number; y: number; width: number; children: ReactNode }) {
  const left = Math.min(Math.max(x, 70), width - 70)
  return (
    <div role="status" className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-xl bg-paper px-3 py-2 text-[0.78rem] shadow-lift ring-1 ring-cocoa/15"
      style={{ left, top: y - 10 }}>{children}</div>
  )
}

export function TableView({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="mt-2 text-[0.8rem]">
      <summary className="cursor-pointer text-cocoa">Show as table</summary>
      <div className="mt-2 max-h-60 overflow-auto rounded-xl ring-1 ring-cocoa/10">
        <table className="w-full text-left tabular-nums">
          <thead className="bg-cream/80 text-ink-soft"><tr>{head.map((h) => <th key={h} className="px-3 py-1.5 font-medium">{h}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-cocoa/10">{r.map((c, j) => <td key={j} className="px-3 py-1.5">{c}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  )
}

/* ───────────── Line (one series, over time) ───────────── */

export function LineChart({ points, valueLabel, xLabel, color = ACCENT, height = 220 }: {
  points: { x: string; y: number; label: string }[]; valueLabel: string; xLabel: (x: string) => string; color?: string; height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const pad = { l: 48, r: 56, t: 16, b: 28 }
  const W = width - pad.l - pad.r, H = height - pad.t - pad.b
  const ys = points.map((p) => p.y)
  const lo = Math.min(...ys), hi = Math.max(...ys)
  const ticks = niceTicks(hi === lo ? hi + 1 : hi, hi === lo ? Math.max(0, lo - 1) : Math.max(0, lo - (hi - lo) * 0.15))
  const y0 = ticks[0], y1 = ticks.at(-1)!
  const sx = (i: number) => pad.l + (points.length < 2 ? W / 2 : (i / (points.length - 1)) * W)
  const sy = (v: number) => pad.t + H - ((v - y0) / (y1 - y0 || 1)) * H
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ')
  const area = points.length > 1 ? `${path} L${sx(points.length - 1)},${pad.t + H} L${sx(0)},${pad.t + H} Z` : ''
  const xTicks = points.length <= 1 ? [0] : [...new Set([0, Math.round((points.length - 1) / 2), points.length - 1])]
  const last = points.length - 1

  const pick = (clientX: number, el: SVGSVGElement) => {
    const r = el.getBoundingClientRect()
    const x = ((clientX - r.left) / r.width) * width
    let best = 0
    points.forEach((_, i) => { if (Math.abs(sx(i) - x) < Math.abs(sx(best) - x)) best = i })
    setHover(best)
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') setHover((h) => Math.min(last, (h ?? -1) + 1))
    else if (e.key === 'ArrowLeft') setHover((h) => Math.max(0, (h ?? last + 1) - 1))
  }

  return (
    <div ref={ref} className="relative min-w-0 overflow-hidden">
      <svg width={width} height={height} role="img" aria-label={`${valueLabel} over time, latest ${points.at(-1)?.label ?? ''}`} tabIndex={0}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)} onPointerLeave={() => setHover(null)} onKeyDown={onKey} onBlur={() => setHover(null)}
        className="block touch-pan-y outline-none focus-visible:ring-2 focus-visible:ring-cocoa/40 rounded-xl">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={pad.l + W} y1={sy(t)} y2={sy(t)} stroke={GRID} strokeWidth={1} />
            <text x={pad.l - 8} y={sy(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={AXIS_TEXT} className="tabular-nums">{compact(t)}</text>
          </g>
        ))}
        {xTicks.map((i) => (
          <text key={i} x={sx(i)} y={height - 8} textAnchor={i === 0 && points.length > 1 ? 'start' : i === last && points.length > 1 ? 'end' : 'middle'} fontSize={11} fill={AXIS_TEXT}>{xLabel(points[i].x)}</text>
        ))}
        {area && <path d={area} fill={color} opacity={0.1} />}
        <path d={path} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {hover != null && <line x1={sx(hover)} x2={sx(hover)} y1={pad.t} y2={pad.t + H} stroke={AXIS_TEXT} strokeWidth={1} opacity={0.5} />}
        {(hover != null ? [hover, last] : [last]).filter((v, i, a) => a.indexOf(v) === i).map((i) => (
          <circle key={i} cx={sx(i)} cy={sy(points[i].y)} r={4} fill={color} stroke={SURFACE} strokeWidth={2} />
        ))}
        <text x={sx(last) + 8} y={sy(points[last].y)} dy="0.32em" fontSize={12} fontWeight={600} fill={TEXT}>{compact(points[last].y)}</text>
      </svg>
      {hover != null && (
        <Tooltip x={sx(hover)} y={sy(points[hover].y)} width={width}>
          <b className="block text-[0.95rem] text-ink">{points[hover].label}</b>
          <span className="text-ink-soft">{valueLabel} · {xLabel(points[hover].x)}</span>
        </Tooltip>
      )}
    </div>
  )
}

/* ───────────── Columns (one series, by period) ───────────── */

export function ColumnChart({ bars, valueLabel, color = ACCENT, height = 220 }: {
  bars: { key: string; label: string; short: string; value: number | null }[]; valueLabel: string; color?: string; height?: number
}) {
  const [ref, width] = useWidth<HTMLDivElement>()
  const [hover, setHover] = useState<number | null>(null)
  const pad = { l: 48, r: 12, t: 22, b: 28 }
  const W = width - pad.l - pad.r, H = height - pad.t - pad.b
  const max = Math.max(1, ...bars.map((b) => b.value ?? 0))
  const ticks = niceTicks(max)
  const top = ticks.at(-1)!
  const band = W / Math.max(1, bars.length)
  const bw = Math.min(24, band * 0.6)
  const sy = (v: number) => pad.t + H - (v / top) * H
  const maxIdx = bars.reduce((m, b, i) => ((b.value ?? -1) > (bars[m].value ?? -1) ? i : m), 0)
  const every = Math.ceil(bars.length / Math.max(1, Math.floor(W / 56)))

  return (
    <div ref={ref} className="relative min-w-0 overflow-hidden">
      <svg width={width} height={height} role="img" aria-label={`${valueLabel} by period`} className="block">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={pad.l + W} y1={sy(t)} y2={sy(t)} stroke={GRID} strokeWidth={1} />
            <text x={pad.l - 8} y={sy(t)} dy="0.32em" textAnchor="end" fontSize={11} fill={AXIS_TEXT}>{compact(t)}</text>
          </g>
        ))}
        {bars.map((b, i) => {
          const cx = pad.l + band * i + band / 2
          const v = b.value ?? 0
          const h = Math.max(0, (v / top) * H)
          const x = cx - bw / 2, y = pad.t + H - h, r = Math.min(4, h, bw / 2)
          return (
            <g key={b.key} tabIndex={0} role="img" aria-label={`${b.label}: ${b.value == null ? 'not recorded' : compact(v)}`}
              onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} className="outline-none">
              <rect x={pad.l + band * i} y={pad.t} width={band} height={H} fill="transparent" />
              {h > 0 && <path d={`M${x},${pad.t + H} V${y + r} Q${x},${y} ${x + r},${y} H${x + bw - r} Q${x + bw},${y} ${x + bw},${y + r} V${pad.t + H} Z`}
                fill={color} opacity={hover == null || hover === i ? 1 : 0.55} />}
              {b.value == null && <text x={cx} y={pad.t + H - 4} textAnchor="middle" fontSize={10} fill={AXIS_TEXT}>–</text>}
              {i === maxIdx && b.value != null && <text x={cx} y={y - 6} textAnchor="middle" fontSize={11} fontWeight={600} fill={TEXT}>{compact(v)}</text>}
              {i % every === 0 && <text x={cx} y={height - 8} textAnchor="middle" fontSize={11} fill={AXIS_TEXT}>{b.short}</text>}
            </g>
          )
        })}
        <line x1={pad.l} x2={pad.l + W} y1={pad.t + H} y2={pad.t + H} stroke={GRID} strokeWidth={1} />
      </svg>
      {hover != null && (
        <Tooltip x={pad.l + band * hover + band / 2} y={sy(bars[hover].value ?? 0)} width={width}>
          <b className="block text-[0.95rem] text-ink">{bars[hover].value == null ? 'Not recorded' : (bars[hover].value as number).toLocaleString('en-US')}</b>
          <span className="text-ink-soft">{valueLabel} · {bars[hover].label}</span>
        </Tooltip>
      )}
    </div>
  )
}

/* ───────────── Horizontal bars (compare categories) ───────────── */

export function BarList({ rows, format }: { rows: { key: string; label: string; color: string; value: number | null; note?: string }[]; format: (v: number) => string }) {
  const max = Math.max(...rows.map((r) => r.value ?? 0), 0) || 1
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[6.5rem_1fr] items-center gap-3 text-[0.85rem]">
          <span className="flex items-center gap-2 text-ink"><span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color }} aria-hidden />{r.label}</span>
          <span className="min-w-0">
            <span className="flex items-center gap-2">
              {r.value != null && r.value > 0 && (
                <span className="block h-4 rounded-r-[4px]" style={{ width: `${Math.max(2, (r.value / max) * 80)}%`, background: r.color }} />
              )}
              <span className="shrink-0 tabular-nums text-ink">{r.value == null ? <span className="text-ink-soft">no data</span> : format(r.value)}</span>
            </span>
            {r.note && <span className="mt-0.5 block text-[0.72rem] text-ink-soft">{r.note}</span>}
          </span>
        </li>
      ))}
    </ul>
  )
}
