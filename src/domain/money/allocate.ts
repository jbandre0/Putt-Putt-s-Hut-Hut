// Splitting a total across discs without losing or inventing a cent.
//
// Largest remainder method: give each share the floor of its exact
// proportion, then hand the leftover cents one at a time to the shares with
// the biggest fractional parts (ties go to the earlier share, so results are
// stable). The shares always add up to the total exactly.

export function assertCents(n: number, what = 'amount'): void {
  if (!Number.isSafeInteger(n) || n < 0) throw new Error(`${what} must be whole cents, zero or more (got ${n})`)
}

/**
 * Split `total` cents in proportion to `weights`. If every weight is zero
 * (or there are none to go on), split equally.
 */
export function allocate(total: number, weights: number[]): number[] {
  assertCents(total, 'total')
  const n = weights.length
  if (n === 0) {
    if (total !== 0) throw new Error('Cannot split a non-zero total across nothing')
    return []
  }
  for (const w of weights) if (!Number.isFinite(w) || w < 0) throw new Error(`Weights must be zero or more (got ${w})`)
  const sum = weights.reduce((a, b) => a + b, 0)
  const ws = sum === 0 ? weights.map(() => 1) : weights
  const wsum = sum === 0 ? n : sum

  // Integer math where it matters: floor(total * w / wsum) on safe integers
  // when the weights are integers (cents), otherwise floating point.
  const shares: number[] = new Array<number>(n)
  const rema: Array<{ i: number; r: number }> = []
  let given = 0
  const intWeights = ws.every((w) => Number.isInteger(w)) && Number.isSafeInteger(total * wsum)
  for (let i = 0; i < n; i++) {
    let floor: number
    let r: number
    if (intWeights) {
      const num = total * ws[i]!
      floor = Math.floor(num / wsum)
      r = num - floor * wsum // exact remainder, compare as integers
    } else {
      const exact = (total * ws[i]!) / wsum
      floor = Math.floor(exact)
      r = exact - floor
    }
    shares[i] = floor
    given += floor
    rema.push({ i, r })
  }
  let left = total - given
  rema.sort((a, b) => b.r - a.r || a.i - b.i)
  for (let k = 0; left > 0; k++, left--) shares[rema[k % n]!.i]!++
  return shares
}

/** Equal split, e.g. a lot of 3 for $20.00 -> 667, 667, 666. */
export function splitEqually(total: number, count: number): number[] {
  return allocate(total, new Array<number>(count).fill(1))
}
