// A number box with its own minus/plus button, for phones whose number pad has
// no minus key. Turn defaults to minus (nearly every turn is negative), fade
// to plus. Type 1.5 and turn becomes -1.5; one tap flips the sign.
import { useEffect, useRef, useState } from 'react'
import { cleanTyped, composeSigned, splitSigned } from '../lib/signedNumber'

export function SignedNumberInput({
  value,
  onChange,
  defaultNegative,
  label,
  id,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  defaultNegative: boolean
  /** Spoken name, e.g. "Turn". */
  label: string
  id?: string
  placeholder?: string
}) {
  // A blank box has no sign in its text, so remember the chosen sign here.
  const [blankNegative, setBlankNegative] = useState(defaultNegative)
  const parts = splitSigned(value, blankNegative)

  // When the box is emptied (a new disc, or cleared), go back to the default.
  const prev = useRef(value)
  useEffect(() => {
    if (value === '' && prev.current !== '') setBlankNegative(defaultNegative)
    prev.current = value
  }, [value, defaultNegative])

  const flip = () => {
    const next = !parts.negative
    setBlankNegative(next)
    if (parts.magnitude !== '') onChange(composeSigned(parts.magnitude, next))
  }

  return (
    <div className="signed-input">
      <button
        type="button"
        className="sign-btn"
        onClick={flip}
        aria-label={`${label} sign: ${parts.negative ? 'minus' : 'plus'}. Tap to change.`}
        aria-pressed={parts.negative}
      >
        {parts.negative ? '−' : '+'}
      </button>
      <input
        id={id}
        className="input input-num"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        pattern="[0-9.,]*"
        placeholder={placeholder}
        aria-label={id ? undefined : label}
        value={parts.magnitude}
        onChange={(e) => {
          const { magnitude, sign } = cleanTyped(e.target.value)
          const negative = sign === 'minus' ? true : sign === 'plus' ? false : parts.negative
          setBlankNegative(negative)
          onChange(composeSigned(magnitude, negative))
        }}
      />
    </div>
  )
}
