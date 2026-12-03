// Disc brands and their plastics, as supplied by the project owner
// (December 2026). Spellings are kept exactly as given. Anything not listed
// can still be typed, and is suggested afterwards from the collection.

export interface Brand {
  name: string
  plastics: string[]
}

/** MVP, Axiom and Streamline share one plastic line-up. */
const MVP_PLASTICS = [
  'Neutron', 'Proton', 'Plasma', 'Fission', 'Electron', 'R2 Neutron', 'Electron Firm', 'Electron Soft',
  'Neutron Soft', 'Proton Soft', 'Eclipse 1.0', 'Eclipse 2.0', 'Color Eclipse', 'Total Eclipse', 'Cosmic Neutron',
  'Cosmic Electron Soft', 'Cosmic Electron Medium', 'Cosmic Electron Firm', 'Cosmic Fission', 'Prism Neutron',
  'Prism Proton', 'Prism Plasma',
]

export const BRANDS: Brand[] = [
  {
    name: 'Discraft',
    plastics: [
      'Z', 'Elite Z', 'ESP', 'Titanium (Ti)', 'Big Z', 'CryZtal', 'Recycled ESP', 'Z FLX', 'ESP FLX', 'Ti FLX',
      'CryZtal FLX', 'Soft Z', 'Soft ESP', 'Soft Titanium', 'Elite X', 'Jawbreaker', 'Putter Line', 'Pro-D',
      'Putter Line Hard', 'Putter Line Soft', 'Rubber Blend', 'Special Blend', 'Z Lite', 'Z Glo', 'CryZtal Glo',
      'ESP Glo', 'Jawbreaker Glo', 'Putter Line Glo', 'Mega Glo', 'Tournament Pro', 'Discraft First-Gen Elite Pro',
    ],
  },
  {
    name: 'Infinite Discs',
    plastics: [
      'C-Blend', 'Gummy C-Blend', 'S-Blend', 'G-Blend', 'I-Blend', 'D-Blend', 'P-Blend', 'N-Blend', 'X-Blend',
      'R-Blend', 'Metal Flake C-Blend', 'Luster C-Blend', 'Concrete', 'Glow C-Blend', 'Metal Flake Glow C-Blend',
      'Glow D-Blend', 'Glow P-Blend', 'Proto Glow',
    ],
  },
  {
    name: 'Innova',
    plastics: [
      'Champion', 'Star', 'GStar', 'Echo Star', 'Duo', 'Driver Pro', 'KC Pro', 'JK Pro', 'R-Pro', 'Soft Pro',
      'Stiff Pro', 'XT', 'Nexus', 'DX', 'Blizzard Champion', 'StarLite', 'Champion Glow', 'DX Glow', 'Pro Glow',
      'Nexus Glow', 'Proto Glow Champion', 'Proto Glow Halo Champion', 'Proto Glow Halo Star', 'Proto Glow DX',
      'Proto Glow Nexus', 'Proto Glow R-Pro', 'Halo', 'Halo Star', 'Halo Champion', 'Halo Nexus', 'Metal Flake',
      'Metal Flake Champion', 'Metal Flake Glow', 'Luster Champion', 'Moondust', 'CE', 'SE', 'McPro',
      'Jolly Launcher',
    ],
  },
  { name: 'MVP', plastics: MVP_PLASTICS },
  {
    name: 'Dynamic Discs',
    plastics: [
      'Lucid', 'Fuzion', 'Hybrid', 'BioFuzion', 'Fluid', 'Lucid-X', 'Fuzion-X', 'Lucid Ice', 'Supreme', 'Lucid Air',
      'Moonshine', 'Prime', 'Classic', 'Classic Hard', 'Classic Blend', 'Classic Soft', 'Classic Pro',
    ],
  },
  { name: 'Axiom', plastics: MVP_PLASTICS },
  {
    name: 'Clash Discs',
    plastics: ['Steady', 'Sunny', 'Planty', 'Hardy', 'Softy', 'Tone', 'UV/Glow', 'Special Blend Flex', 'Special Blend Soft Premium'],
  },
  {
    name: 'Discmania',
    plastics: [
      'C-Line', 'S-Line', 'Q-Line', 'P-Line Flex 1', 'P-Line Flex 2', 'P-Line Flex 3', 'D-Line Flex 1',
      'D-Line Flex 2', 'D-Line Flex 3', 'Metal Flake C-Line', 'Glow C-Line', 'Glow D-Line', 'Glow P-Line', 'Neo',
      'Neo Soft', 'Lux', 'Meta', 'Forge', 'Exo Soft', 'Exo Hard', 'Extra Soft Exo', 'Lumen', 'Neo Lumen',
      'Exo Lumen', 'Active', 'Active Premium', 'Active Glow', 'G-Line', 'X-Line', 'Blizzard C-Line',
    ],
  },
  {
    name: 'Divergent Discs',
    plastics: ['MaxGrip', 'MaxLife', 'MaxFlex', 'StayPut', 'MaxValue', 'MaxGrip Glow', 'MaxGrip UV', 'Incognito'],
  },
  {
    name: 'Kastaplast',
    plastics: ['K1', 'K1 Soft', 'K2', 'K1 Hard', 'K1 Grind', 'K1 Glow', 'K3', 'K3 Hard', 'K3 Glow', 'K4', 'K4 Glow'],
  },
  {
    name: 'Latitude 64',
    plastics: [
      'Opto', 'Opto-Ice', 'Opto-X', 'Opto-G', 'Opto Air', 'Opto Moonshine', 'Gold', 'Gold-X', 'Gold-Ice', 'BioGold',
      'Royal Grand', 'Royal Clear', 'Royal Sense', 'Zero Hard', 'Zero Medium', 'Zero Soft', 'Zero Megasoft',
      'Zero Pro', 'Zero Gravity', 'Retro', 'Project Grip', 'ChainGrip', 'Frost Line', 'Snow Line',
    ],
  },
  {
    name: 'Lone Star Discs',
    plastics: ['Alpha', 'Bravo', 'Charlie', 'Founder’s', 'Victor 1', 'Victor 2', 'Delta 1', 'Delta 2', 'Lima', 'Alpha Glow', 'Bravo Glow'],
  },
  {
    name: 'Mint Discs',
    plastics: ['Eternal', 'Apex', 'Sublime', 'Royal Firm', 'Royal Medium', 'Royal Soft', 'Royal Mega Soft', 'Nocturnal'],
  },
  {
    name: 'Prodigy',
    plastics: [
      '100', '200', '300', '300 Soft', '300 Ultra Soft', '300 Firm', '350G', '350', 'Astral', '400', '400 Ultra Soft',
      '400G', '500', '500 Ultra Soft', '750', '750G', 'Special Blend', 'AIR', 'Glimmer', '400 Glimmer', '500 Glimmer',
      '750 Glimmer', '300 Glow', '400 Glow', '500 Glow', '750 Glow', 'DuraFlex', 'BaseGrip',
    ],
  },
  { name: 'Prodiscus', plastics: ['Premium', 'Ultrium', 'Platinium', 'Platinum FLX', 'Soft Basic', 'Basic', 'Hard Basic'] },
  { name: 'Streamline', plastics: MVP_PLASTICS },
  { name: 'Trash Panda', plastics: ['Premium', 'Baseline', 'Stiff Blend', 'Rubber Blend', 'Crocs Blend'] },
  {
    name: 'Westside Discs',
    plastics: [
      'VIP', 'VIP-X', 'VIP Ice', 'VIP Air', 'VIP Moonshine', 'Tournament', 'Tournament-X', 'Hybrid',
      'Tournament Muovi', 'BT Hard', 'BT Medium', 'BT Soft', 'BT Megasoft', 'Origio', 'Elasto', 'Tournament Rill',
    ],
  },
]
