// Shared pieces for the money flows.
import { useEffect, useMemo, useState } from 'react'
import { useReady } from '../../data/DataProvider'
import { useMoldIndex } from '../../data/discOps'
import { useRows } from '../../data/hooks'
import { ensurePlatforms, useMoneyRefresh } from '../../data/money'
import { brandOptions, plasticFits, plasticOptions, sameBrand } from '../../domain/catalog/brandSuggest'
import { draft } from '../../domain/defaults'
import { discSubtitle, discTitle, flightLabel, searchText } from '../../domain/discs'
import { formatCents, parseDollars } from '../../domain/money/format'
import type { Disc, Draft, Intent, Platform } from '../../domain/types'
import { Field, Segmented } from '../../ui/Form'
import { MoldCombobox } from '../../ui/MoldCombobox'
import { Sheet } from '../../ui/Sheet'
import { SuggestInput } from '../../ui/SuggestInput'

/** Dollar input that keeps what he typed and reports cents (or NaN). */
export function MoneyField({
  label,
  value,
  onChange,
  hint,
  autoFocus,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  hint?: string
  autoFocus?: boolean
}) {
  const parsed = parseDollars(value)
  const bad = Number.isNaN(parsed)
  return (
    <Field label={label} hint={hint} error={bad ? 'Dollar amount like 20 or 19.99' : undefined}>
      <div className="money-input">
        <span aria-hidden>$</span>
        <input
          className="input"
          inputMode="decimal"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
          autoFocus={autoFocus}
          aria-label={label}
          aria-invalid={bad || undefined}
        />
      </div>
    </Field>
  )
}

/** Cents from a money field: blank -> 0, invalid -> null. */
export const cents = (s: string): number | null => {
  const p = parseDollars(s)
  if (p == null) return 0
  return Number.isNaN(p) ? null : p
}

export function usePlatforms(): void {
  const { adapter } = useReady()
  const refresh = useMoneyRefresh()
  useEffect(() => {
    ensurePlatforms(adapter)
      .then(async (created) => {
        if (created) await refresh()
      })
      // No signal: nothing to do, the next online visit tries again
      .catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adapter])
}

