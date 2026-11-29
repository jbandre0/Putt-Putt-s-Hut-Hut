// How a lot's total is split across its discs: equally, by his estimated
// values, or typed in by hand. Shares always add up to the total.
import { useEffect, useMemo, useState } from 'react'
import { allocate } from '../../domain/money/allocate'
import { centsToInput, formatCents, parseDollars } from '../../domain/money/format'
import { Segmented } from '../../ui/Form'

export interface AllocItem {
  key: string
  label: string
  /** Optional weight for "by value" (estimate or list price). */
  weight: number | null
}

export type AllocMode = 'equal' | 'value' | 'custom'

export function useAllocation(total: number | null, items: AllocItem[], preferValue = false) {
  const canValue = items.length > 1 && items.every((i) => i.weight != null && i.weight > 0)
  const [mode, setMode] = useState<AllocMode>(preferValue && canValue ? 'value' : 'equal')
  const [custom, setCustom] = useState<Record<string, string>>({})
  useEffect(() => {
    if (mode === 'value' && !canValue) setMode('equal')
  }, [mode, canValue])

  const shares = useMemo<number[] | null>(() => {
    if (total == null) return null
    if (items.length === 0) return []
    if (mode === 'custom') {
      const vals = items.map((i) => parseDollars(custom[i.key] ?? ''))
      if (vals.some((v) => v == null || Number.isNaN(v))) return null
      return vals as number[]
    }
    return allocate(total, mode === 'value' ? items.map((i) => i.weight ?? 0) : items.map(() => 1))
  }, [total, items, mode, custom])

  const sum = shares?.reduce((a, b) => a + b, 0) ?? null
  const ok = shares != null && total != null && sum === total
  return { mode, setMode, custom, setCustom, shares, ok, sum, canValue }
}

export function AllocationEditor({
  total,
  items,
  alloc,
  valueLabel = 'By value',
}: {
  total: number | null
  items: AllocItem[]
  alloc: ReturnType<typeof useAllocation>
  valueLabel?: string
}) {
  if (items.length < 2) return null
  const { mode, setMode, custom, setCustom, shares, ok, sum, canValue } = alloc
  return (
    <div className="field">
      <label>Split across {items.length} discs</label>
      <Segmented
        label="Split"
        value={mode}
        options={[
          { value: 'equal', label: 'Equal' },
          ...(canValue ? [{ value: 'value' as const, label: valueLabel }] : []),
          { value: 'custom', label: 'By hand' },
        ]}
        onChange={(m) => {
          if (m === 'custom' && shares) setCustom(Object.fromEntries(items.map((i, k) => [i.key, centsToInput(shares[k]!)])))
          setMode(m)
        }}
      />
      <div className="alloc-list">
        {items.map((i, k) => (
          <div key={i.key} className="alloc-row">
            <span className="disc-main">
              <span className="disc-title">{i.label}</span>
            </span>
            {mode === 'custom' ? (
              <div className="money-input sm">
                <span aria-hidden>$</span>
                <input
                  className="input"
                  inputMode="decimal"
                  value={custom[i.key] ?? ''}
                  onChange={(e) => setCustom({ ...custom, [i.key]: e.target.value })}
                  aria-label={`Share for ${i.label}`}
                />
              </div>
            ) : (
              <strong className="flight">{shares ? formatCents(shares[k]!) : '·'}</strong>
            )}
          </div>
        ))}
      </div>
      {mode === 'custom' && total != null && sum != null && !ok && (
        <span className="error">
          Shares add up to {formatCents(sum)}, total is {formatCents(total)} ({sum > total ? 'over' : 'short'} by {formatCents(Math.abs(sum - total))}).
        </span>
      )}
    </div>
  )
}
