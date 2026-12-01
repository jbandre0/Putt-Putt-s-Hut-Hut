import { useId, type InputHTMLAttributes, type ReactNode } from 'react'

export function Field({
  label,
  error,
  hint,
  children,
  htmlFor,
  className,
}: {
  label: string
  error?: string
  hint?: string
  children: ReactNode
  htmlFor?: string
  className?: string
}) {
  return (
    <div className={`field ${className ?? ''}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && !error && <span className="hint">{hint}</span>}
      {error && (
        <span className="error" role="alert">
          {error}
        </span>
      )}
    </div>
  )
}

/** Text input with optional suggestions (native datalist, works on iOS). */
export function TextField({
  label,
  value,
  onChange,
  error,
  hint,
  suggestions,
  className,
  ...rest
}: {
  label: string
  value: string
  onChange: (v: string) => void
  error?: string
  hint?: string
  suggestions?: string[]
  className?: string
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'>) {
  const id = useId()
  const listId = suggestions?.length ? `${id}-list` : undefined
  return (
    <Field label={label} error={error} hint={hint} htmlFor={id} className={className}>
      <input
        id={id}
        className="input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list={listId}
        aria-invalid={error ? true : undefined}
        {...rest}
      />
      {listId && (
        <datalist id={listId}>
          {suggestions!.slice(0, 200).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
    </Field>
  )
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: Array<{ value: T; label: string }>
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div className="segmented segmented-wrap" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function FormSection({
  title,
  children,
  defaultOpen = false,
  summary,
}: {
  title: string
  children: ReactNode
  defaultOpen?: boolean
  summary?: string
}) {
  return (
    <details className="card form-section" open={defaultOpen}>
      <summary>
        <span>{title}</span>
        {summary && <span className="faint section-summary">{summary}</span>}
      </summary>
      <div className="form-grid">{children}</div>
    </details>
  )
}