export function PlatformSelect({ platforms, value, onChange, allowNone = true }: { platforms: Platform[]; value: string; onChange: (id: string) => void; allowNone?: boolean }) {
  return (
    <Field label="Where" htmlFor="platform">
      <select id="platform" className="select" value={value} onChange={(e) => onChange(e.target.value)}>
        {allowNone && <option value="">Not set</option>}
        {platforms
          .filter((p) => p.is_active || p.id === value)
          .map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
      </select>
    </Field>
  )
}

export function DateField({ value, onChange, label = 'Date' }: { value: string; onChange: (v: string) => void; label?: string }) {
  return (
    <Field label={label} htmlFor="txdate">
      <input id="txdate" className="input" type="date" value={value} onChange={(e) => onChange(e.target.value)} />
    </Field>
  )
}

/** Multi-select sheet over the collection, with a filter. */
export function PickDiscsSheet({
  open,
  title,
  discs,
  initial,
  onClose,
  onDone,
}: {
  open: boolean
  title: string
  discs: Disc[]
  initial: string[]
  onClose: () => void
  onDone: (ids: string[]) => void
}) {
  const [q, setQ] = useState('')
  const [picked, setPicked] = useState<string[]>(initial)
  useEffect(() => {
    if (open) setPicked(initial)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const list = useMemo(() => {
    const terms = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
    return discs.filter((d) => terms.every((t) => searchText(d).includes(t))).slice(0, 400)
  }, [discs, q])
  return (
    <Sheet
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <button type="button" className="btn btn-primary btn-block" onClick={() => onDone(picked)}>
          Use {picked.length} disc{picked.length === 1 ? '' : 's'}
        </button>
      }
    >
      <div className="stack" style={{ gap: 8 }}>
        <input className="input" type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search discs" />
        <div className="picker-list">
          {list.map((d) => {
            const on = picked.includes(d.id)
            return (
              <button key={d.id} type="button" className="picker-row" aria-pressed={on} onClick={() => setPicked(on ? picked.filter((x) => x !== d.id) : [...picked, d.id])}>
                <span className={`select-check ${on ? 'on' : ''}`} aria-hidden>
                  {on ? '✓' : ''}
                </span>
                <span className="swatch" style={{ ['--swatch' as string]: d.color_hex ?? '#8a8a8a', width: 28, height: 28 }} />
                <span className="disc-main">
                  <span className="disc-title">{discTitle(d)}</span>
                  <span className="disc-sub">
                    {discSubtitle(d)}
                    {d.list_price_cents != null && d.status === 'listed' ? ` · listed ${formatCents(d.list_price_cents)}` : ''}
                  </span>
                </span>
                <span className="flight">{flightLabel(d)}</span>
              </button>
            )
          })}
          {list.length === 0 && <p className="faint">No discs match.</p>}
        </div>
      </div>
    </Sheet>
  )
}

/** Inline "new disc" for buys and trades: mold, brand, plastic, keeper/flip. */
export function NewDiscForm({ onAdd, defaultIntent = 'flip' }: { onAdd: (d: Draft<'discs'>) => void; defaultIntent?: Intent }) {
  const index = useMoldIndex()
  const [mold, setMold] = useState('')
  const [picked, setPicked] = useState<Partial<Draft<'discs'>>>({})
  const [intent, setIntent] = useState<Intent>(defaultIntent)
  const [brand, setBrand] = useState('')
  const [plastic, setPlastic] = useState('')
  const mine = useRows('discs').data ?? []
  function chooseBrand(b: string) {
    setBrand(b)
    if (!plasticFits(b, plastic, mine)) setPlastic('')
  }
  return (
    <div className="new-disc stack" style={{ gap: 8 }}>
      <MoldCombobox
        label="New disc: mold"
        value={mold}
        index={index}
        onChange={(v) => {
          setMold(v)
          // A brand that came with the previously picked mold goes with it
          if (picked.manufacturer && brand === picked.manufacturer) setBrand('')
          setPicked({})
        }}
        onPick={(s) => {
          setMold(s.mold)
          if (s.manufacturer) chooseBrand(s.manufacturer)
          setPicked({ manufacturer: s.manufacturer, type: s.type, speed: s.speed, glide: s.glide, turn: s.turn, fade: s.fade })
        }}
      />
      <div className="new-disc-pair">
        <SuggestInput label="Brand" hideLabel placeholder="Brand" value={brand} options={brandOptions(mine)} same={sameBrand} onChange={setBrand} onPick={chooseBrand} />
        <SuggestInput label="Plastic" hideLabel placeholder="Plastic" value={plastic} options={plasticOptions(brand, mine)} onChange={setPlastic} />
      </div>
      <div className="row">
        <Segmented
          label="Keeper or flip"
          value={intent}
          options={[
            { value: 'flip', label: 'Flip' },
            { value: 'keeper', label: 'Keeper' },
          ]}
          onChange={setIntent}
        />
      </div>
      <button
        type="button"
        className="btn"
        disabled={!mold.trim()}
        onClick={() => {
          onAdd(draft('discs', { ...picked, mold: mold.trim(), manufacturer: brand.trim() || null, plastic: plastic.trim() || null, intent }))
          setMold('')
          setBrand('')
          setPlastic('')
          setPicked({})
        }}
      >
        + Add this disc
      </button>
    </div>
  )
}

/** Today's date as YYYY-MM-DD in local time. */
export function today(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Remember the last platform used for a flow, per device. */
export function lastPlatform(kind: 'buy' | 'sell' | 'list', set?: string): string {
  const key = `pphh.platform.${kind}`
  try {
    if (set !== undefined) localStorage.setItem(key, set)
    return localStorage.getItem(key) ?? ''
  } catch {
    return ''
  }
}
