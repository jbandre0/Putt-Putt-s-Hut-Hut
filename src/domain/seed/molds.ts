// Molds used to generate FAKE test discs. Flight numbers are the commonly
// listed manufacturer numbers, good enough for performance testing and demo
// data. The real mold catalog (Phase 1b) is curated separately with sources.
import type { DiscType } from '../types'

export interface SeedMold {
  manufacturer: string
  mold: string
  type: DiscType
  flight: [speed: number, glide: number, turn: number, fade: number]
}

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
  Westside: ['VIP', 'Tournament', 'BT Medium'],
  Prodigy: ['400', '500', '750', '300 Soft'],
  'Thought Space': ['Ethereal', 'Nerve', 'Aura'],
}

export const SEED_MOLDS: SeedMold[] = [
  // Innova
  { manufacturer: 'Innova', mold: 'Destroyer', type: 'distance', flight: [12, 5, -1, 3] },
  { manufacturer: 'Innova', mold: 'Wraith', type: 'distance', flight: [11, 5, -1, 3] },
  { manufacturer: 'Innova', mold: 'Shryke', type: 'distance', flight: [13, 6, -2, 2] },
  { manufacturer: 'Innova', mold: 'Firebird', type: 'fairway', flight: [9, 3, 0, 4] },
  { manufacturer: 'Innova', mold: 'Teebird3', type: 'fairway', flight: [7, 5, 0, 2] },
  { manufacturer: 'Innova', mold: 'Leopard3', type: 'fairway', flight: [7, 5, -2, 1] },
  { manufacturer: 'Innova', mold: 'Roc3', type: 'midrange', flight: [5, 4, 0, 3] },
  { manufacturer: 'Innova', mold: 'Mako3', type: 'midrange', flight: [5, 5, 0, 0] },
  { manufacturer: 'Innova', mold: 'Aviar', type: 'putter', flight: [2, 3, 0, 1] },
  { manufacturer: 'Innova', mold: 'Pig', type: 'putter', flight: [3, 1, 0, 3.5] },
  // Discraft
  { manufacturer: 'Discraft', mold: 'Zeus', type: 'distance', flight: [12, 5, -1, 3] },
  { manufacturer: 'Discraft', mold: 'Force', type: 'distance', flight: [12, 5, 0, 3] },
  { manufacturer: 'Discraft', mold: 'Undertaker', type: 'distance', flight: [9, 5, -1, 2] },
  { manufacturer: 'Discraft', mold: 'Thrasher', type: 'distance', flight: [12, 5, -3, 2] },
  { manufacturer: 'Discraft', mold: 'Buzzz', type: 'midrange', flight: [5, 4, -1, 1] },
  { manufacturer: 'Discraft', mold: 'Zone', type: 'putter', flight: [4, 3, 0, 3] },
  { manufacturer: 'Discraft', mold: 'Luna', type: 'putter', flight: [3, 3, 0, 3] },
  { manufacturer: 'Discraft', mold: 'Nuke', type: 'distance', flight: [13, 5, -1, 3] },
  // MVP / Axiom / Streamline
  { manufacturer: 'MVP', mold: 'Volt', type: 'fairway', flight: [8, 5, -0.5, 2] },
  { manufacturer: 'MVP', mold: 'Particle', type: 'putter', flight: [3, 3, 0, 1] },
  { manufacturer: 'MVP', mold: 'Atom', type: 'putter', flight: [3, 3, -1, 1] },
  { manufacturer: 'MVP', mold: 'Reactor', type: 'midrange', flight: [5, 5, -0.5, 1.5] },
  { manufacturer: 'MVP', mold: 'Hex', type: 'midrange', flight: [5, 5, -1, 1] },
  { manufacturer: 'MVP', mold: 'Signal', type: 'fairway', flight: [11, 5, -3, 1] },
  { manufacturer: 'MVP', mold: 'Octane', type: 'distance', flight: [13, 5, -1, 2] },
  { manufacturer: 'MVP', mold: 'Dimension', type: 'distance', flight: [14, 5, 0, 3] },
  { manufacturer: 'Axiom', mold: 'Envy', type: 'putter', flight: [3, 3, 0, 2] },
  { manufacturer: 'Axiom', mold: 'Crave', type: 'fairway', flight: [6.5, 5, -1, 1] },
  { manufacturer: 'Axiom', mold: 'Insanity', type: 'distance', flight: [9, 5, -2, 1.5] },
  { manufacturer: 'Axiom', mold: 'Tantrum', type: 'distance', flight: [14.5, 5, -1.5, 3] },
  { manufacturer: 'Streamline', mold: 'Pilot', type: 'putter', flight: [2, 5, -1, 1] },
  { manufacturer: 'Streamline', mold: 'Drift', type: 'fairway', flight: [7, 5, -2, 1] },
  // Kastaplast
  { manufacturer: 'Kastaplast', mold: 'Berg', type: 'putter', flight: [1, 1, 0, 2] },
  { manufacturer: 'Kastaplast', mold: 'Kaxe Z', type: 'midrange', flight: [6, 4, 0, 3] },
  { manufacturer: 'Kastaplast', mold: 'Reko', type: 'putter', flight: [3, 3, 0, 1] },
  { manufacturer: 'Kastaplast', mold: 'Grace', type: 'distance', flight: [11, 6, -2, 2] },
  { manufacturer: 'Kastaplast', mold: 'Falk', type: 'fairway', flight: [9, 6, -2, 1] },
  // Discmania
  { manufacturer: 'Discmania', mold: 'PD', type: 'distance', flight: [10, 4, 0, 3] },
  { manufacturer: 'Discmania', mold: 'DD3', type: 'distance', flight: [12, 5, -1, 2] },
  { manufacturer: 'Discmania', mold: 'FD', type: 'fairway', flight: [7, 6, -1, 1] },
  { manufacturer: 'Discmania', mold: 'MD3', type: 'midrange', flight: [5, 5, 0, 1] },
  { manufacturer: 'Discmania', mold: 'P2', type: 'putter', flight: [2, 3, 0, 1] },
  // Dynamic Discs
  { manufacturer: 'Dynamic Discs', mold: 'Judge', type: 'putter', flight: [2, 4, 0, 1] },
  { manufacturer: 'Dynamic Discs', mold: 'Truth', type: 'midrange', flight: [5, 5, 0, 2] },
  { manufacturer: 'Dynamic Discs', mold: 'Escape', type: 'fairway', flight: [9, 5, -1, 2] },
  { manufacturer: 'Dynamic Discs', mold: 'Raider', type: 'distance', flight: [13, 5, -0.5, 3] },
  // Latitude 64
  { manufacturer: 'Latitude 64', mold: 'River', type: 'fairway', flight: [7, 7, -1, 1] },
  { manufacturer: 'Latitude 64', mold: 'Saint', type: 'fairway', flight: [9, 7, -1, 2] },
  { manufacturer: 'Latitude 64', mold: 'Compass', type: 'midrange', flight: [5, 5, 0, 1] },
  { manufacturer: 'Latitude 64', mold: 'Ballista Pro', type: 'distance', flight: [14, 4, 0, 3] },
  // Westside
  { manufacturer: 'Westside', mold: 'Harp', type: 'putter', flight: [4, 3, 0, 3] },
  { manufacturer: 'Westside', mold: 'Stag', type: 'fairway', flight: [8, 4, -1, 2] },
  { manufacturer: 'Westside', mold: 'King', type: 'distance', flight: [14, 5, -1, 2] },
  // Prodigy
  { manufacturer: 'Prodigy', mold: 'PA-3', type: 'putter', flight: [3, 3, 0, 1] },
  { manufacturer: 'Prodigy', mold: 'M4', type: 'midrange', flight: [5, 5, -1, 1] },
  { manufacturer: 'Prodigy', mold: 'F7', type: 'fairway', flight: [7, 5, -3, 1] },
  { manufacturer: 'Prodigy', mold: 'D2', type: 'distance', flight: [12, 5, -1, 3] },
  // Thought Space
  { manufacturer: 'Thought Space', mold: 'Votum', type: 'putter', flight: [2, 3, 0, 1] },
  { manufacturer: 'Thought Space', mold: 'Construct', type: 'midrange', flight: [5, 4, 0, 2] },
  { manufacturer: 'Thought Space', mold: 'Mantra', type: 'distance', flight: [9, 5, -2, 1] },
]

export const SEED_COLORS: Array<[name: string, hex: string]> = [
  ['Red', '#d94040'], ['Orange', '#f08a24'], ['Yellow', '#f2cf3a'], ['Lime', '#9bd13d'],
  ['Green', '#3fae6a'], ['Teal', '#2bb3a6'], ['Blue', '#3a7bd5'], ['Navy', '#1f3a6e'],
  ['Purple', '#8a4fd1'], ['Pink', '#ec6fa9'], ['White', '#f2f2ee'], ['Black', '#2a2a2a'],
  ['Gray', '#9a9a9a'], ['Glow', '#d9f2c4'], ['Tie-dye', '#c25bd6'],
]
