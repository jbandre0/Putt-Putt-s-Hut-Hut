// Quick-pick colors for the disc form. Discs come in every color imaginable,
// so a custom color is always allowed too.
export const COLOR_PALETTE: Array<{ name: string; hex: string }> = [
  { name: 'Red', hex: '#d94040' },
  { name: 'Orange', hex: '#f08a24' },
  { name: 'Yellow', hex: '#f2cf3a' },
  { name: 'Lime', hex: '#9bd13d' },
  { name: 'Green', hex: '#3fae6a' },
  { name: 'Teal', hex: '#2bb3a6' },
  { name: 'Blue', hex: '#3a7bd5' },
  { name: 'Navy', hex: '#1f3a6e' },
  { name: 'Purple', hex: '#8a4fd1' },
  { name: 'Pink', hex: '#ec6fa9' },
  { name: 'White', hex: '#f2f2ee' },
  { name: 'Black', hex: '#2a2a2a' },
  { name: 'Gray', hex: '#9a9a9a' },
  { name: 'Glow', hex: '#d9f2c4' },
  { name: 'Clear', hex: '#cfe3ea' },
  { name: 'Tie-dye', hex: '#c25bd6' },
]

export function hexForColorName(name: string): string | null {
  const n = name.trim().toLowerCase()
  return COLOR_PALETTE.find((c) => c.name.toLowerCase() === n)?.hex ?? null
}
