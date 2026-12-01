// Small single-series bar charts for money. Gains are gold, losses blue, and
// they also sit on opposite sides of the zero line, so color is never the
// only signal. Colors validated with the dataviz palette checks in both
// themes. Tap or hover a bar for its numbers; every chart has a table view.
import { useId, useState } from 'react'
import { formatCentsShort } from '../domain/money/format'

export interface Bar {
  key: string
  label: string
  value: number // cents
  detail?: string
}

const BAR = 22 // <= 24px thick
const R = 4 // rounded data end

/** Path for a bar from the baseline, rounded only at the far (data) end. */
function columnPath(x: number, y0: number, y1: number, w: number): string {
  const up = y1 < y0
  const h = Math.abs(y1 - y0)
  const r = Math.min(R, h, w / 2)
  if (h < 0.5) return ''
  return up
    ? `M${x},${y0} V${y1 + r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 + r} V${y0} Z`
    : `M${x},${y0} V${y1 - r} Q${x},${y1} ${x + r},${y1} H${x + w - r} Q${x + w},${y1} ${x + w},${y1 - r} V${y0} Z`
}

function rowPath(y: number, x0: number, x1: number, h: number): string {
  const right = x1 > x0
  const w = Math.abs(x1 - x0)
  const r = Math.min(R, w, h / 2)
  if (w < 0.5) return ''
  return right
    ? `M${x0},${y} H${x1 - r} Q${x1},${y} ${x1},${y + r} V${y + h - r} Q${x1},${y + h} ${x1 - r},${y + h} H${x0} Z`
    : `M${x0},${y} H${x1 + r} Q${x1},${y} ${x1},${y + r} V${y + h - r} Q${x1},${y + h} ${x1 + r},${y + h} H${x0} Z`
}

function niceTicks(min: number, max: number): number[] {
  const span = Math.max(1, max - min)
  const raw = span / 3
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw
  // Start at or below min, keep going until a tick sits at or above max
  const out: number[] = []
  const top = Math.ceil(max / step) * step
  for (let v = Math.floor(min / step) * step; v <= top + 1e-9; v += step) out.push(Math.round(v))
  return out
}

type Fmt = (v: number) => string
const money: Fmt = formatCentsShort

function TableView({ bars, unit, fmt, valueLabel }: { bars: Bar[]; unit: string; fmt: Fmt; valueLabel: string }) {
  return (
    <details className="chart-table">
      <summary>Show as a table</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">{unit}</th>
            <th scope="col">{valueLabel}</th>
            <th scope="col">Details</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((b) => (
            <tr key={b.key}>
              <td>{b.label}</td>
              <td>{fmt(b.value)}</td>
              <td>{b.detail ?? ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  )
}

/** Columns over time (months). */
export function ColumnChart({
  bars,
  unit = 'Month',
  fmt = money,
  valueLabel = 'Profit',
  readoutFmt,
}: {
  bars: Bar[]
  unit?: string
  fmt?: Fmt
  valueLabel?: string
  /** How the value reads in the line above the chart (defaults to fmt). */
  readoutFmt?: Fmt
}) {
  const id = useId()
  const [active, setActive] = useState<string | null>(null)
  if (!bars.length) return null
  const W = 360
  const H = 200
  const pad = { l: 46, r: 8, t: 12, b: 26 }
  const vals = bars.map((b) => b.value)
  const ticks = niceTicks(Math.min(0, ...vals), Math.max(0, ...vals))
  const lo = Math.min(...ticks)
  const hi = Math.max(...ticks)
  const y = (v: number) => pad.t + (1 - (v - lo) / (hi - lo || 1)) * (H - pad.t - pad.b)
  const slot = (W - pad.l - pad.r) / bars.length
  const w = Math.min(BAR, slot - 4)
  const shown = bars.find((b) => b.key === active) ?? bars[bars.length - 1]!
  const labelEvery = Math.ceil(bars.length / 8)

  return (
    <figure className="bar-chart">
      <p className="chart-readout" aria-live="polite">
        <strong>{shown.label}</strong> {(readoutFmt ?? fmt)(shown.value)}
        {shown.detail ? <span className="muted"> · {shown.detail}</span> : null}
      </p>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-labelledby={`${id}-t`}>
        <title id={`${id}-t`}>{bars.map((b) => `${b.label} ${fmt(b.value)}`).join(', ')}</title>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} className={t === 0 ? 'bc-zero' : 'bc-grid'} />
            <text x={pad.l - 6} y={y(t) + 4} textAnchor="end" className="bc-tick">
              {fmt(t)}
            </text>
          </g>
        ))}
        {bars.map((b, i) => {
          const x = pad.l + i * slot + (slot - w) / 2
          const on = active === b.key
          return (
            <g
              key={b.key}
              className="bc-hit"
              onMouseEnter={() => setActive(b.key)}
              onFocus={() => setActive(b.key)}
              onClick={() => setActive(b.key)}
              tabIndex={0}
              role="button"
              aria-label={`${b.label}: ${fmt(b.value)}`}
            >
              <rect x={pad.l + i * slot} y={pad.t} width={slot} height={H - pad.t - pad.b} fill="transparent" />
              <path d={columnPath(x, y(0), y(b.value), w)} className={b.value >= 0 ? 'bc-gain' : 'bc-loss'} opacity={active && !on ? 0.55 : 1} />
              {i % labelEvery === 0 && (
                <text x={x + w / 2} y={H - 8} textAnchor="middle" className="bc-tick">
                  {b.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      <TableView bars={bars} unit={unit} fmt={fmt} valueLabel={valueLabel} />
    </figure>
  )
}

/** Ranked horizontal bars (platforms, molds), value at the tip. */
export function RankChart({ bars, unit, fmt = money, valueLabel = 'Profit' }: { bars: Bar[]; unit: string; fmt?: Fmt; valueLabel?: string }) {
  const id = useId()
  if (!bars.length) return null
  const W = 360
  const rowH = 34
  const labelW = 118
  const valueW = 58
  const H = bars.length * rowH + 6
  const vals = bars.map((b) => b.value)
  const lo = Math.min(0, ...vals)
  const hi = Math.max(0, ...vals)
  const x = (v: number) => labelW + ((v - lo) / (hi - lo || 1)) * (W - labelW - valueW)
  return (
    <figure className="bar-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={`${id}-t`}>
        <title id={`${id}-t`}>{bars.map((b) => `${b.label} ${fmt(b.value)}`).join(', ')}</title>
        <line x1={x(0)} x2={x(0)} y1={0} y2={H} className="bc-zero" />
        {bars.map((b, i) => {
          const yy = i * rowH + (rowH - BAR) / 2 + 3
          const tip = x(b.value)
          return (
            <g key={b.key}>
              <title>{`${b.label}: ${fmt(b.value)}${b.detail ? `, ${b.detail}` : ''}`}</title>
              <text x={0} y={yy + BAR / 2 + 4} className="bc-label">
                {b.label.length > 17 ? `${b.label.slice(0, 16)}…` : b.label}
              </text>
              <path d={rowPath(yy, x(0), tip, BAR)} className={b.value >= 0 ? 'bc-gain' : 'bc-loss'} />
              <text x={b.value >= 0 ? tip + 6 : x(0) + 6} y={yy + BAR / 2 + 4} className="bc-value">
                {fmt(b.value)}
              </text>
            </g>
          )
        })}
      </svg>
      <TableView bars={bars} unit={unit} fmt={fmt} valueLabel={valueLabel} />
    </figure>
  )
}
