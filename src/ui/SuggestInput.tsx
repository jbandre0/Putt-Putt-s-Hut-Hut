// Type-ahead box for Brand and Plastic. Tap to see the list (what he uses most
// first), type to narrow it. Anything not on the list is kept as typed.
//
// Enter picks the highlighted line. When the box already holds a listed value
// exactly, nothing is highlighted and Enter submits the form as usual.
import { useId, useMemo, useRef, useState } from 'react'
import { filterOptions, sameText, type Option } from '../domain/catalog/brandSuggest'

export function SuggestInput({
  label,
  value,
  options,
  onChange,
  onPick,
  onBlur,
  same = sameText,
  hideLabel,
  placeholder,
  className,
}: {
  label: string
  value: string
  options: Option[]
  onChange: (v: string) => void
  /** A listed value was chosen. Called instead of onChange when given. */
  onPick?: (v: string) => void
  onBlur?: () => void
  /** Whether what he typed means the same as a listed value. */
  same?: (a: string, b: string) => boolean
  hideLabel?: boolean
  placeholder?: string
  className?: string
}) {
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [typed, setTyped] = useState(false)
  const [arrow, setArrow] = useState<number | null>(null)

  // Until he types, show the whole list even if the box already has a value
  const results = useMemo(() => (open ? filterOptions(options, typed ? value : '', 60) : []), [options, value, open, typed])
  const exact = value.trim() ? options.find((o) => same(o.value, value)) : undefined
  const show = open && results.length > 0

  let active = -1
  if (show && arrow != null) active = Math.min(arrow, results.length - 1)
  else if (show && typed && value.trim() && exact?.value !== value) {
    active = Math.max(0, exact ? results.findIndex((o) => o.value === exact.value) : 0)
  }

  function close() {
    setOpen(false)
    setTyped(false)
    setArrow(null)
  }

  function pick(v: string) {
    close()
    ;(onPick ?? onChange)(v)
  }

  function move(to: number) {
    const next = Math.max(0, Math.min(to, results.length - 1))
    setArrow(next)
    document.getElementById(`${id}-opt-${next}`)?.scrollIntoView({ block: 'nearest' })
  }

  return (
    <div className={`field combo suggest ${className ?? ''}`}>
      {!hideLabel && <label htmlFor={id}>{label}</label>}
      <div className="suggest-box">
        <input
          ref={input}
          id={id}
          className="input"
          value={value}
          placeholder={placeholder}
          aria-label={hideLabel ? label : undefined}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="words"
          spellCheck={false}
          role="combobox"
          aria-expanded={show}
          aria-controls={`${id}-list`}
          aria-activedescendant={active >= 0 ? `${id}-opt-${active}` : undefined}
          onChange={(e) => {
            onChange(e.target.value)
            setOpen(true)
            setTyped(true)
            setArrow(null)
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={() => {
            // Typed "esp" for "ESP": use the listed spelling
            if (typed && exact) pick(exact.value)
            else close()
            onBlur?.()
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              if (show) move(active + 1)
              else setOpen(true)
            } else if (e.key === 'ArrowUp' && show) {
              e.preventDefault()
              move(active - 1)
            } else if (e.key === 'Enter' && active >= 0) {
              e.preventDefault()
              pick(results[active]!.value)
            } else if (e.key === 'Escape' && show) {
              e.preventDefault()
              e.stopPropagation()
              close()
            }
          }}
        />
        {open && value && (
          <button
            type="button"
            className="suggest-clear"
            aria-label={`Clear ${label.toLowerCase()}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              onChange('')
              setTyped(false)
              setArrow(null)
              input.current?.focus()
            }}
          >
            ×
          </button>
        )}
      </div>
      {show && (
        <ul className="combo-list" id={`${id}-list`} role="listbox" aria-label={`${label} suggestions`}>
          {results.map((o, i) => (
            <li
              key={o.value}
              id={`${id}-opt-${i}`}
              role="option"
              aria-selected={i === active}
              className="combo-option"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pick(o.value)}
            >
              <span>{o.value}</span>
              {o.count > 0 && <span className="chip chip-keeper">{o.count}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
