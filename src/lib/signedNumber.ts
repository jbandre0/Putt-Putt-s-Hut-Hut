// Typing a signed number on a phone. iPhones show a number pad with no minus
// key, so flight numbers that are usually negative (turn) are typed as plain
// digits plus a separate minus/plus button. These helpers turn the two pieces
// into the string the form stores ("-1.5") and back.

export interface SignedParts {
  negative: boolean
  /** The digits as typed, no sign. */
  magnitude: string
}

const isMinus = (c: string) => c === '-' || c === '−' || c === '–'

/** Zero has no sign worth showing: "0", "0.", "0.0". */
const isZero = (mag: string) => mag !== '' && Number(mag.replace(',', '.')) === 0

/** Pull the sign off a stored string. A blank value takes `defaultNegative`. */
export function splitSigned(value: string, defaultNegative: boolean): SignedParts {
  const t = value.trim()
  if (t === '') return { negative: defaultNegative, magnitude: '' }
  const lead = t[0]!
  const hasSign = isMinus(lead) || lead === '+'
  const magnitude = hasSign ? t.slice(1).trim() : t
  if (isZero(magnitude)) return { negative: defaultNegative, magnitude }
  return { negative: hasSign ? isMinus(lead) : false, magnitude }
}

/** Put the sign back on. Blank stays blank, and zero never gets a minus. */
export function composeSigned(magnitude: string, negative: boolean): string {
  const mag = magnitude.trim()
  if (mag === '') return ''
  return negative && !isZero(mag) ? `-${mag}` : mag
}

/**
 * What was typed into the digits box. A minus or plus typed there (on a
 * computer keyboard) sets the sign; anything that isn't a digit, dot or comma
 * is dropped.
 */
export function cleanTyped(raw: string): { magnitude: string; sign: 'minus' | 'plus' | null } {
  const t = raw.trim()
  let sign: 'minus' | 'plus' | null = null
  if (t !== '' && isMinus(t[0]!)) sign = 'minus'
  else if (t[0] === '+') sign = 'plus'
  return { magnitude: t.replace(/[^0-9.,]/g, ''), sign }
}
