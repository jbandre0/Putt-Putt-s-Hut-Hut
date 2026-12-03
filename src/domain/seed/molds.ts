// Plastics and colors used to generate FAKE test discs. Molds come from the
// starter catalog (../catalog/molds.ts).

export const SEED_PLASTICS: Record<string, string[]> = {
  Innova: ['Star', 'Champion', 'DX', 'GStar', 'Halo Star', 'Pro', 'KC Pro'],
  Discraft: ['ESP', 'Z', 'Big Z', 'Jawbreaker', 'Titanium', 'Swirl ESP'],
  MVP: ['Neutron', 'Proton', 'Plasma', 'Electron', 'Fission', 'Cosmic Neutron'],
  Axiom: ['Neutron', 'Proton', 'Plasma', 'Electron', 'Fission', 'Cosmic Neutron'],
  Streamline: ['Neutron', 'Proton', 'Electron'],
  Kastaplast: ['K1', 'K1 Glow', 'K3'],
  Discmania: ['S-Line', 'C-Line', 'D-Line', 'Neo', 'Evolution'],
  'Dynamic Discs': ['Lucid', 'Fuzion', 'Classic', 'Prime', 'BioFuzion'],
  'Latitude 64': ['Opto', 'Gold', 'Retro', 'Zero Medium', 'Grand'],
  'Westside Discs': ['VIP', 'Tournament', 'BT Medium'],
  Prodigy: ['400', '500', '750', '300 Soft'],
  Gateway: ['Sure Grip', 'Eraser', 'Diamond'],
}

export const SEED_COLORS: Array<[name: string, hex: string]> = [
  ['Red', '#d94040'], ['Orange', '#f08a24'], ['Yellow', '#f2cf3a'], ['Lime', '#9bd13d'],
  ['Green', '#3fae6a'], ['Teal', '#2bb3a6'], ['Blue', '#3a7bd5'], ['Navy', '#1f3a6e'],
  ['Purple', '#8a4fd1'], ['Pink', '#ec6fa9'], ['White', '#f2f2ee'], ['Black', '#2a2a2a'],
  ['Gray', '#9a9a9a'], ['Glow', '#d9f2c4'], ['Tie-dye', '#c25bd6'],
]
