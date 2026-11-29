// Parsing and formatting money for inputs and display. Integer cents only,
// no floating point math. Profit math lives elsewhere (Phase 3a).

const usd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
const usdWhole = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })

/** 1250 -> "$12.50". Negative values show a leading minus. */
export function formatCents(cents: number): string {
  return usd.format(cents / 100)
}

/** 1200 -> "$12", 1250 -> "$12.50". For tight spaces. */
export function formatCentsShort(cents: number): string {
  return cents % 100 === 0 ? usdWhole.format(cents / 100) : usd.format(cents / 100)
}

/**
 * Parse what a person typed into cents. Accepts "12", "12.5", "$12.50",
 * "1,234.56", " 7 ". Returns null for blank input, NaN for anything invalid
 * (negative numbers, letters, more than 2 decimals).
 */
export function parseDollars(input: string): number | null {
  const s = input.trim().replace(/^\$/, '').replace(/,/g, '').trim()
  if (s === '') return null
  const m = /^(\d*)(?:\.(\d{0,2}))?$/.exec(s)
  if (!m || (m[1] === '' && (m[2] ?? '') === '')) return Number.NaN
  const whole = m[1] === '' ? 0 : Number.parseInt(m[1]!, 10)
  const frac = (m[2] ?? '').padEnd(2, '0')
  const cents = whole * 100 + Number.parseInt(frac, 10)
  return Number.isSafeInteger(cents) ? cents : Number.NaN
}

/** Cents to the plain text shown in an input: 1250 -> "12.50", null -> "". */
export function centsToInput(cents: number | null | undefined): string {
  if (cents == null) return ''
  if (cents < 0) return `-${centsToInput(-cents)}`
  const whole = Math.trunc(cents / 100)
  const frac = Math.abs(cents % 100)
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, '0')}`
}
