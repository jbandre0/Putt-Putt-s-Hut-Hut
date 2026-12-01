// Mold field with rich suggestions (brand, flight numbers, how many he owns).
// Keyboard: arrows move, Enter picks, Escape closes. Tap works the same.
import { useId, useMemo, useState, forwardRef } from 'react'
import { suggestMolds, type MoldSuggestion } from '../domain/catalog/suggest'
import { fmtFlightNum } from '../domain/discs'

export const MoldCombobox = forwardRef<
  HTMLInputElement,
  {
    value: string
    onChange: (v: string) => void
    onPick: (s: MoldSuggestion) => void
    index: MoldSuggestion[]
    label?: string
    autoFocus?: boolean
  }
>(function MoldCombobox({ value, onChange, onPick, index, label = 'Mold', autoFocus }, ref) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const results = useMemo(() => (open ? suggestMolds(index, value, 7) : []), [index, value, open])
  const show = open && results.length > 0

  function pick(s: MoldSuggestion) {
    onPick(s)
    setOpen(false)
  }

  return (
    <div className="field combo">
      <label htmlFor={id}>{label}</label>
      <input
        ref={ref}
        id={id}
        className="input"
        value={value}
        autoFocus={autoFocus}
        autoComplete="off"
        autoCapitalize="words"
        spellCheck={false}
        role="combobox"
        aria-expanded={show}
        aria-controls={`${id}-list`}
        aria-activedescendant={show ? `${id}-opt-${active}` : undefined}
        enterKeyHint="next"
        onChange={(e) => {
          onChange(e.target.value)
          setOpen(true)
          setActive(0)
        }}
        onFocus={() => value && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!show) return
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setActive((a) => Math.min(a + 1, results.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((a) => Math.max(a - 1, 0))
          } else if (e.key === 'Enter') {
            e.preventDefault()
            pick(results[active]!)
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      {show && (
        <ul className="combo-list" id={`${id}-list`} role="listbox">
          {results.map((s, i) => (
            <li
              key={s.key}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className="combo-option"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(s)}
            >
              <span>
                <strong>{s.mold}</strong> <span className="muted">{s.manufacturer}</span>
              </span>
              <span className="combo-meta">
                <span className="flight">{[s.speed, s.glide, s.turn, s.fade].map(fmtFlightNum).join(' | ')}</span>
                {s.owned > 0 ? (
                  <span className="chip chip-keeper">You have {s.owned}</span>
                ) : s.source === 'custom' ? (
                  <span className="chip">Custom</span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
})
